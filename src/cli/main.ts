#!/usr/bin/env node

import {homedir} from "node:os";
import {readFile} from "node:fs/promises";
import path from "node:path";

import {Command} from "commander";
import {z} from "zod";

import type {ProductBuildInformation} from "../lifecycle/support-manifest.js";

// AI clients start `mcp` for every stdio session, and the MCP client starts a
// second disposable process to probe the protocol era. Those commands load only
// the onboarding module, not the server runtime that every other command needs.
const localMcpCommandNames: ReadonlySet<string> = new Set([
  "connect",
  "disconnect",
  "doctor",
  "mcp",
]);

const packageMetadataSchema = z.object({version: z.string().min(1)});
const packageMetadata = packageMetadataSchema.parse(
  JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8")),
);
const productBuild: ProductBuildInformation = {
  imageRevision: process.env["ARTIFACT_SERVER_IMAGE_REVISION"] ?? null,
  product: "artifact-server",
  productVersion: packageMetadata.version,
  schemaVersion: 1,
};

const program = new Command()
  .name("artifactserver")
  .description("Run Artifact Server.")
  .version(packageMetadata.version)
  .showHelpAfterError();

const defaultUserDataDirectory = path.join(homedir(), ".artifact-server");

try {
  if (localMcpCommandNames.has(process.argv[2] ?? "")) {
    const {configureMcpOnboardingCommands} = await import(
      "./mcp-onboarding-commands.js"
    );
    configureMcpOnboardingCommands(program, {
      defaultDataDirectory: defaultUserDataDirectory,
      productVersion: packageMetadata.version,
    });
  } else {
    const {configureCliProgram} = await import("./cli-program.js");
    configureCliProgram(program, {
      build: productBuild,
      defaultUserDataDirectory,
    });
  }
  await program.parseAsync();
} catch (cause) {
  process.exitCode = 1;
  process.stderr.write(`${renderCliFailure(cause)}\n`);
}

function renderCliFailure(cause: unknown): string {
  if (cause instanceof z.ZodError) {
    return "Artifact Server: The command input or environment does not match the required format.";
  }
  if (cause instanceof Error && cause.message.trim().length > 0) {
    return `Artifact Server: ${cause.message}`;
  }
  return "Artifact Server: The command failed.";
}
