import type {DatabaseSync} from "node:sqlite";

/** Remove the schema 19 version views from a populated runtime-built fixture. */
export function downgradeToSchemaEighteen(database: DatabaseSync): void {
  database.exec(`
    BEGIN IMMEDIATE;
    DROP TABLE version_views;
    PRAGMA user_version = 18;
    COMMIT;
  `);
}
