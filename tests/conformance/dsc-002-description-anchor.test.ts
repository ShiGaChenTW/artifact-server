import {randomUUID} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";

import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {z} from "zod";

import {issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {
  callTool, commitOverHttp, descriptionSchema, listToolNames, runCli, runCliFailure, stageHtml,
} from "../support/description-surfaces.js";
import {publishVersion} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, removeTestInstallation, startTestServer,
  type RunningTestServer, type TestInstallation,
} from "../support/runtime-harness.js";

const defaultProject = "prj_default";
const published = z.object({
  artifact: z.object({id: z.string(), currentVersionId: z.string()}).loose(),
  version: z.object({id: z.string()}).loose(),
  replayed: z.boolean(),
  description: descriptionSchema.nullable().optional(),
  descriptionError: z.object({code: z.string(), message: z.string()}).strict().optional(),
}).loose();
const described = z.object({artifact: z.object({description: descriptionSchema.nullable()}).loose()}).loose();
const failure = z.object({error: z.object({code: z.string(), message: z.string()}).loose()});
const toolFailure = z.object({error: z.object({code: z.string()}).loose()});
type Json = z.infer<ReturnType<typeof z.json>>;

describe("file description anchors", () => {
  let installation: TestInstallation;
  let server: RunningTestServer | null;

  beforeEach(async () => {
    installation = await createTestInstallation();
    server = await startTestServer(installation);
  });
  afterEach(async () => {
    if (server !== null) await server.stop();
    server = null;
    await removeTestInstallation(installation);
  });

  test("DSC-002-B: publishing with a description anchors it to the new version; a later version leaves it stale until it is confirmed, rewritten or its version restored", async () => {
    const short = "Q3 revenue";
    const long = "Board deck source.\nCheck the regional split first.";

    // HTTP: a new artifact carries its description from the first version, and a replay replays it.
    const first = await stageHtml(running(), installation.apiToken, "<p>v1</p>", defaultProject);
    const key = randomUUID();
    const body = {target: {kind: "new_artifact", name: "q3.html", accessSetting: "account_required"}, description: {short, long}};
    const created = await commitOverHttp(installation.apiToken, first.commitUrl, key, body);
    expect(created.status).toBe(201);
    const v1 = published.parse(await created.json());
    const anchoredToV1 = {
      short, long, versionId: v1.version.id, authorPrincipalId: "local-api-token", updatedAt: expect.any(String), stale: false,
    };
    expect(v1.description).toEqual(anchoredToV1);
    const replay = await commitOverHttp(installation.apiToken, first.commitUrl, key, body);
    expect(replay.status).toBe(200);
    expect(published.parse(await replay.json())).toMatchObject({replayed: true, description: v1.description});
    const artifactId = v1.artifact.id;
    expect(await httpDescription(artifactId)).toEqual(v1.description);

    // A new version without a description keeps the text and reports it stale on HTTP and MCP.
    const v2 = await nextVersion(artifactId, v1.version.id, "<p>v2</p>");
    const staleView = {...anchoredToV1, updatedAt: v1.description?.updatedAt, stale: true};
    expect(await httpDescription(artifactId)).toEqual(staleView);
    expect((await callTool(running(), installation.apiToken, "artifact_get", {artifactId})).structuredContent)
      .toMatchObject({artifact: {description: staleView}});

    // Confirming over MCP moves the anchor and clears stale.
    const confirmed = await callTool(running(), installation.apiToken, "artifact_confirm_description", {
      artifactId, expectedCurrentVersionId: v2, idempotencyKey: randomUUID(),
    });
    expect(confirmed.isError).not.toBe(true);
    expect(confirmed.structuredContent).toEqual({
      artifactId, description: {...anchoredToV1, versionId: v2, updatedAt: expect.any(String)},
    });
    expect(await httpDescription(artifactId)).toMatchObject({short, long, versionId: v2, stale: false});

    // MCP: a new version that supplies only the long text keeps the short text and anchors both to it.
    const third = await stageHtml(running(), installation.apiToken, "<p>v3</p>", defaultProject);
    const committed = await callTool(running(), installation.apiToken, "artifact_commit_upload", {
      uploadId: third.uploadId, idempotencyKey: randomUUID(), projectId: defaultProject,
      target: {kind: "new_version", artifactId, expectedCurrentVersionId: v2},
      description: {long: "Final numbers after the audit."},
    });
    expect(committed.isError).not.toBe(true);
    const v3 = published.parse(committed.structuredContent);
    expect(v3.description).toMatchObject({short, long: "Final numbers after the audit.", versionId: v3.version.id, stale: false});

    // Restoring the anchored version after a newer one clears stale without touching the text.
    const v4 = await nextVersion(artifactId, v3.version.id, "<p>v4</p>");
    expect(await httpDescription(artifactId)).toMatchObject({versionId: v3.version.id, stale: true});
    const restored = await callTool(running(), installation.apiToken, "artifact_restore_version", {
      artifactId, expectedCurrentVersionId: v4, versionId: v3.version.id, idempotencyKey: randomUUID(),
    });
    expect(restored.isError).not.toBe(true);
    expect(await httpDescription(artifactId)).toEqual(v3.description);

    // CLI: publish --short/--long writes the description with the first version.
    const tokenFile = await writeTokenFile();
    const directory = path.join(installation.dataDirectory, "cli-publish");
    await mkdir(directory);
    await writeFile(path.join(directory, "notes.html"), "<p>notes</p>");
    const viaCli = published.parse(await runCli(running(), tokenFile, [
      "publish", path.join(directory, "notes.html"), "--project", defaultProject, "--name", "notes.html",
      "--short", "會議筆記", "--long", "Decisions from Monday.", "--profile-data", path.join(installation.dataDirectory, "cli"),
    ]));
    expect(viaCli.description).toMatchObject({short: "會議筆記", long: "Decisions from Monday.", versionId: viaCli.version.id, stale: false});
    expect(await httpDescription(viaCli.artifact.id)).toEqual(viaCli.description);
  }, 60_000);

  test("DSC-002-F: an invalid description refuses the publication before any version; confirm without one is description-missing; a deployment without the store refuses and does not advertise it", async () => {
    const tokenFile = await writeTokenFile();
    const before = versionCount();

    // HTTP: an over-limit short description refuses the commit and leaves the upload uncommitted.
    const staged = await stageHtml(running(), installation.apiToken, "<p>refused</p>", defaultProject);
    const target = {kind: "new_artifact", name: "refused.html", accessSetting: "account_required"};
    const refused = await commitOverHttp(installation.apiToken, staged.commitUrl, randomUUID(), {
      target, description: {short: "x".repeat(31)},
    });
    expect(refused.status).toBe(422);
    expect(failure.parse(await refused.json()).error).toMatchObject({code: "INVALID_DESCRIPTION", message: expect.stringContaining("30")});
    expect(versionCount()).toBe(before);
    const recommitted = await commitOverHttp(installation.apiToken, staged.commitUrl, randomUUID(), {target});
    expect(recommitted.status).toBe(201);
    const artifact = published.parse(await recommitted.json());
    expect(artifact.description).toBeUndefined();
    expect(versionCount()).toBe(before + 1);

    // MCP: a line break in the short description refuses a new version; the current version stays.
    const next = await stageHtml(running(), installation.apiToken, "<p>next</p>", defaultProject);
    const mcpRefused = await callTool(running(), installation.apiToken, "artifact_commit_upload", {
      uploadId: next.uploadId, idempotencyKey: randomUUID(), projectId: defaultProject,
      target: {kind: "new_version", artifactId: artifact.artifact.id, expectedCurrentVersionId: artifact.version.id},
      description: {short: "two\nlines"},
    });
    expect(mcpRefused.isError).toBe(true);
    expect(toolFailure.parse(mcpRefused.structuredContent).error.code).toBe("INVALID_DESCRIPTION");
    expect(versionCount()).toBe(before + 1);

    // CLI: an over-limit long description refuses the publication.
    const directory = path.join(installation.dataDirectory, "cli-refused");
    await mkdir(directory);
    await writeFile(path.join(directory, "long.html"), "<p>long</p>");
    const stderr = await runCliFailure(running(), tokenFile, [
      "publish", path.join(directory, "long.html"), "--project", defaultProject,
      "--long", "y".repeat(201), "--profile-data", path.join(installation.dataDirectory, "cli"),
    ]);
    expect(stderr).toContain("INVALID_DESCRIPTION");
    expect(versionCount()).toBe(before + 1);

    // Confirming an artifact with no description answers description-missing on HTTP, MCP and the CLI.
    const confirmRoute = `/api/v1/artifacts/${artifact.artifact.id}/description/confirm`;
    const missing = await request(confirmRoute, "POST", {expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID()});
    expect(missing.status).toBe(409);
    expect(failure.parse(await missing.json()).error.code).toBe("DESCRIPTION_MISSING");
    const mcpMissing = await callTool(running(), installation.apiToken, "artifact_confirm_description", {
      artifactId: artifact.artifact.id, expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(),
    });
    expect(toolFailure.parse(mcpMissing.structuredContent).error.code).toBe("DESCRIPTION_MISSING");
    expect(await runCliFailure(running(), tokenFile, ["describe", artifact.artifact.id, "--confirm"]))
      .toContain("DESCRIPTION_MISSING");

    // A publisher that cannot manage artifacts still publishes; the refused description is reported beside the version.
    const cookies = await signInAdministrator(running(), installation);
    const publisher = await issueApiKey(running(), cookies, ["artifact:create", "artifact:read"], "Publisher only");
    const publisherUpload = await stageHtml(running(), publisher, "<p>publisher</p>", defaultProject);
    const partial = await commitOverHttp(publisher, publisherUpload.commitUrl, randomUUID(), {
      target: {kind: "new_artifact", name: "publisher.html", accessSetting: "account_required"},
      description: {short: "Publisher upload"},
    });
    expect(partial.status).toBe(201);
    const partialBody = published.parse(await partial.json());
    expect(partialBody.descriptionError).toMatchObject({code: "AUTHORIZATION_DENIED"});
    expect(partialBody.description).toBeUndefined();
    expect(versionCount()).toBe(before + 2);
    expect(await httpDescription(partialBody.artifact.id)).toBeNull();

    // A deployment without the description store refuses before committing and advertises nothing.
    await running().stop();
    server = await startTestServer(installation, {fileManagement: "absent"});
    const absent = await stageHtml(running(), installation.apiToken, "<p>absent</p>", defaultProject);
    const unavailable = await commitOverHttp(installation.apiToken, absent.commitUrl, randomUUID(), {
      target: {kind: "new_artifact", name: "absent.html", accessSetting: "account_required"}, description: {short: "Nowhere"},
    });
    expect(unavailable.status).toBe(501);
    expect(failure.parse(await unavailable.json()).error.code).toBe("DESCRIPTION_UNAVAILABLE");
    const mcpUnavailable = await callTool(running(), installation.apiToken, "artifact_commit_upload", {
      uploadId: absent.uploadId, idempotencyKey: randomUUID(), projectId: defaultProject,
      target: {kind: "new_artifact", name: "absent.html", accessSetting: "account_required"}, description: {long: "Nowhere"},
    });
    expect(toolFailure.parse(mcpUnavailable.structuredContent).error.code).toBe("DESCRIPTION_UNAVAILABLE");
    expect(versionCount()).toBe(before + 2);
    const capabilities = await callTool(running(), installation.apiToken, "artifact_capabilities", {});
    expect(capabilities.structuredContent).toMatchObject({descriptions: {available: false}});
    const tools = await listToolNames(running(), installation.apiToken);
    expect(tools).toContain("artifact_commit_upload");
    expect(tools).not.toContain("artifact_set_description");
    expect(tools).not.toContain("artifact_confirm_description");
    const got = await callTool(running(), installation.apiToken, "artifact_get", {artifactId: artifact.artifact.id});
    expect(Object.hasOwn(z.object({artifact: z.object({}).loose()}).loose().parse(got.structuredContent).artifact, "description"))
      .toBe(false);
  }, 60_000);

  function running(): RunningTestServer {
    if (server === null) throw new Error("Start the fixture server first.");
    return server;
  }

  function versionCount(): number {
    const database = new DatabaseSync(path.join(installation.dataDirectory, "artifact-server.db"), {readOnly: true});
    try {
      return z.object({count: z.number()}).parse(database.prepare("SELECT COUNT(*) AS count FROM versions").get()).count;
    } finally {
      database.close();
    }
  }

  async function writeTokenFile(): Promise<string> {
    const tokenFile = path.join(installation.dataDirectory, "fixture.key");
    await writeFile(tokenFile, installation.apiToken, {mode: 0o600});
    return tokenFile;
  }

  async function request(route: string, method = "GET", body?: Json) {
    const init: RequestInit = {headers: apiHeaders(installation, randomUUID()), method};
    if (body !== undefined) init.body = JSON.stringify(body);
    return fetch(`${running().baseUrl}${route}`, init);
  }

  async function httpDescription(artifactId: string) {
    const response = await request(`/api/v1/artifacts/${artifactId}?projectId=${defaultProject}`);
    expect(response.status).toBe(200);
    return described.parse(await response.json()).artifact.description;
  }

  async function nextVersion(artifactId: string, expectedCurrentVersionId: string, content: string): Promise<string> {
    const result = await publishVersion(running(), installation, {
      artifactId, expectedCurrentVersionId, content, idempotencyKey: randomUUID(), projectId: defaultProject,
    });
    expect(result.response.status).toBe(201);
    return result.body.version.id;
  }
});
