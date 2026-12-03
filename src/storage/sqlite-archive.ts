import type {DatabaseSync} from "node:sqlite";
import {z} from "zod";

import {
  type ArchiveArtifact, type ArchivedFilter, type ArchiveFolder, type ArchiveMark, type ArchiveRepository,
  type ArchiveWrite, artifactArchived, type ArtifactArchiveResult, folderArchived, type FolderArchiveResult,
  maximumArchiveGroupArtifacts,
} from "../core/archive.js";
import {
  ArchiveRefused, ArtifactNotFound, FolderFailure, IdempotencyConflict, ProjectArchived, ProjectNotFound,
  PublishConflict,
} from "../core/errors.js";
import {type FolderRecord, maximumFolderDepth} from "../core/folders.js";
import type {ArtifactRecord} from "../core/model.js";

const heldStates = "('queued', 'claimed', 'delivered')";

/**
 * Archive columns for one artifact row, aliased for `withArchiveMark`. The
 * folder that opened a group is the group member whose parent is outside it.
 */
export function sqliteArtifactArchiveColumns(alias: string): string {
  return `${alias}.archived_at AS archivedAt, ${alias}.archived_by AS archivedBy,
    ${alias}.archive_group_id AS archiveGroupId,
    (SELECT root.id FROM folders root
      WHERE ${alias}.archive_group_id IS NOT NULL
        AND root.project_id = ${alias}.project_id AND root.archive_group_id = ${alias}.archive_group_id
        AND NOT EXISTS (
          SELECT 1 FROM folders above
          WHERE above.id = root.parent_folder_id AND above.archive_group_id = root.archive_group_id
        )
      LIMIT 1) AS archivedFolderId`;
}

/** Folder archive columns, aliased for `folderWithArchiveMark`. */
export function sqliteFolderArchiveColumns(alias: string): string {
  return sqliteArtifactArchiveColumns(alias);
}

/** The list predicate for one archived filter; absent means the default, exclude. */
export function sqliteArchivedFilterClause(filter: ArchivedFilter | undefined, alias: string): string {
  if (filter === "include") return "";
  return filter === "only" ? `AND ${alias}.archived_at IS NOT NULL` : `AND ${alias}.archived_at IS NULL`;
}

interface ArchiveColumns {
  readonly archivedAt?: string | null | undefined;
  readonly archivedBy?: string | null | undefined;
  readonly archiveGroupId?: string | null | undefined;
  readonly archivedFolderId?: string | null | undefined;
}

export type WithArchiveMark<Row> = Omit<Row, keyof ArchiveColumns> & {readonly archive?: ArchiveMark | null};

/** Replace the raw archive columns with the mark; only an archived row carries one. */
export function withArchiveMark<Row extends ArchiveColumns>(row: Row): WithArchiveMark<Row> {
  const {archivedAt, archivedBy, archiveGroupId, archivedFolderId, ...rest} = row;
  // An active record carries no archive field, so every existing response shape stays unchanged.
  if (archivedAt === undefined || archivedAt === null || archivedBy === null || archivedBy === undefined ||
    archiveGroupId === null || archiveGroupId === undefined) {
    return rest;
  }
  const archive = {archivedAt, archivedByPrincipalId: archivedBy, archiveGroupId};
  if (archivedFolderId === null || archivedFolderId === undefined) return {...rest, archive};
  return {...rest, archive: {...archive, archivedFolderId}};
}

const folderRowSchema = z.object({
  id: z.string(),
  installationId: z.string(),
  projectId: z.string(),
  parentFolderId: z.string().nullable(),
  name: z.string(),
  nameKey: z.string(),
  revision: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  trashedAt: z.string().nullable(),
  purgedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  archivedBy: z.string().nullable(),
  archiveGroupId: z.string().nullable(),
  archivedFolderId: z.string().nullable(),
});
const folderColumns = `f.id, f.installation_id AS installationId, f.project_id AS projectId,
  f.parent_folder_id AS parentFolderId, f.name, f.name_key AS nameKey, f.revision,
  f.created_at AS createdAt, f.updated_at AS updatedAt, f.trashed_at AS trashedAt,
  f.purged_at AS purgedAt, ${sqliteFolderArchiveColumns("f")}`;
