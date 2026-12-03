import type {DatabaseSync} from "node:sqlite";
import {z} from "zod";

import type {RecordedVersionView, VersionView, VersionViewRepository} from "../core/project-status.js";

const viewRowSchema = z.object({
  installationId: z.string(),
  projectId: z.string(),
  artifactId: z.string(),
  versionId: z.string(),
  principalId: z.string(),
  firstViewedAt: z.string(),
});

/**
 * Version views in the compact catalog (archive-spec.md section 8.2). The
 * first view per version and member is kept; a later view or a replay
 * changes nothing.
 */
export class SqliteVersionViews implements VersionViewRepository {
  readonly #database: DatabaseSync;
  readonly #transaction: <A>(operation: () => A) => A;

  constructor(database: DatabaseSync, transaction: <A>(operation: () => A) => A) {
    this.#database = database;
    this.#transaction = transaction;
  }

  recordVersionView(view: VersionView): Promise<RecordedVersionView> {
    return Promise.resolve().then(() => this.#transaction(() => {
      const inserted = this.#database.prepare(`
        INSERT INTO version_views (
          installation_id, project_id, artifact_id, version_id, principal_id, first_viewed_at
        )
        SELECT ?, version.project_id, version.artifact_id, version.id, ?, ?
        FROM versions version
        WHERE version.project_id = ? AND version.artifact_id = ? AND version.id = ?
        ON CONFLICT (version_id, principal_id) DO NOTHING
      `).run(
        view.installationId, view.principalId, view.firstViewedAt,
        view.projectId, view.artifactId, view.versionId,
      );
      const stored = viewRowSchema.parse(this.#database.prepare(`
        SELECT installation_id AS installationId, project_id AS projectId,
          artifact_id AS artifactId, version_id AS versionId,
          principal_id AS principalId, first_viewed_at AS firstViewedAt
        FROM version_views WHERE version_id = ? AND principal_id = ?
      `).get(view.versionId, view.principalId));
      return {recorded: Number(inserted.changes) > 0, view: stored};
    }));
  }
}
