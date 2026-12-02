import type {PlacementWrite} from "./folders.js";

/** Grapheme limit of the one-line description shown in file lists. */
export const maximumShortDescriptionLength = 30;
/** Grapheme limit of the description shown in the Review information panel. */
export const maximumLongDescriptionLength = 200;

/** The descriptions written for one artifact (file-descriptions-spec.md section 2). */
export interface ArtifactDescription {
  readonly artifactId: string;
  readonly short: string | null;
  readonly long: string | null;
  /** The version that was current when the text was written or last confirmed. */
  readonly versionId: string;
  readonly authorPrincipalId: string;
  readonly updatedAt: string;
}

/** A description as readers receive it: stale when its anchor is not the current version. */
export interface ArtifactDescriptionView extends ArtifactDescription {
  readonly stale: boolean;
}

/** A validated short description with the search key that file search matches. */
export interface ShortDescription {
  readonly text: string;
  readonly searchKey: string;
}

/**
 * One validated description command. In a set, an omitted field keeps the
 * stored text and null clears it; a record whose texts are both null is removed.
 */
export type ArtifactDescriptionChange =
  | {
    readonly kind: "set";
    readonly short?: ShortDescription | null | undefined;
    readonly long?: string | null | undefined;
  }
  | {readonly kind: "confirm"};

/** An attributed description write guarded by the version the writer last saw. */
export interface ArtifactDescriptionWrite extends PlacementWrite {
  readonly artifactId: string;
  readonly expectedCurrentVersionId: string;
}

/** The outcome of a description write; `description` is null once both texts are cleared. */
export interface ArtifactDescriptionResult {
  readonly artifactId: string;
  readonly currentVersionId: string;
  readonly description: ArtifactDescriptionView | null;
}

/** Compare a stored anchor with the version a reader sees as current. */
export function viewArtifactDescription(
  description: ArtifactDescription,
  currentVersionId: string,
): ArtifactDescriptionView {
  return {...description, stale: description.versionId !== currentVersionId};
}