const artifactStateSchema = z.object({
  id: z.string(),
  folderId: z.string().nullable(),
  currentVersionId: z.string().nullable(),
  deletedAt: z.string().nullable(),
  purgedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  archivedBy: z.string().nullable(),
  archiveGroupId: z.string().nullable(),
  archivedFolderId: z.string().nullable(),
});
const ancestorSchema = z.object({
  id: z.string(),
  parentFolderId: z.string().nullable(),
  archivedAt: z.string().nullable(),
  archiveGroupId: z.string().nullable(),
});
const replaySchema = z.object({inputDigest: z.string(), operation: z.string(), result: z.string().nullable()});
const countSchema = z.object({count: z.number().int()});
const idsSchema = z.array(z.object({id: z.string(), currentVersionId: z.string()}));

/** The nearest archived folder at or above `folderId`, following live and trashed placement alike. */
export function nearestArchivedFolder(
  database: DatabaseSync,
  projectId: string,
  folderId: string | null,
): {readonly id: string; readonly archivedAt: string; readonly archiveGroupId: string} | null {
  let next = folderId;
  for (let depth = 0; next !== null && depth <= maximumFolderDepth; depth += 1) {
    const row = ancestorSchema.optional().parse(database.prepare(`
      SELECT id, parent_folder_id AS parentFolderId, archived_at AS archivedAt, archive_group_id AS archiveGroupId
      FROM folders WHERE id = ? AND project_id = ? AND purged_at IS NULL
    `).get(next, projectId));
    if (row === undefined) return null;
    if (row.archivedAt !== null && row.archiveGroupId !== null) {
      return {id: row.id, archivedAt: row.archivedAt, archiveGroupId: row.archiveGroupId};
    }
    next = row.parentFolderId;
  }
  return null;
}

/** Refuse a write that targets, or places something into, an archived folder. */
export function refuseArchivedFolder(database: DatabaseSync, projectId: string, folderId: string | null): void {
  if (folderId === null) return;
  const row = z.object({archivedAt: z.string().nullable()}).optional().parse(database.prepare(
    "SELECT archived_at AS archivedAt FROM folders WHERE id = ? AND project_id = ?",
  ).get(folderId, projectId));
  if (row?.archivedAt !== undefined && row.archivedAt !== null) throw folderArchived(folderId, row.archivedAt);
}

/** Refuse a placement or metadata write on an archived artifact. */
export function refuseArchivedArtifactRow(database: DatabaseSync, projectId: string, artifactId: string): void {
  const row = artifactStateSchema.optional().parse(database.prepare(`
    SELECT a.id, a.folder_id AS folderId, a.current_version_id AS currentVersionId, a.deleted_at AS deletedAt,
      a.purged_at AS purgedAt, ${sqliteArtifactArchiveColumns("a")}
    FROM artifacts a WHERE a.project_id = ? AND a.id = ?
  `).get(projectId, artifactId));
  if (row === undefined) return;
  const mark = withArchiveMark(row).archive ?? null;
  if (mark !== null) throw artifactArchived(mark);
}

/** Count archived, live artifacts placed in a set of folders. */
export function archivedArtifactsIn(database: DatabaseSync, projectId: string, folderIdsJson: string): number {
  return countSchema.parse(database.prepare(`
    SELECT COUNT(*) AS count FROM artifacts
    WHERE project_id = ? AND deleted_at IS NULL AND archived_at IS NOT NULL
      AND folder_id IN (SELECT value FROM json_each(?))
  `).get(projectId, folderIdsJson)).count;
}

type ArtifactReader = (projectId: string, artifactId: string) => ArtifactRecord | null;

/** Archive and unarchive on the compact catalog connection, inside its write transaction. */
export class SqliteArchive implements ArchiveRepository {
  private readonly database: DatabaseSync;
  private readonly transaction: <A>(operation: () => A) => A;
  private readonly readArtifact: ArtifactReader;

  constructor(database: DatabaseSync, transaction: SqliteArchive["transaction"], readArtifact: ArtifactReader) {
    this.database = database;
    this.transaction = transaction;
    this.readArtifact = readArtifact;
  }

