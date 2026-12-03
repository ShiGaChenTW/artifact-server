import type {DatabaseSync} from "node:sqlite";

/**
 * Schema revision that stores version views (archive-spec.md sections 8.2
 * and 11). Kept a self-contained step so it can be renumbered when parallel
 * schema work merges.
 */
export const versionViewSqliteSchemaVersion = 19;

/**
 * Add the version view record. Existing data has no views, so nothing is
 * backfilled. Runs inside the caller's migration transaction, so an
 * interrupted run leaves schema 18 intact and a rerun completes it.
 */
export function migrateSqliteVersionViews(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE version_views (
      installation_id TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id),
      artifact_id TEXT NOT NULL REFERENCES artifacts(id),
      version_id TEXT NOT NULL REFERENCES versions(id),
      principal_id TEXT NOT NULL,
      first_viewed_at TEXT NOT NULL,
      PRIMARY KEY (version_id, principal_id)
    ) STRICT;
    CREATE INDEX version_views_artifact ON version_views (artifact_id);
    PRAGMA user_version = ${versionViewSqliteSchemaVersion};
  `);
}
