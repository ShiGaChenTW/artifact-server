import type {DatabaseSync} from "node:sqlite";
import {z} from "zod";

import type {
  ArtifactDescription, ArtifactDescriptionChange, ArtifactDescriptionResult, ArtifactDescriptionWrite,
} from "../core/descriptions.js";
import {viewArtifactDescription} from "../core/descriptions.js";
import {
  ArtifactNotFound, DescriptionFailure, IdempotencyConflict, ProjectArchived, ProjectNotFound, PublishConflict,
} from "../core/errors.js";
import type {ArtifactDescriptionRepository} from "../core/ports.js";
import {refuseArchivedArtifactRow} from "./sqlite-archive.js";

const descriptionSchema = z.object({
  artifactId: z.string(),
  short: z.string().nullable(),
  long: z.string().nullable(),
  versionId: z.string(),
  authorPrincipalId: z.string(),
  updatedAt: z.string(),
});

const descriptionColumns = `artifact_id AS artifactId, short_text AS short, long_text AS long,
  version_id AS versionId, author_principal_id AS authorPrincipalId, updated_at AS updatedAt`;

/** A stored row with the search key a set keeps when its short text is unchanged. */
const storedSchema = descriptionSchema.extend({shortSearchKey: z.string().nullable()})
  .transform(({shortSearchKey, ...description}) => ({
    description,
    short: description.short === null || shortSearchKey === null
      ? null
      : {text: description.short, searchKey: shortSearchKey},
  }));

const resultSchema = z.object({
  artifactId: z.string(),
  currentVersionId: z.string(),
  description: descriptionSchema.extend({stale: z.boolean()}).nullable(),
});
const replaySchema = z.object({inputDigest: z.string(), result: z.string()});
const artifactSchema = z.object({currentVersionId: z.string()});

/** Shares the compact catalog connection and write transaction with publication. */
export class SqliteDescriptions implements ArtifactDescriptionRepository {
  private readonly database: DatabaseSync;
  private readonly transaction: <A>(operation: () => A) => A;

  constructor(database: DatabaseSync, transaction: SqliteDescriptions["transaction"]) {
    this.database = database;
    this.transaction = transaction;
  }

