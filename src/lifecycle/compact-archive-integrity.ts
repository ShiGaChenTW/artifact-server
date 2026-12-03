import type {DatabaseSync} from "node:sqlite";
import {z} from "zod";

import type {IntegrityProblem} from "./integrity-check.js";

const artifactRows = z.array(z.object({artifactId: z.string(), versionId: z.string().nullable()}));
const folderIds = z.array(z.object({folderId: z.string()}));

/**
 * Check archive marks written by schema 18 (archive-spec.md sections 4 and
 * 11): the three mark columns agree, invariant A1 holds (no live, unarchived
 * folder or artifact sits in a live, archived folder), and no archive group
 * spans two projects.
 */
export function readCompactArchiveProblems(database: DatabaseSync): IntegrityProblem[] {
  const archive = database.prepare("SELECT 1 FROM pragma_table_info('folders') WHERE name = 'archive_group_id'")
    .get() !== undefined;
  if (!archive) return [];
  const problems: IntegrityProblem[] = [];
  const disagree = "((archived_at IS NULL) <> (archive_group_id IS NULL) OR (archived_at IS NULL) <> (archived_by IS NULL))";
  for (const {folderId} of folderIds.parse(database.prepare(`
    SELECT id AS folderId FROM folders WHERE ${disagree} ORDER BY id
  `).all())) {
    problems.push(folderProblem("archive_state_invalid", folderId,
      "The folder's archive time, archiving principal, and archive group disagree."));
  }
  for (const row of artifactRows.parse(database.prepare(`
    SELECT id AS artifactId, current_version_id AS versionId FROM artifacts WHERE ${disagree} ORDER BY id
  `).all())) {
    problems.push(artifactProblem("archive_state_invalid", row,
      "The artifact's archive time, archiving principal, and archive group disagree."));
  }
  for (const {folderId} of folderIds.parse(database.prepare(`
    SELECT child.id AS folderId
    FROM folders child JOIN folders parent ON parent.id = child.parent_folder_id
    WHERE child.trashed_at IS NULL AND child.purged_at IS NULL AND child.archived_at IS NULL
      AND parent.trashed_at IS NULL AND parent.purged_at IS NULL AND parent.archived_at IS NOT NULL
    ORDER BY child.id
  `).all())) {
    problems.push(folderProblem("archive_placement_invalid", folderId,
      "An active folder sits in an archived folder."));
  }
  for (const row of artifactRows.parse(database.prepare(`
    SELECT artifact.id AS artifactId, artifact.current_version_id AS versionId
    FROM artifacts artifact JOIN folders folder ON folder.id = artifact.folder_id
    WHERE artifact.deleted_at IS NULL AND artifact.archived_at IS NULL
      AND folder.trashed_at IS NULL AND folder.purged_at IS NULL AND folder.archived_at IS NOT NULL
    ORDER BY artifact.id
  `).all())) {
    problems.push(artifactProblem("archive_placement_invalid", row,
      "An active artifact sits in an archived folder."));
  }
  for (const {folderId} of folderIds.parse(database.prepare(`
    SELECT COALESCE(MIN(folder_id), 'unknown') AS folderId FROM (
      SELECT id AS folder_id, project_id, archive_group_id FROM folders WHERE archive_group_id IS NOT NULL
      UNION ALL
      SELECT NULL, project_id, archive_group_id FROM artifacts WHERE archive_group_id IS NOT NULL
    )
    GROUP BY archive_group_id HAVING COUNT(DISTINCT project_id) > 1
    ORDER BY folderId
  `).all())) {
    problems.push(folderProblem("archive_group_mismatch", folderId,
      "An archive group spans more than one project."));
  }
  return problems;
}

type ArchiveProblemCode = Extract<IntegrityProblem["code"], `archive_${string}`>;

function folderProblem(code: ArchiveProblemCode, folderId: string, message: string): IntegrityProblem {
  return {artifactId: "unknown", folderId, code, message, path: null, versionId: null};
}

function artifactProblem(
  code: ArchiveProblemCode,
  row: z.infer<typeof artifactRows>[number],
  message: string,
): IntegrityProblem {
  return {artifactId: row.artifactId, code, message, path: null, versionId: row.versionId};
}