  async archiveArtifact(
    command: ArchiveWrite & {readonly archiveGroupId: string},
    target: ArchiveArtifact,
  ): Promise<ArtifactArchiveResult> {
    return this.transaction(() => {
      this.assertActive(command);
      const replay = this.artifactReplay(command, "archive");
      if (replay !== null) return replay;
      const current = this.artifactState(command.projectId, target.artifactId, false);
      requireExpectedVersion(current.currentVersionId, target.expectedCurrentVersionId);
      if (current.archivedAt !== null) return {artifact: this.artifact(command.projectId, current.id), changed: false};
      this.refuseHeld([current.id]);
      this.database.prepare(`
        UPDATE artifacts SET archived_at = ?, archived_by = ?, archive_group_id = ?
        WHERE project_id = ? AND id = ?
      `).run(command.createdAt, command.principalId, command.archiveGroupId, command.projectId, current.id);
      this.insertAction(command, current.id, current.currentVersionId, "archive");
      const result = {artifact: this.artifact(command.projectId, current.id), changed: true};
      this.insertIdempotency(command, current.id, current.currentVersionId, "archive", result);
      return result;
    });
  }

  async unarchiveArtifact(command: ArchiveWrite, target: ArchiveArtifact): Promise<ArtifactArchiveResult> {
    return this.transaction(() => {
      this.assertActive(command);
      const replay = this.artifactReplay(command, "unarchive");
      if (replay !== null) return replay;
      const current = this.artifactState(command.projectId, target.artifactId, true);
      requireExpectedVersion(current.currentVersionId, target.expectedCurrentVersionId);
      if (current.archivedAt === null) return {artifact: this.artifactAnyState(command.projectId, current.id), changed: false};
      // A live artifact below an archived folder must stay archived (invariant A1).
      if (current.deletedAt === null) {
        const ancestor = nearestArchivedFolder(this.database, command.projectId, current.folderId);
        if (ancestor !== null) throw this.belowArchivedFolder(ancestor);
      }
      this.database.prepare(`
        UPDATE artifacts SET archived_at = NULL, archived_by = NULL, archive_group_id = NULL
        WHERE project_id = ? AND id = ?
      `).run(command.projectId, current.id);
      this.insertAction(command, current.id, current.currentVersionId, "unarchive");
      const result = {artifact: this.artifactAnyState(command.projectId, current.id), changed: true};
      this.insertIdempotency(command, current.id, current.currentVersionId, "unarchive", result);
      return result;
    });
  }

  async archiveFolder(
    command: ArchiveWrite & {readonly archiveGroupId: string},
    target: ArchiveFolder,
  ): Promise<FolderArchiveResult> {
    return this.transaction(() => {
      this.assertActive(command);
      const replay = this.folderReplay(command, "archive");
      if (replay !== null) return replay;
      const folder = this.folderState(command, target.folderId, false);
      requireRevision(folder, target.expectedRevision);
      if (folder.archivedAt !== null) return {folder: folderRecord(folder), changed: false, artifactCount: 0};
      const subtree = this.liveSubtree(command.projectId, folder.id);
      const {count} = countSchema.parse(this.database.prepare(`
        SELECT COUNT(*) AS count FROM artifacts
        WHERE project_id = ? AND deleted_at IS NULL AND folder_id IN (SELECT value FROM json_each(?))
      `).get(command.projectId, subtree));
      if (count > maximumArchiveGroupArtifacts) {
        throw new ArchiveRefused({
          reason: "too-large",
          message: `A folder with more than ${maximumArchiveGroupArtifacts} artifacts cannot be archived at once.`,
        });
      }
      const marked = idsSchema.parse(this.database.prepare(`
        SELECT id, current_version_id AS currentVersionId FROM artifacts
        WHERE project_id = ? AND deleted_at IS NULL AND archived_at IS NULL AND current_version_id IS NOT NULL
          AND folder_id IN (SELECT value FROM json_each(?))
        ORDER BY id
      `).all(command.projectId, subtree));
      const live = z.array(z.object({id: z.string()})).parse(this.database.prepare(`
        SELECT id FROM artifacts
        WHERE project_id = ? AND deleted_at IS NULL AND folder_id IN (SELECT value FROM json_each(?))
      `).all(command.projectId, subtree)).map(({id}) => id);
      this.refuseHeld(live);
      this.database.prepare(`
        UPDATE folders SET archived_at = ?, archived_by = ?, archive_group_id = ?
        WHERE project_id = ? AND archived_at IS NULL AND id IN (SELECT value FROM json_each(?))
      `).run(command.createdAt, command.principalId, command.archiveGroupId, command.projectId, subtree);
      this.database.prepare(`
        UPDATE artifacts SET archived_at = ?, archived_by = ?, archive_group_id = ?
        WHERE project_id = ? AND id IN (SELECT value FROM json_each(?))
      `).run(
        command.createdAt, command.principalId, command.archiveGroupId, command.projectId,
        JSON.stringify(marked.map(({id}) => id)),
      );
      for (const artifact of marked) this.insertAction(command, artifact.id, artifact.currentVersionId, "archive");
      const result = {
        folder: folderRecord(this.folderState(command, folder.id, false)),
        changed: true,
        artifactCount: marked.length,
      };
      this.insertFolderAction(command, folder.id, "archive", result);
      return result;
    });
  }

