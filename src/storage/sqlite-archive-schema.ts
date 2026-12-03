import type {DatabaseSync} from "node:sqlite";
import {z} from "zod";

/**
 * Schema revision that stores file and folder archive marks
 * (archive-spec.md section 11). Kept a self-contained step so it can be
 * renumbered when parallel schema work merges.
 */
export const archiveSqliteSchemaVersion = 18;

/** Artifact operations recorded in idempotency_records from this revision on. */
export const archiveIdempotencyOperations = [
  "publish", "restore", "change_access", "change_tags", "delete", "rename", "move",
  "recover", "purge", "archive", "unarchive",
] as const;

/** Folder actions recorded in folder_actions from this revision on. */
export const archiveFolderActions = [
  "create", "rename", "move", "rename_move", "delete", "recover", "purge", "archive", "unarchive",
] as const;

const sqlList = (values: readonly string[]) => values.map((value) => `'${value}'`).join(", ");

/**
 * Add archive marks to artifacts and folders and widen the two action
 * vocabularies. Existing data needs no backfill: a null mark is exactly an
 * active item. Runs inside the caller's migration transaction, so an
 * interrupted run leaves schema 17 intact and a rerun completes it.
 */
export function migrateSqliteArchive(database: DatabaseSync): void {
  const triggers = z.array(z.object({sql: z.string()})).parse(database.prepare(
    "SELECT sql FROM sqlite_schema WHERE type = 'trigger' AND tbl_name = 'idempotency_records'",
  ).all());
  database.exec(`
    ALTER TABLE artifacts ADD COLUMN archived_at TEXT;
    ALTER TABLE artifacts ADD COLUMN archived_by TEXT;
    ALTER TABLE artifacts ADD COLUMN archive_group_id TEXT;
    CREATE INDEX artifacts_archive_group
      ON artifacts (archive_group_id) WHERE archive_group_id IS NOT NULL;

    ALTER TABLE folders ADD COLUMN archived_at TEXT;
    ALTER TABLE folders ADD COLUMN archived_by TEXT;
    ALTER TABLE folders ADD COLUMN archive_group_id TEXT;
    CREATE INDEX folders_archive_group
      ON folders (archive_group_id) WHERE archive_group_id IS NOT NULL;

    CREATE TABLE folder_actions_archive (
      project_id TEXT NOT NULL REFERENCES projects(id),
      folder_id TEXT NOT NULL,
      action TEXT NOT NULL CHECK (action IN (${sqlList(archiveFolderActions)})),
      principal_id TEXT NOT NULL,
      authorized_by_principal_id TEXT,
      idempotency_key TEXT NOT NULL,
      input_digest TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, idempotency_key)
    ) STRICT;
    INSERT INTO folder_actions_archive SELECT
      project_id, folder_id, action, principal_id, authorized_by_principal_id,
      idempotency_key, input_digest, result_json, created_at
    FROM folder_actions;
    DROP TABLE folder_actions;
    ALTER TABLE folder_actions_archive RENAME TO folder_actions;
    CREATE UNIQUE INDEX folder_creation_identity
      ON folder_actions (folder_id) WHERE action = 'create';

    CREATE TABLE idempotency_records_archive (
      project_id TEXT NOT NULL REFERENCES projects(id),
      idempotency_key TEXT NOT NULL,
      input_digest TEXT NOT NULL,
      artifact_id TEXT NOT NULL REFERENCES artifacts(id),
      version_id TEXT NOT NULL REFERENCES versions(id),
      operation TEXT NOT NULL DEFAULT 'publish' CHECK (operation IN (${sqlList(archiveIdempotencyOperations)})),
      access_setting TEXT CHECK (access_setting IS NULL OR access_setting IN ('account_required', 'public_link')),
      tags_json TEXT,
      created_at TEXT NOT NULL,
      placement_result_json TEXT,
      PRIMARY KEY (project_id, idempotency_key)
    ) STRICT;
    INSERT INTO idempotency_records_archive SELECT
      project_id, idempotency_key, input_digest, artifact_id, version_id,
      operation, access_setting, tags_json, created_at, placement_result_json
    FROM idempotency_records;
    DROP TABLE idempotency_records;
    ALTER TABLE idempotency_records_archive RENAME TO idempotency_records;
  `);
  for (const trigger of triggers) database.exec(trigger.sql);
  database.exec(`PRAGMA user_version = ${archiveSqliteSchemaVersion};`);
}
