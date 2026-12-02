import type {DatabaseSync} from "node:sqlite";

/** Remove the schema 17 description tables from a populated runtime-built fixture. */
export function downgradeToSchemaSixteen(database: DatabaseSync): void {
  database.exec(`
    BEGIN IMMEDIATE;
    DROP TABLE artifact_description_actions;
    DROP TABLE artifact_descriptions;
    PRAGMA user_version = 16;
    COMMIT;
  `);
}
