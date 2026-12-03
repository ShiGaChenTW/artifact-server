import {Effect} from "effect";

import {ArchiveRefused} from "./errors.js";
import type {FolderRecord, PlacementWrite} from "./folders.js";
import type {AccessSetting, ArtifactRecord} from "./model.js";

/** Most artifacts one folder-archive operation may mark in one transaction (archive-spec.md section 4.2). */
export const maximumArchiveGroupArtifacts = 10_000;

/**
 * The reversible archive mark carried by an artifact or a folder. A folder
 * group copies the mark onto every member, so no read walks ancestors.
 */
export interface ArchiveMark {
  readonly archivedAt: string;
  readonly archivedByPrincipalId: string;
  readonly archiveGroupId: string;
  /** The folder whose archive operation created the group, when the item was archived with a folder. */
  readonly archivedFolderId?: string | undefined;
}

/** How a list treats archived items: hidden by default, mixed in, or alone. */
export const archivedFilters = ["exclude", "include", "only"] as const;

export type ArchivedFilter = (typeof archivedFilters)[number];

export type ArchiveWrite = PlacementWrite;

export interface ArchiveArtifact {
  readonly artifactId: string;
  readonly expectedCurrentVersionId: string;
}

export interface ArchiveFolder {
  readonly folderId: string;
  readonly expectedRevision: number;
}

/** The artifact after an archive or unarchive; `changed: false` means nothing was written. */
export interface ArtifactArchiveResult {
  readonly artifact: ArtifactRecord;
  readonly changed: boolean;
}

/** The folder after an archive or unarchive, with the artifacts whose mark changed. */
export interface FolderArchiveResult {
  readonly folder: FolderRecord;
  readonly changed: boolean;
  readonly artifactCount: number;
}

/**
 * Archive persistence. Every operation runs in one transaction, checks the
 * project, guard and dispatch rules there, and writes nothing when refused.
 */
export interface ArchiveRepository {
  archiveArtifact(command: ArchiveWrite & {readonly archiveGroupId: string}, target: ArchiveArtifact):
    Promise<ArtifactArchiveResult>;
  unarchiveArtifact(command: ArchiveWrite, target: ArchiveArtifact): Promise<ArtifactArchiveResult>;
  archiveFolder(command: ArchiveWrite & {readonly archiveGroupId: string}, target: ArchiveFolder):
    Promise<FolderArchiveResult>;
  unarchiveFolder(command: ArchiveWrite, target: ArchiveFolder): Promise<FolderArchiveResult>;
}

/** The refusal an archived artifact answers to every write in archive-spec.md section 4.3. */
export function artifactArchived(mark: ArchiveMark): ArchiveRefused {
  return new ArchiveRefused({
    reason: "artifact-archived",
    archivedAt: mark.archivedAt,
    archivedFolderId: mark.archivedFolderId,
    message: "The artifact is archived. Unarchive it before changing it.",
  });
}

/** The refusal an archived folder answers when it is the target or destination of a write. */
export function folderArchived(folderId: string, archivedAt: string): ArchiveRefused {
  return new ArchiveRefused({
    reason: "folder-archived",
    archivedAt,
    archivedFolderId: folderId,
    message: "The folder is archived. Unarchive it before changing it or adding to it.",
  });
}

/** Refuse a content, placement, metadata or comment write on an archived artifact. */
export function refuseArchivedArtifact(artifact: ArtifactRecord): Effect.Effect<void, ArchiveRefused> {
  const mark = artifact.archive ?? null;
  return mark === null ? Effect.void : Effect.fail(artifactArchived(mark));
}

/**
 * Access changes on an archived artifact: only closing a public link is
 * allowed, so archive never keeps the owner from closing an exposure (Q2).
 */
export function refuseArchivedAccessChange(
  artifact: ArtifactRecord,
  requested: AccessSetting,
): Effect.Effect<void, ArchiveRefused> {
  const mark = artifact.archive ?? null;
  if (mark === null) return Effect.void;
  if (artifact.accessSetting === "public_link" && requested === "account_required") return Effect.void;
  return Effect.fail(artifactArchived(mark));
}
