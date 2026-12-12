import type {ArtifactDescription} from "@/api/client";
import {descriptionText} from "@/i18n/messages/descriptions";

/** True when a short description only says the artifact's own name or file name again. */
export function descriptionRepeatsName(name: string, short: string | null | undefined): boolean {
  return short !== null && short !== undefined && plainName(short) === plainName(name);
}

function plainName(value: string): string {
  return value.toLowerCase().replace(/\.[a-z0-9]{1,5}$/u, "").replaceAll(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * The short description under a file name in a file list (DSC-003): one muted
 * line cut with an ellipsis, and a small mark when it was written for an
 * earlier version. A file without one shows nothing at all.
 */
export function FileDescriptionLine({description}: {readonly description: ArtifactDescription | null | undefined}) {
  const short = description?.short ?? null;
  if (description === null || description === undefined || short === null) return null;
  return (
    <span className="as-file-description" data-stale={description.stale}>
      <span className="as-file-description__text" title={short}>{short}</span>
      {description.stale ? <span className="as-file-description__stale">{descriptionText.stale}</span> : null}
    </span>
  );
}