  async unarchiveFolder(command: ArchiveWrite, target: ArchiveFolder): Promise<FolderArchiveResult> {
    return this.transaction(() => {
      this.assertActive(command);
      const replay = this.folderReplay(command, "unarchive");
      if (replay !== null) return replay;
      const folder = this.folderState(command, target.folderId, true);
      requireRevision(folder, target.expectedRevision);
      if (folder.archivedAt === null || folder.archiveGroupId === null) {
        return {folder: folderRecord(folder), changed: false, artifactCount: 0};
      }
      if (folder.trashedAt === null) {
        const ancestor = nearestArchivedFolder(this.database, command.projectId, folder.parentFolderId);
        if (ancestor !== null) throw this.belowArchivedFolder(ancestor);
      }
      const group = folder.archiveGroupId;
      const cleared = idsSchema.parse(this.database.prepare(`
        SELECT id, current_version_id AS currentVersionId FROM artifacts
        WHERE project_id = ? AND archive_group_id = ? AND purged_at IS NULL AND current_version_id IS NOT NULL
        ORDER BY id
      `).all(command.projectId, group));
      for (const artifact of cleared) this.insertAction(command, artifact.id, artifact.currentVersionId, "unarchive");
      this.database.prepare(`
        UPDATE artifacts SET archived_at = NULL, archived_by = NULL, archive_group_id = NULL
        WHERE project_id = ? AND archive_group_id = ? AND purged_at IS NULL
      `).run(command.projectId, group);
      this.database.prepare(`
        UPDATE folders SET archived_at = NULL, archived_by = NULL, archive_group_id = NULL
        WHERE project_id = ? AND archive_group_id = ? AND purged_at IS NULL
      `).run(command.projectId, group);
      const result = {
        folder: folderRecord(this.folderState(command, folder.id, true)),
        changed: true,
        artifactCount: cleared.length,
      };
      this.insertFolderAction(command, folder.id, "unarchive", result);
      return result;
    });
  }

  private belowArchivedFolder(ancestor: {readonly id: string; readonly archivedAt: string}): ArchiveRefused {
    return new ArchiveRefused({
      reason: "folder-archived",
      archivedAt: ancestor.archivedAt,
      archivedFolderId: ancestor.id,
      message: "A folder above this item is archived. Unarchive that folder instead.",
    });
  }

  private artifact(projectId: string, artifactId: string): ArtifactRecord {
    const artifact = this.readArtifact(projectId, artifactId);
    if (artifact === null) throw new ArtifactNotFound({message: "The artifact does not exist."});
    return artifact;
  }

  /** Unarchive also answers for trashed artifacts, which the live reader leaves out. */
  private artifactAnyState(projectId: string, artifactId: string): ArtifactRecord {
    const live = this.readArtifact(projectId, artifactId);
    if (live !== null) return live;
    const row = z.object({
      id: z.string(), projectId: z.string(), name: z.string(), folderId: z.string().nullable(),
      accessSetting: z.enum(["account_required", "public_link"]), createdAt: z.string(),
      currentVersionId: z.string(), deletedAt: z.string().nullable(),
      archivedAt: z.string().nullable(), archivedBy: z.string().nullable(),
      archiveGroupId: z.string().nullable(), archivedFolderId: z.string().nullable(),
    }).optional().parse(this.database.prepare(`
      SELECT a.id, a.project_id AS projectId, a.name, a.folder_id AS folderId, a.access_setting AS accessSetting,
        a.created_at AS createdAt, a.current_version_id AS currentVersionId, a.deleted_at AS deletedAt,
        ${sqliteArtifactArchiveColumns("a")}
      FROM artifacts a WHERE a.project_id = ? AND a.id = ? AND a.purged_at IS NULL
    `).get(projectId, artifactId));
    if (row === undefined) throw new ArtifactNotFound({message: "The artifact does not exist."});
    const tags = z.array(z.object({tag: z.string()})).parse(this.database.prepare(
      "SELECT tag FROM artifact_tags WHERE artifact_id = ? ORDER BY tag",
    ).all(artifactId)).map(({tag}) => tag);
    return {...withArchiveMark(row), tags};
  }

