import {DatabaseSync} from "node:sqlite";

import {z} from "zod";

import type {
  ProjectSummaryFacts, ProjectSummaryRepository, ReadProjectSummaries,
} from "../core/project-status.js";
import {readProjectInsightRows} from "./sqlite-artifact-insights.js";

const count = z.number().int().nonnegative();

const statusRowSchema = z.object({
  projectId: z.string(),
  createdAt: z.string(),
  archivedAt: z.string().nullable(),
  openThreads: count,
  archivedOpenThreads: count,
  archivedArtifacts: count,
  awaitingReviewArtifacts: count,
  gitHistoryEnabled: z.union([z.literal(0), z.literal(1)]),
  mappedVersions: count,
  unmappedVersions: count,
  pendingJobs: count,
  budgetLimitedJobs: count,
});

/** Bound as `installationId, projectId, projectId` against `project.*`. */
const scope = "project.installation_id = ? AND (? IS NULL OR project.id = ?)";

/** A comment or reply written by a direct human member (archive-spec.md section 8.1). */
const directHuman = (alias: string) =>
  `${alias}.author_principal_kind = 'human' AND ${alias}.author_authorized_by_principal_id IS NULL`;

/**
 * Read the project summary facts in one snapshot (archive-spec.md section
 * 8.3): the DSH-006 row, then one grouped status and Git history pass. The
 * statement count is fixed; it never grows with the number of projects.
 * The caller owns the read transaction.
 */
