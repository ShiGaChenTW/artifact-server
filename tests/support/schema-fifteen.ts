import type {DatabaseSync} from "node:sqlite";

import {fileCatalogSqliteIndexes} from "../../src/storage/sqlite-file-catalog-schema.js";
import {downgradeToSchemaSixteen} from "./schema-sixteen.js";

/** Remove the schema 17 description tables and the schema 16 file-overview indexes from a populated runtime-built fixture. */
export function downgradeToSchemaFifteen(database: DatabaseSync): void {
  downgradeToSchemaSixteen(database);
  database.exec(`
    BEGIN IMMEDIATE;
    ${fileCatalogSqliteIndexes.map((name) => `DROP INDEX IF EXISTS ${name};`).join("\n    ")}
    PRAGMA user_version = 15;
    COMMIT;
  `);
}