  private artifactState(projectId: string, artifactId: string, includeTrashed: boolean) {
    const row = artifactStateSchema.optional().parse(this.database.prepare(`
      SELECT a.id, a.folder_id AS folderId, a.current_version_id AS currentVersionId, a.deleted_at AS deletedAt,
        a.purged_at AS purgedAt, ${sqliteArtifactArchiveColumns("a")}
      FROM artifacts a WHERE a.project_id = ? AND a.id = ?
    `).get(projectId, artifactId));
    if (row === undefined || row.purgedAt !== null || row.currentVersionId === null ||
      (!includeTrashed && row.deletedAt !== null)) {
      throw new ArtifactNotFound({message: "The artifact does not exist."});
    }
    return {...row, currentVersionId: row.currentVersionId};
  }

  private folderState(scope: ArchiveWrite, folderId: string, includeTrashed: boolean) {
    const row = folderRowSchema.optional().parse(this.database.prepare(`
      SELECT ${folderColumns} FROM folders f WHERE f.id = ? AND f.project_id = ? AND f.installation_id = ?
    `).get(folderId, scope.projectId, scope.installationId));
    if (row === undefined || row.purgedAt !== null || (!includeTrashed && row.trashedAt !== null)) {
      throw new FolderFailure({reason: "not-found", message: "The folder does not exist."});
    }
    return row;
  }

  private liveSubtree(projectId: string, folderId: string): string {
    return JSON.stringify(z.array(z.object({id: z.string()})).parse(this.database.prepare(`
      WITH RECURSIVE subtree(id, level) AS (
        SELECT ?, 1
        UNION ALL
        SELECT child.id, subtree.level + 1
        FROM folders child JOIN subtree ON child.parent_folder_id = subtree.id
        WHERE child.project_id = ? AND child.trashed_at IS NULL AND subtree.level <= ?
      )
      SELECT id FROM subtree
    `).all(folderId, projectId, maximumFolderDepth)).map(({id}) => id));
  }

  private refuseHeld(artifactIds: readonly string[]): void {
    const held = this.database.prepare(`
      SELECT 1 FROM comment_threads thread
      JOIN agent_dispatches dispatch ON dispatch.id = thread.dispatch_id
      WHERE thread.artifact_id IN (SELECT value FROM json_each(?)) AND dispatch.state IN ${heldStates}
      LIMIT 1
    `).get(JSON.stringify(artifactIds));
    if (held !== undefined) {
      throw new ArchiveRefused({
        reason: "dispatch-held",
        message: "An agent dispatch still holds comments on this item. Cancel or finish the dispatch before archiving.",
      });
    }
  }

  private artifactReplay(command: ArchiveWrite, operation: "archive" | "unarchive"): ArtifactArchiveResult | null {
    const row = replaySchema.optional().parse(this.database.prepare(`
      SELECT input_digest AS inputDigest, operation, placement_result_json AS result
      FROM idempotency_records WHERE project_id = ? AND idempotency_key = ?
    `).get(command.projectId, command.idempotencyKey));
    if (row === undefined) return null;
    if (row.inputDigest !== command.inputDigest || row.operation !== operation || row.result === null) {
      throw replayConflict();
    }
    return artifactResultSchema.parse(JSON.parse(row.result));
  }

  private folderReplay(command: ArchiveWrite, action: "archive" | "unarchive"): FolderArchiveResult | null {
    const row = z.object({inputDigest: z.string(), action: z.string(), result: z.string()}).optional()
      .parse(this.database.prepare(`
        SELECT input_digest AS inputDigest, action, result_json AS result
        FROM folder_actions WHERE project_id = ? AND idempotency_key = ?
      `).get(command.projectId, command.idempotencyKey));
    if (row === undefined) return null;
    if (row.inputDigest !== command.inputDigest || row.action !== action) throw replayConflict();
    return folderResultSchema.parse(JSON.parse(row.result));
  }

