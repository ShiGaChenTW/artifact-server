import type {DatabaseSync} from "node:sqlite";

/**
 * Schema revision that stores artifact descriptions. Kept a self-contained
 * step so it can be renumbered when parallel schema work merges.
 */
export const descriptionSqliteSchemaVersion = 17;

/**
 * Add the description table and its idempotency records. Existing artifacts
 * have no description, so nothing is backfilled. Runs inside the caller's
 * migration transaction.
 */
export function migrateSqliteDescriptions(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE artifact_descriptions (
      installation_id TEXT NOT NULL,
      artifact_id TEXT NOT NULL REFERENCES artifacts(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      short_text TEXT,
      short_search_key TEXT,
      long_text TEXT,
      version_id TEXT NOT NULL REFERENCES versions(id),
      author_principal_id TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (installation_id, artifact_id),
      CHECK (short_text IS NOT NULL OR long_text IS NOT NULL),
      CHECK ((short_text IS NULL) = (short_search_key IS NULL))
    ) STRICT;

    CREATE INDEX artifact_descriptions_artifact ON artifact_descriptions (artifact_id);

    CREATE TABLE artifact_description_actions (
      project_id TEXT NOT NULL REFERENCES projects(id),
      idempotency_key TEXT NOT NULL,
      artifact_id TEXT NOT NULL,
      action TEXT NOT NULL CHECK (action IN ('set', 'confirm')),
      principal_id TEXT NOT NULL,
      authorized_by_principal_id TEXT,
      input_digest TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, idempotency_key)
    ) STRICT;

    PRAGMA user_version = ${descriptionSqliteSchemaVersion};
  `);
}
