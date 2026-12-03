import type {DatabaseSync} from "node:sqlite";
import {z} from "zod";

import {downgradeToSchemaEighteen} from "./schema-eighteen.js";

/** Remove the schema 19 version views and the schema 18 archive marks and action kinds from a populated runtime-built fixture. */
export function downgradeToSchemaSeventeen(database: DatabaseSync): void {
  downgradeToSchemaEighteen(database);
  const triggers = z.array(z.object({sql: z.string()})).parse(database.prepare(
    "SELECT sql FROM sqlite_schema WHERE type = 'trigger' AND tbl_name = 'idempotency_records'",
  ).all());
  database.exec(`
    BEGIN IMMEDIATE;
    DROP INDEX artifacts_archive_group;
    ALTER TABLE artifacts DROP COLUMN archived_at;
    ALTER TABLE artifacts DROP COLUMN archived_by;
    ALTER TABLE artifacts DROP COLUMN archive_group_id;
    DROP INDEX folders_archive_group;
    ALTER TABLE folders DROP COLUMN archived_at;
    ALTER TABLE folders DROP COLUMN archived_by;
    ALTER TABLE folders DROP COLUMN archive_group_id;

    DELETE FROM folder_actions WHERE action IN ('archive', 'unarchive');
    CREATE TABLE folder_actions_seventeen (
      project_id TEXT NOT NULL REFERENCES projects(id),
      folder_id TEXT NOT NULL,
      action TEXT NOT NULL CHECK (action IN (
        'create', 'rename', 'move', 'rename_move', 'delete', 'recover', 'purge'
      )),
      principal_id TEXT NOT NULL,
      authorized_by_principal_id TEXT,
      idempotency_key TEXT NOT NULL,
      input_digest TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, idempotency_key)
    ) STRICT;
    INSERT INTO folder_actions_seventeen SELECT * FROM folder_actions;
    DROP TABLE folder_actions;
    ALTER TABLE folder_actions_seventeen RENAME TO folder_actions;
    CREATE UNIQUE INDEX folder_creation_identity
      ON folder_actions (folder_id) WHERE action = 'create';

    DELETE FROM idempotency_records WHERE operation IN ('archive', 'unarchive');
    CREATE TABLE idempotency_records_seventeen (
      project_id TEXT NOT NULL REFERENCES projects(id),
      idempotency_key TEXT NOT NULL,
      input_digest TEXT NOT NULL,
      artifact_id TEXT NOT NULL REFERENCES artifacts(id),
      version_id TEXT NOT NULL REFERENCES versions(id),
      operation TEXT NOT NULL DEFAULT 'publish' CHECK (operation IN (
        'publish', 'restore', 'change_access', 'change_tags', 'delete', 'rename', 'move',
        'recover', 'purge'
      )),
      access_setting TEXT CHECK (access_setting IS NULL OR access_setting IN ('account_required', 'public_link')),
      tags_json TEXT,
      created_at TEXT NOT NULL,
      placement_result_json TEXT,
      PRIMARY KEY (project_id, idempotency_key)
    ) STRICT;
    INSERT INTO idempotency_records_seventeen SELECT * FROM idempotency_records;
    DROP TABLE idempotency_records;
    ALTER TABLE idempotency_records_seventeen RENAME TO idempotency_records;
    ${triggers.map(({sql}) => `${sql};`).join("\n    ")}
    PRAGMA user_version = 17;
    COMMIT;
  `);
}