export function readProjectSummaryFacts(
  database: DatabaseSync,
  installationId: string,
  command: ReadProjectSummaries,
): ProjectSummaryFacts[] {
  const insightRows = readProjectInsightRows(database, installationId, command.projectId, null);
  const scoped = [installationId, command.projectId, command.projectId];
  const statusRows = z.array(statusRowSchema).parse(database.prepare(`
    SELECT project.id AS projectId, project.created_at AS createdAt,
      project.archived_at AS archivedAt,
      COALESCE(threads.openThreads, 0) AS openThreads,
      COALESCE(threads.archivedOpenThreads, 0) AS archivedOpenThreads,
      COALESCE(archived.archivedArtifacts, 0) AS archivedArtifacts,
      COALESCE(awaiting.awaitingReviewArtifacts, 0) AS awaitingReviewArtifacts,
      COALESCE(setting.enabled, 0) AS gitHistoryEnabled,
      COALESCE(mirrored.mappedVersions, 0) AS mappedVersions,
      COALESCE(mirrored.unmappedVersions, 0) AS unmappedVersions,
      COALESCE(jobs.pendingJobs, 0) AS pendingJobs,
      COALESCE(jobs.budgetLimitedJobs, 0) AS budgetLimitedJobs
    FROM projects project
    LEFT JOIN (
      -- Open threads split by whether their artifact is archived; trashed
      -- artifacts count in neither, as in the dashboard.
      SELECT thread.project_id AS projectId,
        SUM(artifact.archived_at IS NULL) AS openThreads,
        SUM(artifact.archived_at IS NOT NULL) AS archivedOpenThreads
      FROM comment_threads thread
      INNER JOIN artifacts artifact ON artifact.id = thread.artifact_id
      INNER JOIN projects project ON project.id = thread.project_id
      WHERE ${scope} AND thread.installation_id = project.installation_id
        AND artifact.deleted_at IS NULL AND thread.state = 'open'
      GROUP BY thread.project_id
    ) threads ON threads.projectId = project.id
    LEFT JOIN (
      SELECT artifact.project_id AS projectId, COUNT(*) AS archivedArtifacts
      FROM artifacts artifact
      INNER JOIN projects project ON project.id = artifact.project_id
      WHERE ${scope} AND artifact.deleted_at IS NULL AND artifact.archived_at IS NOT NULL
      GROUP BY artifact.project_id
    ) archived ON archived.projectId = project.id
    LEFT JOIN (
      -- An active artifact awaits review when its current version is recent
      -- and no member has viewed it, commented on it or replied on it.
      SELECT artifact.project_id AS projectId, COUNT(*) AS awaitingReviewArtifacts
      FROM artifacts artifact
      INNER JOIN projects project ON project.id = artifact.project_id
      INNER JOIN versions current ON current.id = artifact.current_version_id
      WHERE ${scope} AND artifact.deleted_at IS NULL AND artifact.archived_at IS NULL
        AND current.created_at >= ?
        AND NOT EXISTS (SELECT 1 FROM version_views view WHERE view.version_id = current.id)
        AND NOT EXISTS (
          SELECT 1 FROM comment_threads thread
          WHERE thread.version_id = current.id AND ${directHuman("thread")}
        )
        AND NOT EXISTS (
          SELECT 1 FROM comment_replies reply
          INNER JOIN comment_threads thread ON thread.id = reply.thread_id
          WHERE thread.version_id = current.id AND ${directHuman("reply")}
        )
      GROUP BY artifact.project_id
    ) awaiting ON awaiting.projectId = project.id
    LEFT JOIN git_history_project_settings setting
      ON setting.project_id = project.id AND setting.installation_id = project.installation_id
    LEFT JOIN (
      -- The same counts the project Git history read derives its state from.
      SELECT version.project_id AS projectId,
        SUM(mapping.version_id IS NOT NULL) AS mappedVersions,
        SUM(mapping.version_id IS NULL) AS unmappedVersions
      FROM versions version
      INNER JOIN artifacts artifact ON artifact.id = version.artifact_id
      INNER JOIN projects project ON project.id = version.project_id
      LEFT JOIN git_history_mappings mapping
        ON mapping.installation_id = project.installation_id
        AND mapping.project_id = version.project_id
        AND mapping.artifact_id = version.artifact_id
        AND mapping.version_id = version.id
        AND mapping.status = 'recorded'
      WHERE ${scope} AND artifact.deleted_at IS NULL
      GROUP BY version.project_id
    ) mirrored ON mirrored.projectId = project.id
    LEFT JOIN (
      SELECT job.project_id AS projectId,
        SUM(job.state IN ('queued', 'claimed')) AS pendingJobs,
        SUM(job.state = 'queued' AND job.last_error = 'budget_limited') AS budgetLimitedJobs
      FROM git_history_jobs job
      INNER JOIN projects project ON project.id = job.project_id
      WHERE ${scope} AND job.installation_id = project.installation_id
        AND job.kind = 'mirror-version'
      GROUP BY job.project_id
    ) jobs ON jobs.projectId = project.id
    WHERE ${scope}
    ORDER BY project.created_at, project.id
  `).all(
    ...scoped,
    ...scoped,
    ...scoped,
    command.awaitingReviewSince,
    ...scoped,
    ...scoped,
    ...scoped,
  ));
  const statusByProject = new Map(statusRows.map((row) => [row.projectId, row]));
  return insightRows.flatMap((row) => {
    const status = statusByProject.get(row.projectId);
    if (status === undefined) return [];
    return [{
      projectId: row.projectId,
      name: row.name,
      createdAt: status.createdAt,
      archivedAt: status.archivedAt,
      artifactCount: row.artifactCount,
      versionCount: row.versionCount,
      latestVersionAt: row.latestVersionAt,
      logicalBytes: row.logicalBytes,
      inProgressDispatches: row.inProgressDispatches,
      failedDispatches: row.failedDispatches,
      openThreads: status.openThreads,
      archivedOpenThreads: status.archivedOpenThreads,
      archivedArtifacts: status.archivedArtifacts,
      awaitingReviewArtifacts: status.awaitingReviewArtifacts,
      gitHistory: {
        budgetLimitedJobs: status.budgetLimitedJobs,
        enabled: status.gitHistoryEnabled === 1,
        mappedVersions: status.mappedVersions,
        pendingJobs: status.pendingJobs,
        unmappedVersions: status.unmappedVersions,
      },
    }];
  });
}

/**
 * Read-only project summaries over the local SQLite database. Like the
 * dashboard store, it owns a separate query-only connection, so a summary
 * read can never write, and every figure comes from one read transaction.
 */
export class SqliteProjectSummaryStore implements ProjectSummaryRepository {
  readonly #database: DatabaseSync;
  readonly #installationId: string;

  constructor(databasePath: string, installationId = "local") {
    this.#installationId = installationId;
    this.#database = new DatabaseSync(databasePath, {
      allowExtension: false,
      enableForeignKeyConstraints: true,
      timeout: 5_000,
    });
    this.#database.enableDefensive(true);
    this.#database.exec("PRAGMA query_only = ON;");
  }

  close(): void {
    this.#database.close();
  }

  readProjectSummaries(command: ReadProjectSummaries): Promise<readonly ProjectSummaryFacts[]> {
    return Promise.resolve().then(() => {
      this.#database.exec("BEGIN");
      try {
        return readProjectSummaryFacts(this.#database, this.#installationId, command);
      } finally {
        this.#database.exec("COMMIT");
      }
    });
  }
}
