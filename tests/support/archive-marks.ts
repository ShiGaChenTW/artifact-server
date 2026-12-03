import path from "node:path";
import {DatabaseSync} from "node:sqlite";

import type {TestInstallation} from "./runtime-harness.js";

/**
 * Seed archive marks the way a schema-18 archive writes them, for tests of
 * other features that only need an archived fixture; the archive operations
 * themselves are proved in arv-archive-core and arv-archive-surfaces tests.
 */
export function markArchived(
  installation: TestInstallation,
  table: "artifacts" | "folders",
  ids: readonly string[],
  archiveGroupId = `agp_seeded_${ids.join("_")}`,
): void {
  const database = new DatabaseSync(path.join(installation.dataDirectory, "artifact-server.db"), {timeout: 5_000});
  try {
    database.prepare(`
      UPDATE ${table} SET archived_at = '2026-11-24T00:00:00.000Z', archived_by = 'usr_archive_seed',
        archive_group_id = ?
      WHERE id IN (SELECT value FROM json_each(?))
    `).run(archiveGroupId, JSON.stringify(ids));
  } finally {
    database.close();
  }
}
