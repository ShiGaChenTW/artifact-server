import {z} from "zod";

import type {DescribedPublication} from "../application/artifact-descriptions.js";
import type {ArtifactDescriptionView} from "../core/descriptions.js";
import {isArtifactServerFailure} from "../core/errors.js";
import {artifactServerFailureResponse} from "./artifact-http-failure.js";

const writeFields = {
  projectId: z.string().trim().min(1).max(200).optional(),
  expectedCurrentVersionId: z.string().min(1).max(200),
  idempotencyKey: z.string().max(200),
};

/** Bounded raw text; the application counts graphemes and names the real limit. */
const descriptionText = z.string().max(4_000).nullable().optional();

/** `PUT /api/v1/artifacts/:artifactId/description`: omitted keeps a text, null clears it. */
export const setDescriptionSchema = z.object({
  ...writeFields,
  short: descriptionText,
  long: descriptionText,
}).strict();

/** The optional `description` of a publication commit; omitted fields stay as they are. */
export const publishDescriptionSchema = z.object({short: descriptionText, long: descriptionText}).strict();

/** `POST /api/v1/artifacts/:artifactId/description/confirm`. */
export const confirmDescriptionSchema = z.object(writeFields).strict();

/** The protocol shape of one description; the artifact it belongs to is the enclosing record. */
export function descriptionResponse(view: ArtifactDescriptionView | null | undefined) {
  if (view === null || view === undefined) return null;
  const {artifactId: _artifactId, ...description} = view;
  return description;
}

type Descriptions = ReadonlyMap<string, ArtifactDescriptionView> | null;

/**
 * Add `description` to an artifact record. Without a description store the
 * read shape stays exactly what it was, so the field is left out.
 */
export function withDescription<Artifact extends {readonly id: string}>(
  artifact: Artifact,
  descriptions: Descriptions,
): Artifact | (Artifact & {readonly description: ReturnType<typeof descriptionResponse>}) {
  return descriptions === null
    ? artifact
    : {...artifact, description: descriptionResponse(descriptions.get(artifact.id))};
}

/** Decorate list items whose `artifact` record is nested, as artifact and folder pages are. */
export function withNestedDescriptions<Item extends {readonly artifact: {readonly id: string}}>(
  items: readonly Item[],
  descriptions: Descriptions,
) {
  return items.map((item) => ({...item, artifact: withDescription(item.artifact, descriptions)}));
}

/**
 * The description fields a publication response adds: `description` once it was
 * written, `descriptionError` when the write failed after the version committed,
 * and nothing when the publication supplied none.
 */
export function publicationDescriptionFields(outcome: DescribedPublication["description"]) {
  if (outcome.kind === "none") return {};
  if (outcome.kind === "written") return {description: descriptionResponse(outcome.result.description)};
  const projection = isArtifactServerFailure(outcome.failure)
    ? artifactServerFailureResponse(outcome.failure)
    : {code: "INTERNAL_ERROR", message: "The description could not be saved."};
  return {descriptionError: {code: projection.code, message: projection.message}};
}