  private insertAction(
    command: ArchiveWrite, artifactId: string, versionId: string, action: "archive" | "unarchive",
  ): void {
    this.database.prepare(`
      INSERT INTO actions (
        id, project_id, artifact_id, version_id, action, principal_id,
        authorized_by_principal_id, idempotency_key, created_at
      ) VALUES (lower(hex(randomblob(16))), ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      command.projectId, artifactId, versionId, action, command.principalId,
      command.authorizedByPrincipalId, command.idempotencyKey, command.createdAt,
    );
  }

  private insertIdempotency(
    command: ArchiveWrite, artifactId: string, versionId: string, operation: "archive" | "unarchive",
    result: ArtifactArchiveResult,
  ): void {
    this.database.prepare(`
      INSERT INTO idempotency_records (
        project_id, idempotency_key, input_digest, artifact_id, version_id, operation,
        created_at, placement_result_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      command.projectId, command.idempotencyKey, command.inputDigest, artifactId, versionId,
      operation, command.createdAt, JSON.stringify(result),
    );
  }

  private insertFolderAction(
    command: ArchiveWrite, folderId: string, action: "archive" | "unarchive", result: FolderArchiveResult,
  ): void {
    this.database.prepare(`
      INSERT INTO folder_actions (
        project_id, folder_id, action, principal_id, authorized_by_principal_id,
        idempotency_key, input_digest, result_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      command.projectId, folderId, action, command.principalId, command.authorizedByPrincipalId,
      command.idempotencyKey, command.inputDigest, JSON.stringify(result), command.createdAt,
    );
  }

  private assertActive(scope: ArchiveWrite): void {
    const row = z.object({archivedAt: z.string().nullable()}).optional().parse(this.database.prepare(`
      SELECT archived_at AS archivedAt FROM projects WHERE id = ? AND installation_id = ?
    `).get(scope.projectId, scope.installationId));
    if (row === undefined) throw new ProjectNotFound({message: "The project does not exist."});
    if (row.archivedAt !== null) {
      throw new ProjectArchived({message: "The project is archived and cannot accept new work."});
    }
  }
}

const markSchema = z.object({
  archivedAt: z.string(),
  archivedByPrincipalId: z.string(),
  archiveGroupId: z.string(),
  archivedFolderId: z.string().optional(),
});
const recordSchema = z.object({
  id: z.string(),
  installationId: z.string(),
  projectId: z.string(),
  parentFolderId: z.string().nullable(),
  name: z.string(),
  nameKey: z.string(),
  revision: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  archive: markSchema.nullable().optional(),
});
const folderResultSchema = z.object({
  folder: recordSchema,
  changed: z.boolean(),
  artifactCount: z.number().int().nonnegative(),
});
const artifactResultSchema = z.object({
  artifact: z.object({
    id: z.string(),
    projectId: z.string(),
    name: z.string(),
    folderId: z.string().nullable().optional(),
    fileKind: z.string().optional(),
    accessSetting: z.enum(["account_required", "public_link"]),
    createdAt: z.string(),
    currentVersionId: z.string(),
    deletedAt: z.string().nullable(),
    tags: z.array(z.string()),
    archive: markSchema.nullable().optional(),
  }),
  changed: z.boolean(),
});

function folderRecord(row: z.infer<typeof folderRowSchema>): FolderRecord {
  const {trashedAt: _trashed, purgedAt: _purged, ...rest} = row;
  return withArchiveMark(rest);
}

function requireExpectedVersion(current: string, expected: string): void {
  if (current !== expected) {
    throw new PublishConflict({currentVersionId: current, message: `The artifact moved to version ${current}.`});
  }
}

function requireRevision(folder: z.infer<typeof folderRowSchema>, expected: number): void {
  if (folder.revision !== expected) {
    throw new FolderFailure({
      reason: "revision",
      current: {
        id: folder.id, installationId: folder.installationId, projectId: folder.projectId,
        parentFolderId: folder.parentFolderId, name: folder.name, nameKey: folder.nameKey,
        revision: folder.revision, createdAt: folder.createdAt, updatedAt: folder.updatedAt,
      },
      message: "The folder changed. Reload it and try again.",
    });
  }
}

function replayConflict(): IdempotencyConflict {
  return new IdempotencyConflict({message: "The idempotency key was already used with different input."});
}
