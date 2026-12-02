import {createHash} from "node:crypto";
import {Context, DateTime, Effect, Layer, Result} from "effect";

import {
  type ArtifactDescriptionChange, type ArtifactDescriptionResult, type ArtifactDescriptionView,
  maximumLongDescriptionLength,
  maximumShortDescriptionLength, type ShortDescription, viewArtifactDescription,
} from "../core/descriptions.js";
import {ArtifactRepositoryFailure, DescriptionFailure, isArtifactServerFailure} from "../core/errors.js";
import type {Principal} from "../core/identity.js";
import type {PublishedVersion} from "../core/model.js";
import type {ArtifactDescriptionRepository, Clock} from "../core/ports.js";
import {normalizeArtifactSearchText} from "./artifact-tags.js";
import {AuthorizationService} from "./authorization.js";
import {parseIdempotencyKey} from "./idempotency-key.js";
import {ProjectManagementService} from "./project-management.js";
import {type CommitStagedUploadCommand, StagedUploadService} from "./staged-upload.js";

interface DescriptionWriteCommand {
  readonly principal: Principal;
  readonly projectId: string | null;
  readonly artifactId: string;
  readonly expectedCurrentVersionId: string;
  readonly idempotencyKey: string;
}

/** Requested texts: an omitted field keeps the stored text, null clears it. */
export interface DescriptionTextInput {
  readonly short?: string | null | undefined;
  readonly long?: string | null | undefined;
}

/** An artifact a reader is shown, with the version the reader sees as current. */
export interface DescribedArtifact {
  readonly id: string;
  readonly currentVersionId: string;
}

const graphemes = new Intl.Segmenter("en", {granularity: "grapheme"});
/** Control characters and the Unicode line and paragraph separators. */
const forbidden = /[\p{Cc}\u2028\u2029]/u;

function graphemeCount(text: string): number {
  return Array.from(graphemes.segment(text)).length;
}

function invalid(message: string): DescriptionFailure {
  return new DescriptionFailure({reason: "invalid-description", message});
}

/** NFC, trimmed, empty means none; one line of at most 30 graphemes. Nothing is truncated. */
export const parseShortDescription = Effect.fnUntraced(function*(
  input: string | null,
): Effect.fn.Return<ShortDescription | null, DescriptionFailure> {
  if (input === null) return null;
  const text = input.normalize("NFC").trim();
  if (text === "") return null;
  if (forbidden.test(text) || graphemeCount(text) > maximumShortDescriptionLength) {
    return yield* invalid(
      `Enter a short description of 1–${maximumShortDescriptionLength} characters on one line, without control characters.`,
    );
  }
  return {text, searchKey: normalizeArtifactSearchText(text)};
});

/** NFC, trimmed, empty means none; at most 200 graphemes where "\n" is the only control character. */
export const parseLongDescription = Effect.fnUntraced(function*(
  input: string | null,
): Effect.fn.Return<string | null, DescriptionFailure> {
  if (input === null) return null;
  const text = input.normalize("NFC").trim();
  if (text === "") return null;
  if (forbidden.test(text.replaceAll("\n", "")) || graphemeCount(text) > maximumLongDescriptionLength) {
    return yield* invalid(
      `Enter a long description of 1–${maximumLongDescriptionLength} characters; line breaks are allowed, other control characters are not.`,
    );
  }
  return text;
});

const parseDescriptionChange = Effect.fnUntraced(function*(
  input: DescriptionTextInput,
): Effect.fn.Return<ArtifactDescriptionChange, DescriptionFailure> {
  if (input.short === undefined && input.long === undefined) {
    return yield* invalid("Provide a short or long description, or null to clear one.");
  }
  const short = input.short === undefined ? undefined : yield* parseShortDescription(input.short);
  const long = input.long === undefined ? undefined : yield* parseLongDescription(input.long);
  return {kind: "set", short, long};
});

export class ArtifactDescriptionService extends Context.Service<
  ArtifactDescriptionService,
  ReturnType<typeof descriptionOperations>
>()("artifact-server/ArtifactDescriptionService") {}

/** Provide descriptions; without a repository every write answers description-unavailable. */
export function artifactDescriptionLayer(repository: ArtifactDescriptionRepository | undefined, clock: Clock) {
  return Layer.effect(ArtifactDescriptionService, Effect.gen(function*() {
    const authorization = yield* AuthorizationService;
    const projects = yield* ProjectManagementService;
    return ArtifactDescriptionService.of(descriptionOperations(repository, clock, authorization, projects));
  }));
}