  async writeArtifactDescription(
    command: ArtifactDescriptionWrite,
    change: ArtifactDescriptionChange,
  ): Promise<ArtifactDescriptionResult> {
    return this.transaction(() => {
      this.assertActive(command);
      const {currentVersionId} = this.artifact(command);
      const replay = this.database.prepare(`
        SELECT input_digest AS inputDigest, result_json AS result
        FROM artifact_description_actions WHERE project_id = ? AND idempotency_key = ?
      `).get(command.projectId, command.idempotencyKey);
      if (replay !== undefined) {
        const recorded = replaySchema.parse(replay);
        if (recorded.inputDigest !== command.inputDigest) {
          throw new IdempotencyConflict({message: "The idempotency key was already used with different input."});
        }
        return resultSchema.parse(JSON.parse(recorded.result));
      }
      refuseArchivedArtifactRow(this.database, command.projectId, command.artifactId);
      if (currentVersionId !== command.expectedCurrentVersionId) {
        throw new PublishConflict({currentVersionId, message: `The artifact moved to version ${currentVersionId}.`});
      }
      const existing = this.stored(command);
      const stored = change.kind === "confirm"
        ? this.confirm(command, existing?.description ?? null)
        : this.set(command, existing, change);
      const result: ArtifactDescriptionResult = {
        artifactId: command.artifactId,
        currentVersionId,
        description: stored === null ? null : viewArtifactDescription(stored, currentVersionId),
      };
      this.database.prepare(`
        INSERT INTO artifact_description_actions (
          project_id, idempotency_key, artifact_id, action, principal_id,
          authorized_by_principal_id, input_digest, result_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        command.projectId, command.idempotencyKey, command.artifactId, change.kind, command.principalId,
        command.authorizedByPrincipalId, command.inputDigest, JSON.stringify(result), command.createdAt,
      );
      return result;
    });
  }

  async readArtifactDescriptions(
    installationId: string,
    artifactIds: readonly string[],
  ): Promise<readonly ArtifactDescription[]> {
    return z.array(descriptionSchema).parse(this.database.prepare(`
      SELECT ${descriptionColumns} FROM artifact_descriptions
      WHERE installation_id = ? AND artifact_id IN (SELECT value FROM json_each(?))
    `).all(installationId, JSON.stringify(artifactIds)));
  }

  private set(
    command: ArtifactDescriptionWrite,
    existing: z.infer<typeof storedSchema> | null,
    change: Extract<ArtifactDescriptionChange, {kind: "set"}>,
  ): ArtifactDescription | null {
    const short = change.short === undefined ? existing?.short ?? null : change.short;
    const long = change.long === undefined ? existing?.description.long ?? null : change.long;
    if (short === null && long === null) {
      this.database.prepare("DELETE FROM artifact_descriptions WHERE installation_id = ? AND artifact_id = ?")
        .run(command.installationId, command.artifactId);
      return null;
    }
    this.database.prepare(`
      INSERT INTO artifact_descriptions (
        installation_id, artifact_id, project_id, short_text, short_search_key, long_text,
        version_id, author_principal_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (installation_id, artifact_id) DO UPDATE SET
        project_id = excluded.project_id, short_text = excluded.short_text,
        short_search_key = excluded.short_search_key, long_text = excluded.long_text,
        version_id = excluded.version_id, author_principal_id = excluded.author_principal_id,
        updated_at = excluded.updated_at
    `).run(
      command.installationId, command.artifactId, command.projectId, short?.text ?? null, short?.searchKey ?? null,
      long, command.expectedCurrentVersionId, command.principalId, command.createdAt,
    );
    return this.stored(command)?.description ?? null;
  }

  private confirm(command: ArtifactDescriptionWrite, existing: ArtifactDescription | null): ArtifactDescription {
    if (existing === null) {
      throw new DescriptionFailure({reason: "description-missing", message: "The artifact has no description to confirm."});
    }
    this.database.prepare(`
      UPDATE artifact_descriptions SET version_id = ?, author_principal_id = ?, updated_at = ?
      WHERE installation_id = ? AND artifact_id = ?
    `).run(
      command.expectedCurrentVersionId, command.principalId, command.createdAt,
      command.installationId, command.artifactId,
    );
    return {
      ...existing,
      versionId: command.expectedCurrentVersionId,
      authorPrincipalId: command.principalId,
      updatedAt: command.createdAt,
    };
  }

  private stored(command: ArtifactDescriptionWrite): z.infer<typeof storedSchema> | null {
    const row = this.database.prepare(`
      SELECT ${descriptionColumns}, short_search_key AS shortSearchKey
      FROM artifact_descriptions WHERE installation_id = ? AND artifact_id = ?
    `).get(command.installationId, command.artifactId);
    return row === undefined ? null : storedSchema.parse(row);
  }

  private artifact(command: ArtifactDescriptionWrite): z.infer<typeof artifactSchema> {
    const row = this.database.prepare(`
      SELECT current_version_id AS currentVersionId FROM artifacts
      WHERE project_id = ? AND id = ? AND deleted_at IS NULL AND current_version_id IS NOT NULL
    `).get(command.projectId, command.artifactId);
    if (row === undefined) throw new ArtifactNotFound({message: "The artifact does not exist."});
    return artifactSchema.parse(row);
  }

  private assertActive(command: ArtifactDescriptionWrite): void {
    const row = this.database.prepare(`
      SELECT archived_at AS archivedAt FROM projects WHERE id = ? AND installation_id = ?
    `).get(command.projectId, command.installationId);
    if (row === undefined) throw new ProjectNotFound({message: "The project does not exist."});
    if (row["archivedAt"] !== null) {
      throw new ProjectArchived({message: "The project is archived and cannot accept new work."});
    }
  }
}
