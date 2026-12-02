import {randomUUID} from "node:crypto";
import {writeFile} from "node:fs/promises";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";

import {Effect, Exit} from "effect";
import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {z} from "zod";

import {parseLongDescription, parseShortDescription} from "../../src/application/artifact-descriptions.js";
import {issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {callTool, runCli, runCliFailure} from "../support/description-surfaces.js";
import {publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, fetchVersion, removeTestInstallation, startTestServer,
  type RunningTestServer, type TestInstallation,
} from "../support/runtime-harness.js";

const defaultProject = "prj_default";
const content = "<!doctype html><title>Description fixture</title><p>Immutable bytes.</p>";
const descriptionSchema = z.object({
  short: z.string().nullable(),
  long: z.string().nullable(),
  versionId: z.string(),
  authorPrincipalId: z.string(),
  updatedAt: z.string(),
  stale: z.boolean(),
}).strict();
const describedSchema = z.object({id: z.string(), description: descriptionSchema.nullable()}).loose();
const writeResult = z.object({artifactId: z.string(), description: descriptionSchema.nullable()}).strict();
const detailResult = z.object({artifact: describedSchema}).loose();
const nestedPage = z.object({artifacts: z.array(z.object({artifact: describedSchema}).loose())}).loose();
const filePage = z.object({items: z.array(describedSchema)}).loose();
const errorResult = z.object({error: z.object({code: z.string(), message: z.string()}).loose()});
type Json = z.infer<ReturnType<typeof z.json>>;

describe("file descriptions", () => {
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

  test("DSC-001-B: set, change and clear both descriptions; every read returns author, anchor and stale false; search finds the short text; versions and content are unchanged", async () => {
    const artifact = await publish("quarterly.html");
    const neighbour = await publish("notes.html");
    const route = routeFor(artifact);
    const versions = await (await request(`${route}/versions?projectId=${defaultProject}`)).json();
    const unchanged = dbSnapshot(["versions", "manifest_entries", "comment_threads", "artifact_tags", "actions"]);
    expect(await detailDescription(artifact)).toBeNull();

    const key = randomUUID();
    const body = {
      expectedCurrentVersionId: artifact.version.id, idempotencyKey: key,
      short: "  Ｑ3 營收 cafe\u0301 ", long: "Why it exists.\nWhat to look at first.",
    };
    const written = await writeOk(route, "PUT", body);
    const expected = {
      short: "Ｑ3 營收 caf\u00e9", long: "Why it exists.\nWhat to look at first.",
      versionId: artifact.version.id, authorPrincipalId: "local-api-token", updatedAt: expect.any(String), stale: false,
    };
    expect(written).toEqual({artifactId: artifact.artifact.id, description: expected});
    expect(await writeOk(route, "PUT", body)).toEqual(written);

    expect(await detailDescription(artifact)).toEqual(written.description);
    expect(await listDescriptions(`/api/v1/artifacts?projectId=${defaultProject}`)).toEqual({
      [artifact.artifact.id]: written.description, [neighbour.artifact.id]: null,
    });
    expect(await listDescriptions(`/api/v1/projects/${defaultProject}/folders/root`)).toEqual({
      [artifact.artifact.id]: written.description, [neighbour.artifact.id]: null,
    });
    expect(await fileDescriptions("/api/v1/files")).toEqual({
      [artifact.artifact.id]: written.description, [neighbour.artifact.id]: null,
    });

    for (const search of ["q3", "營收", "ｑ３ 營收", "CAFE\u0301"]) {
      const query = encodeURIComponent(search);
      // Each surface is checked on its own so a failure names it.
      // eslint-disable-next-line no-await-in-loop
      expect(Object.keys(await fileDescriptions(`/api/v1/files?search=${query}`))).toEqual([artifact.artifact.id]);
      // eslint-disable-next-line no-await-in-loop
      expect(Object.keys(await listDescriptions(`/api/v1/artifacts?projectId=${defaultProject}&search=${query}`)))
        .toEqual([artifact.artifact.id]);
      // eslint-disable-next-line no-await-in-loop
      expect(Object.keys(await listDescriptions(`/api/v1/projects/${defaultProject}/folders/root?search=${query}`)))
        .toEqual([artifact.artifact.id]);
    }
    expect(await fileDescriptions(`/api/v1/files?search=${encodeURIComponent("look at first")}`)).toEqual({});

    const changed = await writeOk(route, "PUT", {
      expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(), short: "Revenue summary",
    });
    expect(changed.description).toMatchObject({short: "Revenue summary", long: expected.long, stale: false});
    expect(Object.keys(await fileDescriptions("/api/v1/files?search=q3"))).toEqual([]);
    expect(Object.keys(await fileDescriptions("/api/v1/files?search=REVENUE"))).toEqual([artifact.artifact.id]);

    const withoutLong = await writeOk(route, "PUT", {
      expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(), long: null,
    });
    expect(withoutLong.description).toMatchObject({short: "Revenue summary", long: null});
    const blankShort = await writeOk(route, "PUT", {
      expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(), short: "   ",
    });
    expect(blankShort).toEqual({artifactId: artifact.artifact.id, description: null});
    expect(await detailDescription(artifact)).toBeNull();
    expect(dbSnapshot(["artifact_descriptions"])).toEqual({artifact_descriptions: []});

    // MCP writes the record HTTP reads, and every MCP artifact read returns the same field.
    const artifactId = artifact.artifact.id;
    const viaMcp = await callTool(running(), installation.apiToken, "artifact_set_description", {
      artifactId, expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(),
      short: "MCP short", long: "MCP long\nsecond line",
    });
    expect(viaMcp.isError).not.toBe(true);
    const mcpDescription = writeResult.parse(viaMcp.structuredContent).description;
    expect(mcpDescription).toMatchObject({short: "MCP short", long: "MCP long\nsecond line", versionId: artifact.version.id, stale: false});
    expect(await detailDescription(artifact)).toEqual(mcpDescription);
    const shown = {[artifactId]: mcpDescription, [neighbour.artifact.id]: null};
    const mcpGet = detailResult.parse((await callTool(running(), installation.apiToken, "artifact_get", {artifactId})).structuredContent);
    expect(mcpGet.artifact.description).toEqual(mcpDescription);
    const mcpList = z.object({artifacts: z.array(describedSchema)}).loose()
      .parse((await callTool(running(), installation.apiToken, "artifact_list", {})).structuredContent);
    expect(Object.fromEntries(mcpList.artifacts.map(({id, description}) => [id, description]))).toEqual(shown);
    const mcpFolder = nestedPage.parse((await callTool(running(), installation.apiToken, "folder_list", {})).structuredContent);
    expect(Object.fromEntries(mcpFolder.artifacts.map(({artifact: item}) => [item.id, item.description]))).toEqual(shown);
    const mcpFiles = filePage.parse((await callTool(running(), installation.apiToken, "file_search", {includeFacets: false})).structuredContent);
    expect(Object.fromEntries(mcpFiles.items.map((item) => [item.id, item.description]))).toEqual(shown);
    expect(await fileDescriptions("/api/v1/files")).toEqual(shown);

    // The CLI changes one text, clears the other, and clears the record.
    const tokenFile = path.join(installation.dataDirectory, "fixture.key");
    await writeFile(tokenFile, installation.apiToken, {mode: 0o600});
    const clearedLong = writeResult.parse(await runCli(running(), tokenFile, ["describe", artifactId, "--clear-long"]));
    expect(clearedLong.description).toMatchObject({short: "MCP short", long: null, stale: false});
    const viaCli = writeResult.parse(await runCli(running(), tokenFile, [
      "describe", artifactId, "--short", "CLI short", "--long", "CLI long", "--expected-current-version", artifact.version.id,
    ]));
    expect(viaCli.description).toMatchObject({short: "CLI short", long: "CLI long", versionId: artifact.version.id, stale: false});
    expect(await detailDescription(artifact)).toEqual(viaCli.description);
    const clearedAll = writeResult.parse(await runCli(running(), tokenFile, ["describe", artifactId, "--clear-short", "--clear-long"]));
    expect(clearedAll).toEqual({artifactId, description: null});
    expect(dbSnapshot(["artifact_descriptions"])).toEqual({artifact_descriptions: []});

    expect(await (await request(`${route}/versions?projectId=${defaultProject}`)).json()).toEqual(versions);
    expect(dbSnapshot(["versions", "manifest_entries", "comment_threads", "artifact_tags", "actions"])).toEqual(unchanged);
    expect(await (await fetchVersion(running(), artifact.links.version)).text()).toBe(content);
  });

  test("DSC-001-F: invalid text, a stale guard, a reader and a reused key are refused without a change; public and raw content never expose a description", async () => {
    const artifact = await publish("refusals.html");
    const route = routeFor(artifact);
    const short = "Board deck notes";
    const long = "Private reviewer context.\nDo not leak.";
    await writeOk(route, "PUT", {expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(), short, long});
    const before = dbSnapshot(["artifact_descriptions", "artifact_description_actions", "versions"]);
    const guard = {expectedCurrentVersionId: artifact.version.id};

    const invalid: readonly [Json, string][] = [
      [{short: "a".repeat(31)}, "30"],
      [{short: "👍🏽".repeat(31)}, "30"],
      [{long: "b".repeat(201)}, "200"],
      [{short: "two\nlines"}, "one line"],
      [{short: "line\u2028separator"}, "one line"],
      [{long: "bell\u0007character"}, "control"],
      [{long: "carriage\r\nreturn"}, "control"],
      [{}, "short or long"],
    ];
    for (const [text, limit] of invalid) {
      // eslint-disable-next-line no-await-in-loop
      const response = await request(`${route}/description`, "PUT", {...guard, idempotencyKey: randomUUID(), ...asObject(text)});
      expect(response.status).toBe(422);
      // eslint-disable-next-line no-await-in-loop
      const {error} = errorResult.parse(await response.json());
      expect(error.code).toBe("INVALID_DESCRIPTION");
      expect(error.message).toContain(limit);
    }

    const newVersion = await publishVersion(running(), installation, {
      artifactId: artifact.artifact.id, expectedCurrentVersionId: artifact.version.id,
      content: "Second version", idempotencyKey: randomUUID(), projectId: defaultProject,
    });
    expect(newVersion.response.status).toBe(201);
    const afterPublish = dbSnapshot(["artifact_descriptions", "artifact_description_actions"]);
    const stale = await request(`${route}/description`, "PUT", {...guard, idempotencyKey: randomUUID(), short: "Stale"});
    expect(stale.status).toBe(409);
    await expect(stale.json()).resolves.toMatchObject({
      error: {code: "PUBLISH_CONFLICT", currentVersionId: newVersion.body.version.id},
    });
    const staleConfirm = await request(`${route}/description/confirm`, "POST", {...guard, idempotencyKey: randomUUID()});
    expect(staleConfirm.status).toBe(409);
    expect(await detailDescription(artifact)).toMatchObject({short, long, versionId: artifact.version.id, stale: true});

    const cookies = await signInAdministrator(running(), installation);
    const reader = await issueApiKey(running(), cookies, ["artifact:read"], "Description reader");
    const current = {expectedCurrentVersionId: newVersion.body.version.id};
    const refused = await request(`${route}/description`, "PUT", {...current, idempotencyKey: randomUUID(), short: "Reader"}, reader);
    expect(refused.status).toBe(403);
    await expect(refused.json()).resolves.toMatchObject({error: {code: "AUTHORIZATION_DENIED"}});
    const refusedConfirm = await request(`${route}/description/confirm`, "POST", {...current, idempotencyKey: randomUUID()}, reader);
    expect(refusedConfirm.status).toBe(403);
    const readerView = detailResult.parse(await (await request(`${route}?projectId=${defaultProject}`, "GET", undefined, reader)).json());
    expect(readerView.artifact.description).toMatchObject({short, long, stale: true});

    const key = randomUUID();
    await writeOk(route, "PUT", {...current, idempotencyKey: key, short: "First"});
    const afterKey = dbSnapshot(["artifact_descriptions", "artifact_description_actions"]);
    const reused = await request(`${route}/description`, "PUT", {...current, idempotencyKey: key, short: "Second"});
    expect(reused.status).toBe(409);
    await expect(reused.json()).resolves.toMatchObject({error: {code: "IDEMPOTENCY_CONFLICT"}});
    const reusedAsConfirm = await request(`${route}/description/confirm`, "POST", {...current, idempotencyKey: key});
    expect(reusedAsConfirm.status).toBe(409);

    // MCP and the CLI refuse the same input and the same principal without a change.
    const mcpRefusals = [
      [installation.apiToken, {short: "a".repeat(31)}, "INVALID_DESCRIPTION"],
      [installation.apiToken, {long: "bell\u0007character"}, "INVALID_DESCRIPTION"],
      [reader, {short: "Reader"}, "AUTHORIZATION_DENIED"],
    ] as const;
    for (const [token, text, code] of mcpRefusals) {
      // eslint-disable-next-line no-await-in-loop
      const refusal = await callTool(running(), token, "artifact_set_description", {
        artifactId: artifact.artifact.id, ...current, idempotencyKey: randomUUID(), ...text,
      });
      expect(refusal.isError).toBe(true);
      expect(errorResult.parse(refusal.structuredContent).error.code).toBe(code);
    }
    const staleMcp = await callTool(running(), installation.apiToken, "artifact_set_description", {
      artifactId: artifact.artifact.id, ...guard, idempotencyKey: randomUUID(), short: "Stale",
    });
    expect(errorResult.parse(staleMcp.structuredContent).error.code).toBe("PUBLISH_CONFLICT");
    const tokenFile = path.join(installation.dataDirectory, "fixture.key");
    await writeFile(tokenFile, installation.apiToken, {mode: 0o600});
    expect(await runCliFailure(running(), tokenFile, ["describe", artifact.artifact.id, "--short", "two\nlines"]))
      .toContain("INVALID_DESCRIPTION");
    expect(await runCliFailure(running(), tokenFile, [
      "describe", artifact.artifact.id, "--short", "Stale", "--expected-current-version", artifact.version.id,
    ])).toContain("PUBLISH_CONFLICT");
    expect(dbSnapshot(["artifact_descriptions", "artifact_description_actions"])).toEqual(afterKey);
    expect(afterPublish).toEqual({
      artifact_descriptions: before["artifact_descriptions"],
      artifact_description_actions: before["artifact_description_actions"],
    });

    const anonymous = await fetch(`${running().baseUrl}${route}?projectId=${defaultProject}`);
    expect(anonymous.status).toBe(401);
    expect(await anonymous.text()).not.toContain("First");
    const exposures = [
      await fetch(artifact.links.artifact, {redirect: "manual"}),
      await fetch(artifact.links.review, {redirect: "manual"}),
      await fetchVersion(running(), artifact.links.version),
      await fetchVersion(running(), newVersion.body.links.version),
    ];
    for (const response of exposures) {
      // eslint-disable-next-line no-await-in-loop
      const exposed = `${JSON.stringify([...response.headers])}\n${await response.text()}`;
      for (const text of ["First", "Private reviewer context", "Do not leak", short]) expect(exposed).not.toContain(text);
    }
    expect(await (await fetchVersion(running(), newVersion.body.links.version)).text()).toBe("Second version");
  });

  test("a cross-project move keeps the description, a confirm re-anchors it, and purging removes it", async () => {
    const artifact = await publish("moving.html");
    const route = routeFor(artifact);
    await writeOk(route, "PUT", {expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(), short: "Moves along"});
    const projectResponse = await request("/api/v1/projects", "POST", {name: "Destination"});
    const projectId = z.object({project: z.object({id: z.string()})}).parse(await projectResponse.json()).project.id;
    const moved = await request(`${route}/move?projectId=${defaultProject}`, "POST", {
      toFolderId: null, toProjectId: projectId, expectedCurrentVersionId: artifact.version.id,
    });
    expect(moved.status).toBe(200);
    const detail = detailResult.parse(await (await request(`${route}?projectId=${projectId}`)).json());
    expect(detail.artifact.description).toMatchObject({short: "Moves along", stale: false});

    const next = await publishVersion(running(), installation, {
      artifactId: artifact.artifact.id, expectedCurrentVersionId: artifact.version.id,
      content: "Moved version", idempotencyKey: randomUUID(), projectId,
    });
    expect(next.response.status).toBe(201);
    const confirmed = await writeOk(route, "POST", {
      projectId, expectedCurrentVersionId: next.body.version.id, idempotencyKey: randomUUID(),
    });
    expect(confirmed.description).toMatchObject({short: "Moves along", versionId: next.body.version.id, stale: false});

    const trashed = await request(`${route}?projectId=${projectId}`, "DELETE", {expectedCurrentVersionId: next.body.version.id});
    expect(trashed.status).toBe(200);
    const cookies = await signInAdministrator(running(), installation);
    const purger = await issueApiKey(running(), cookies, ["artifact:purge", "artifact:read"], "Description purge");
    const purged = await request(`${route}/purge?projectId=${projectId}`, "POST", {confirm: "moving.html"}, purger);
    expect(purged.status).toBe(200);
    expect(dbSnapshot(["artifact_descriptions"])).toEqual({artifact_descriptions: []});
  });

  test("a deployment without the description store answers description-unavailable and omits the field", async () => {
    await running().stop();
    server = await startTestServer(installation, {fileManagement: "absent"});
    const artifact = await publish("absent.html");
    const response = await request(`${routeFor(artifact)}/description`, "PUT", {
      expectedCurrentVersionId: artifact.version.id, idempotencyKey: randomUUID(), short: "Nowhere",
    });
    expect(response.status).toBe(501);
    await expect(response.json()).resolves.toMatchObject({error: {code: "DESCRIPTION_UNAVAILABLE"}});
    const detail = z.object({artifact: z.object({}).loose()}).loose()
      .parse(await (await request(`${routeFor(artifact)}?projectId=${defaultProject}`)).json());
    expect(Object.hasOwn(detail.artifact, "description")).toBe(false);
  });

  test("description validation counts graphemes after NFC and trimming and never truncates", () => {
    expect(shortExit("👍🏽".repeat(30))).toEqual(Exit.succeed({text: "👍🏽".repeat(30), searchKey: "👍🏽".repeat(30)}));
    expect(shortExit("e\u0301".repeat(30))).toEqual(Exit.succeed({text: "\u00e9".repeat(30), searchKey: "\u00e9".repeat(30)}));
    expect(shortExit(" \t ")).toEqual(Exit.succeed(null));
    expect(shortExit(null)).toEqual(Exit.succeed(null));
    expect(Exit.isFailure(shortExit("x".repeat(31)))).toBe(true);
    expect(Exit.isFailure(shortExit("tab\tinside"))).toBe(true);
    expect(longExit("first\nsecond\n\nthird")).toEqual(Exit.succeed("first\nsecond\n\nthird"));
    expect(longExit(`\n${"z".repeat(200)}\n`)).toEqual(Exit.succeed("z".repeat(200)));
    expect(Exit.isFailure(longExit("z".repeat(201)))).toBe(true);
    expect(Exit.isFailure(longExit("null\u0000byte"))).toBe(true);
    expect(Exit.isFailure(longExit("next\u0085line"))).toBe(true);
  });

  function running(): RunningTestServer {
    if (server === null) throw new Error("Start the fixture server first.");
    return server;
  }

  function dbSnapshot(tables: readonly string[]) {
    const database = new DatabaseSync(path.join(installation.dataDirectory, "artifact-server.db"), {readOnly: true});
    try {
      return Object.fromEntries(tables.map((table) => [table, database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()]));
    } finally {
      database.close();
    }
  }

  async function request(route: string, method = "GET", body?: Json, token = installation.apiToken) {
    const headers = apiHeaders(installation, randomUUID());
    headers.set("Authorization", `Bearer ${token}`);
    const init: RequestInit = {headers, method};
    if (body !== undefined) init.body = JSON.stringify(body);
    return fetch(`${running().baseUrl}${route}`, init);
  }

  async function publish(name: string): Promise<PublishResponse> {
    const result = await publishNew(running(), installation, {
      accessSetting: "public_link", content, name, idempotencyKey: randomUUID(), projectId: defaultProject,
    });
    expect(result.response.status).toBe(201);
    return result.body;
  }

  /** PUT sets descriptions; POST confirms the existing one. */
  async function writeOk(route: string, method: "PUT" | "POST", body: Json) {
    const response = await request(method === "PUT" ? `${route}/description` : `${route}/description/confirm`, method, body);
    expect(response.status).toBe(200);
    return writeResult.parse(await response.json());
  }

  async function detailDescription(artifact: PublishResponse) {
    const response = await request(`${routeFor(artifact)}?projectId=${artifact.artifact.projectId}`);
    expect(response.status).toBe(200);
    return detailResult.parse(await response.json()).artifact.description;
  }

  async function listDescriptions(route: string) {
    const response = await request(route);
    expect(response.status).toBe(200);
    return Object.fromEntries(nestedPage.parse(await response.json()).artifacts
      .map(({artifact}) => [artifact.id, artifact.description]));
  }

  async function fileDescriptions(route: string) {
    const response = await request(route);
    expect(response.status).toBe(200);
    return Object.fromEntries(filePage.parse(await response.json()).items.map((item) => [item.id, item.description]));
  }
});

function shortExit(input: string | null) {
  return Effect.runSync(Effect.exit(parseShortDescription(input)));
}

function longExit(input: string | null) {
  return Effect.runSync(Effect.exit(parseLongDescription(input)));
}

function routeFor(artifact: PublishResponse): string {
  return `/api/v1/artifacts/${artifact.artifact.id}`;
}

function asObject(value: Json): Record<string, Json> {
  return z.record(z.string(), z.json()).parse(value);
}