function descriptionOperations(
  repository: ArtifactDescriptionRepository | undefined,
  clock: Clock,
  authorization: AuthorizationService["Service"],
  projects: ProjectManagementService["Service"],
) {
  const write = Effect.fnUntraced(function*(
    command: DescriptionWriteCommand,
    parseChange: Effect.Effect<ArtifactDescriptionChange, DescriptionFailure>,
  ) {
    if (repository === undefined) return yield* unavailable();
    yield* authorization.requireArtifactManagement(command.principal);
    const project = yield* projects.resolveActiveProject(command);
    const key = yield* parseIdempotencyKey(command.idempotencyKey);
    const change = yield* parseChange;
    const inputDigest = createHash("sha256").update(JSON.stringify([
      command.principal.id, command.principal.authorizedByPrincipalId,
      [command.artifactId, command.expectedCurrentVersionId, change],
    ])).digest("hex");
    return yield* repositoryCall("writeArtifactDescription", () => repository.writeArtifactDescription({
      createdAt: DateTime.formatIso(DateTime.makeUnsafe(clock.now())),
      installationId: project.installationId,
      projectId: project.id,
      principalId: command.principal.id,
      authorizedByPrincipalId: command.principal.authorizedByPrincipalId,
      idempotencyKey: key,
      inputDigest,
      artifactId: command.artifactId,
      expectedCurrentVersionId: command.expectedCurrentVersionId,
    }, change));
  });

  /** Write either text, both, or clear one; the text is anchored to the current version. */
  const set = Effect.fn("ArtifactDescriptionService.set")(function*(
    command: DescriptionWriteCommand,
    input: DescriptionTextInput,
  ) {
    return yield* write(command, parseDescriptionChange(input));
  });

  /**
   * Refuse a description that could never be written, before a publication
   * commits: description-unavailable without a store, invalid-description otherwise.
   */
  const validate = Effect.fn("ArtifactDescriptionService.validate")(function*(input: DescriptionTextInput) {
    if (repository === undefined) return yield* unavailable();
    return yield* parseDescriptionChange(input);
  });

  /** Keep the text and move its anchor to the current version. */
  const confirm = Effect.fn("ArtifactDescriptionService.confirm")(function*(command: DescriptionWriteCommand) {
    return yield* write(command, Effect.succeed({kind: "confirm"}));
  });

  /**
   * Read the descriptions of artifacts the caller is shown. Null means this
   * deployment has no description store, so readers omit the field entirely.
   */
  const read = Effect.fn("ArtifactDescriptionService.read")(function*(command: {
    readonly principal: Principal;
    readonly artifacts: readonly DescribedArtifact[];
  }) {
    if (repository === undefined) return null;
    const views = new Map<string, ArtifactDescriptionView>();
    if (command.artifacts.length === 0) return views;
    yield* authorization.requireArtifactListing(command.principal);
    const current = new Map(command.artifacts.map(({id, currentVersionId}) => [id, currentVersionId]));
    const records = yield* repositoryCall("readArtifactDescriptions", () =>
      repository.readArtifactDescriptions(command.principal.installationId, [...current.keys()]));
    for (const record of records) {
      const currentVersionId = current.get(record.artifactId);
      if (currentVersionId !== undefined) views.set(record.artifactId, viewArtifactDescription(record, currentVersionId));
    }
    return views;
  });

  return {set, confirm, read, validate};
}

/** A publication and, when one was supplied, the outcome of writing its description. */
export interface DescribedPublication {
  readonly published: PublishedVersion;
  readonly description:
    | {readonly kind: "none"}
    | {readonly kind: "written"; readonly result: ArtifactDescriptionResult}
    | {readonly kind: "failed"; readonly failure: Error};
}

/**
 * Commit a staged upload with an optional description (file-descriptions-spec.md section 3).
 * The description is validated before anything is committed, then written anchored
 * to the new version. A write that fails after the commit leaves the version
 * published and is reported beside it. A replayed commit replays the description
 * write too, because its key is derived from the commit's key.
 */
export const commitUploadWithDescription = Effect.fn("commitUploadWithDescription")(function*(
  command: CommitStagedUploadCommand,
  description: DescriptionTextInput | undefined,
) {
  const uploads = yield* StagedUploadService;
  if (description === undefined) {
    const published = yield* uploads.commitUpload(command);
    return {published, description: {kind: "none"}} satisfies DescribedPublication;
  }
  const descriptions = yield* ArtifactDescriptionService;
  yield* descriptions.validate(description);
  const published = yield* uploads.commitUpload(command);
  const outcome = yield* Effect.result(descriptions.set({
    principal: command.principal,
    projectId: published.version.projectId,
    artifactId: published.artifact.id,
    expectedCurrentVersionId: published.version.id,
    idempotencyKey: publicationDescriptionKey(command.idempotencyKey),
  }, description));
  return {
    published,
    description: Result.isSuccess(outcome)
      ? {kind: "written", result: outcome.success}
      : {kind: "failed", failure: outcome.failure},
  } satisfies DescribedPublication;
});

/** A description key that cannot collide with a key a caller chose for another write. */
function publicationDescriptionKey(commitKey: string): string {
  return `publish-description:${createHash("sha256").update(commitKey).digest("hex")}`;
}

function unavailable(): DescriptionFailure {
  return new DescriptionFailure({
    reason: "description-unavailable",
    message: "File descriptions are unavailable on this deployment.",
  });
}

function repositoryCall<A>(operation: "writeArtifactDescription" | "readArtifactDescriptions", run: () => Promise<A>) {
  return Effect.tryPromise({
    try: run,
    catch: (cause) => cause instanceof Error && isArtifactServerFailure(cause)
      ? cause
      : new ArtifactRepositoryFailure({cause, operation}),
  });
}
