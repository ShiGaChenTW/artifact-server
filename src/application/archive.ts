import {createHash} from "node:crypto";
import {Context, DateTime, Effect, Layer} from "effect";

import type {
  ArchiveRepository, ArchiveWrite, ArtifactArchiveResult, FolderArchiveResult,
} from "../core/archive.js";
import {ArtifactRepositoryFailure, CapabilityUnavailable, isArtifactServerFailure} from "../core/errors.js";
import type {Principal} from "../core/identity.js";
import type {Clock, IdGenerator} from "../core/ports.js";
import {AuthorizationService} from "./authorization.js";
import {parseIdempotencyKey} from "./idempotency-key.js";
import {ProjectManagementService} from "./project-management.js";

interface ArchiveCommand {
  readonly principal: Principal;
  readonly projectId: string | null;
  readonly idempotencyKey: string;
}

export interface ArtifactArchiveCommand extends ArchiveCommand {
  readonly artifactId: string;
  readonly expectedCurrentVersionId: string;
}

export interface FolderArchiveCommand extends ArchiveCommand {
  readonly folderId: string;
  readonly expectedRevision: number;
}

/**
 * Archives and unarchives artifacts and folder groups (archive-spec.md
 * section 4.2). Archive is artifact management: a direct human member, or a
 * key holding the manage-any-artifact capability (section 7).
 */
export class ArchiveService extends Context.Service<ArchiveService, ReturnType<typeof archiveOperations>>()(
  "artifact-server/ArchiveService",
) {}

export function archiveLayer(
  repository: ArchiveRepository | undefined,
  clock: Clock,
  ids: Pick<IdGenerator, "archiveGroupId">,
) {
  return Layer.effect(ArchiveService, Effect.gen(function*() {
    const authorization = yield* AuthorizationService;
    const projects = yield* ProjectManagementService;
    return ArchiveService.of(archiveOperations(repository, clock, ids, authorization, projects));
  }));
}

function archiveOperations(
  repository: ArchiveRepository | undefined,
  clock: Clock,
  ids: Pick<IdGenerator, "archiveGroupId">,
  authorization: AuthorizationService["Service"],
  projects: ProjectManagementService["Service"],
) {
  const prepare = Effect.fnUntraced(function*(command: ArchiveCommand, input: readonly unknown[]) {
    yield* authorization.requireArtifactManagement(command.principal);
    const project = yield* projects.resolveActiveProject(command);
    const idempotencyKey = yield* parseIdempotencyKey(command.idempotencyKey);
    return {
      createdAt: DateTime.formatIso(DateTime.makeUnsafe(clock.now())),
      installationId: project.installationId,
      projectId: project.id,
      principalId: command.principal.id,
      authorizedByPrincipalId: command.principal.authorizedByPrincipalId,
      idempotencyKey,
      // The group ID is server-minted, so it stays out of the digest and a retry replays.
      inputDigest: digest(command.principal, [project.id, ...input]),
    } satisfies ArchiveWrite;
  });

  const archiveArtifact = Effect.fn("ArchiveService.archiveArtifact")(function*(command: ArtifactArchiveCommand) {
    if (repository === undefined) return yield* unavailable();
    const write = yield* prepare(command, ["archive-artifact", command.artifactId, command.expectedCurrentVersionId]);
    const target = {artifactId: command.artifactId, expectedCurrentVersionId: command.expectedCurrentVersionId};
    return yield* repositoryCall("archive", (): Promise<ArtifactArchiveResult> =>
      repository.archiveArtifact({...write, archiveGroupId: ids.archiveGroupId()}, target));
  });

  const unarchiveArtifact = Effect.fn("ArchiveService.unarchiveArtifact")(function*(command: ArtifactArchiveCommand) {
    if (repository === undefined) return yield* unavailable();
    const write = yield* prepare(command, ["unarchive-artifact", command.artifactId, command.expectedCurrentVersionId]);
    const target = {artifactId: command.artifactId, expectedCurrentVersionId: command.expectedCurrentVersionId};
    return yield* repositoryCall("unarchive", (): Promise<ArtifactArchiveResult> =>
      repository.unarchiveArtifact(write, target));
  });

  const archiveFolder = Effect.fn("ArchiveService.archiveFolder")(function*(command: FolderArchiveCommand) {
    if (repository === undefined) return yield* unavailable();
    const write = yield* prepare(command, ["archive-folder", command.folderId, command.expectedRevision]);
    const target = {folderId: command.folderId, expectedRevision: command.expectedRevision};
    return yield* repositoryCall("archive", (): Promise<FolderArchiveResult> =>
      repository.archiveFolder({...write, archiveGroupId: ids.archiveGroupId()}, target));
  });

  const unarchiveFolder = Effect.fn("ArchiveService.unarchiveFolder")(function*(command: FolderArchiveCommand) {
    if (repository === undefined) return yield* unavailable();
    const write = yield* prepare(command, ["unarchive-folder", command.folderId, command.expectedRevision]);
    const target = {folderId: command.folderId, expectedRevision: command.expectedRevision};
    return yield* repositoryCall("unarchive", (): Promise<FolderArchiveResult> =>
      repository.unarchiveFolder(write, target));
  });

  return {archiveArtifact, unarchiveArtifact, archiveFolder, unarchiveFolder, available: repository !== undefined};
}

function digest(principal: Principal, input: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify([
    principal.id, principal.authorizedByPrincipalId, input,
  ])).digest("hex");
}

function unavailable(): CapabilityUnavailable {
  return new CapabilityUnavailable({message: "Archive and unarchive are unavailable on this deployment."});
}

function repositoryCall<A>(operation: "archive" | "unarchive", run: () => Promise<A>) {
  return Effect.tryPromise({
    try: run,
    catch: (cause) => cause instanceof Error && isArtifactServerFailure(cause)
      ? cause
      : new ArtifactRepositoryFailure({cause, operation}),
  });
}
