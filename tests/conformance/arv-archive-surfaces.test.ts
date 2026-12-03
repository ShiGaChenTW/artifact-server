import {execFile} from "node:child_process";
import {randomUUID} from "node:crypto";
import {writeFile} from "node:fs/promises";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";
import {promisify} from "node:util";

import {
  CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {z} from "zod";

import {ApiClient} from "../support/agent-dispatch.js";
import {publishNew, type PublishResponse} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, removeTestInstallation, startTestServer,
  type RunningTestServer, type TestInstallation,
} from "../support/runtime-harness.js";

const defaultProject = "prj_default";
const foldersPath = `/api/v1/projects/${defaultProject}/folders`;
const content = "<!doctype html><title>Archive surface fixture</title>";
const tokenPrincipal = "local-api-token";
const run = promisify(execFile);
const markSchema = z.object({
  archivedAt: z.string(),
  archivedByPrincipalId: z.string(),
  archiveGroupId: z.string(),
  archivedFolderId: z.string().optional(),
}).strict();
const folderSchema = z.object({id: z.string(), revision: z.number(), archive: markSchema.optional()}).loose();
const folderResult = z.object({folder: folderSchema});
const artifactArchiveResult = z.object({
  artifact: z.object({id: z.string(), currentVersionId: z.string(), archive: markSchema.optional()}).loose(),
  changed: z.boolean(),
});
const folderArchiveResult = z.object({folder: folderSchema, changed: z.boolean(), artifactCount: z.number()});
const artifactRead = z.object({artifact: z.object({id: z.string(), archive: markSchema.optional()}).loose()}).loose();
const actionsResult = z.object({actions: z.array(z.object({action: z.string(), principalId: z.string()}).loose())});
const toolEnvelope = z.object({result: z.object({isError: z.boolean().optional(), structuredContent: z.json()})});
const errorBody = z.object({error: z.object({code: z.string()}).loose()});
const batchResult = z.object({
  operation: z.string(),
  results: z.array(z.object({
    index: z.number(),
    status: z.string(),
    result: z.json().optional(),
    error: z.object({code: z.string()}).loose().optional(),
  }).loose()),
});
const projectResult = z.object({project: z.object({id: z.string()})});
type Json = z.infer<ReturnType<typeof z.json>>;
type Folder = z.infer<typeof folderSchema>;

describe("archive through HTTP, MCP, the CLI and batch", () => {
  let installation: TestInstallation;
  let server: RunningTestServer | null;
  let tokenFile: string;

  beforeEach(async () => {
    installation = await createTestInstallation();
    server = await startTestServer(installation);
    tokenFile = path.join(installation.dataDirectory, "fixture.key");
    await writeFile(tokenFile, installation.apiToken, {mode: 0o600});
  });

  afterEach(async () => {
    if (server !== null) await server.stop();
    await removeTestInstallation(installation);
  });

  test("ARV-006-B: every surface archives, unarchives and lists archived items with identical records, actions and replayed batches", async () => {
    const byHttp = await publish("Http report");
    const byMcp = await publish("Mcp report");
    const byCli = await publish("Cli report");
    const httpFolder = await createFolder("Http folder");
    const mcpFolder = await createFolder("Mcp folder");
    const cliFolder = await createFolder("Cli folder");

    // Archive one artifact and one folder through each surface.
    const archivedArtifacts = [
      artifactArchiveResult.parse(await okJson(await request(`${routeFor(byHttp)}/archive`, "POST", guard(byHttp)))),
      artifactArchiveResult.parse(await toolOk("artifact_archive", {...guard(byMcp), artifactId: byMcp.artifact.id, idempotencyKey: randomUUID()})),
      artifactArchiveResult.parse(await cli("archive", byCli.artifact.id, "--project", defaultProject)),
    ];
    const archivedFolders = [
      folderArchiveResult.parse(await okJson(await request(`${foldersPath}/${httpFolder.id}/archive`, "POST", {expectedRevision: httpFolder.revision}))),
      folderArchiveResult.parse(await toolOk("folder_archive", {
        folderId: mcpFolder.id, expectedRevision: mcpFolder.revision, idempotencyKey: randomUUID(), projectId: defaultProject,
      })),
      folderArchiveResult.parse(await cli("archive", "-r", cliFolder.id, "--project", defaultProject, "--expected-revision", String(cliFolder.revision))),
    ];
    for (const [index, result] of archivedArtifacts.entries()) {
      const published = [byHttp, byMcp, byCli][index];
      expect(result).toMatchObject({changed: true, artifact: {id: published?.artifact.id, currentVersionId: published?.version.id}});
      expect(markSchema.parse(result.artifact.archive)).toMatchObject({archivedByPrincipalId: tokenPrincipal, archiveGroupId: expect.stringMatching(/^agp_/u)});
      // Every surface reads back the record it returned.
      // eslint-disable-next-line no-await-in-loop
      expect((await artifactJson(published)).artifact.archive).toEqual(result.artifact.archive);
      // eslint-disable-next-line no-await-in-loop
      expect(artifactRead.parse(await toolOk("artifact_get", {artifactId: result.artifact.id})).artifact.archive).toEqual(result.artifact.archive);
    }
    for (const result of archivedFolders) {
      expect(result).toMatchObject({changed: true, artifactCount: 0, folder: {archive: {archivedByPrincipalId: tokenPrincipal}}});
    }

    // The archived option lists the same items on every surface.
    const archivedIds = [byHttp, byMcp, byCli].map(({artifact}) => artifact.id).toSorted();
    const archivedFolderIds = [httpFolder, mcpFolder, cliFolder].map(({id}) => id).toSorted();
    const lists = {
      httpArtifacts: ids(await okJson(await request("/api/v1/artifacts?archived=only")), "artifacts"),
      httpFiles: ids(await okJson(await request("/api/v1/files?archived=only")), "items"),
      httpFolder: ids(await okJson(await request(`${foldersPath}/root?archived=only`)), "artifacts"),
      mcpArtifacts: ids(await toolOk("artifact_list", {archived: "only"}), "artifacts"),
      mcpFiles: ids(await toolOk("file_search", {archived: "only", includeFacets: false}), "items"),
      mcpFolder: ids(await toolOk("folder_list", {archived: "only"}), "artifacts"),
      cliFiles: ids(await cli("files", "--archived", "only"), "items"),
      cliFolder: ids(await cli("ls", "--archived", "only", "--project", defaultProject), "artifacts"),
    };
    for (const listed of Object.values(lists)) expect(listed).toEqual(archivedIds);
    const folderLists = {
      http: folderIds(await okJson(await request(`${foldersPath}/root?archived=only`))),
      mcp: folderIds(await toolOk("folder_list", {archived: "only"})),
      cli: folderIds(await cli("ls", "--archived", "only", "--project", defaultProject)),
    };
    for (const listed of Object.values(folderLists)) expect(listed).toEqual(archivedFolderIds);
    expect(z.object({facets: z.object({total: z.number()}).loose()}).parse(await okJson(await request("/api/v1/files/facets?archived=only"))).facets.total).toBe(3);
    expect(ids(await okJson(await request("/api/v1/artifacts")), "artifacts")).toEqual([]);
    expect(ids(await toolOk("artifact_list", {}), "artifacts")).toEqual([]);
    expect(ids(await cli("files"), "items")).toEqual([]);
    expect(ids(await okJson(await request("/api/v1/artifacts?archived=include")), "artifacts")).toEqual(archivedIds);

    // Unarchive through each surface.
    const restored = [
      artifactArchiveResult.parse(await okJson(await request(`${routeFor(byHttp)}/unarchive`, "POST", guard(byHttp)))),
      artifactArchiveResult.parse(await toolOk("artifact_unarchive", {...guard(byMcp), artifactId: byMcp.artifact.id, idempotencyKey: randomUUID()})),
      artifactArchiveResult.parse(await cli("unarchive", byCli.artifact.id, "--project", defaultProject)),
      folderArchiveResult.parse(await okJson(await request(`${foldersPath}/${httpFolder.id}/unarchive`, "POST", {expectedRevision: httpFolder.revision}))),
      folderArchiveResult.parse(await toolOk("folder_unarchive", {
        folderId: mcpFolder.id, expectedRevision: mcpFolder.revision, idempotencyKey: randomUUID(), projectId: defaultProject,
      })),
      folderArchiveResult.parse(await cli("unarchive", "-r", cliFolder.id, "--project", defaultProject, "--expected-revision", String(cliFolder.revision))),
    ];
    for (const result of restored) {
      expect(result.changed).toBe(true);
      expect("artifact" in result ? result.artifact.archive : result.folder.archive).toBeUndefined();
    }
    for (const published of [byHttp, byMcp, byCli]) {
      // eslint-disable-next-line no-await-in-loop
      expect(await archiveActions(published)).toEqual([
        {action: "archive", principalId: tokenPrincipal}, {action: "unarchive", principalId: tokenPrincipal},
      ]);
    }
    for (const folder of [httpFolder, mcpFolder, cliFolder]) {
      expect(folderActions(folder.id)).toEqual([
        {action: "archive", principal_id: tokenPrincipal}, {action: "unarchive", principal_id: tokenPrincipal},
      ]);
    }

    // A batch of each, replayed with its key on HTTP and MCP, answers the same per-item results.
    const batchArtifact = await publish("Batch report");
    const batchFolder = await createFolder("Batch folder");
    const items = [
      {kind: "artifact", projectId: defaultProject, artifactId: batchArtifact.artifact.id, expectedCurrentVersionId: batchArtifact.version.id},
      {kind: "folder", projectId: defaultProject, folderId: batchFolder.id, expectedRevision: batchFolder.revision},
    ];
    const archiveKey = randomUUID();
    const archiveBatch = batchResult.parse(await okJson(await request("/api/v1/batch", "POST", {
      operation: "archive", items, idempotencyKey: archiveKey,
    })));
    expect(archiveBatch.results.map(({status}) => status)).toEqual(["ok", "ok"]);
    // MCP artifact_list carries the archive field only on archived items, as every other read does.
    const listed = z.object({artifacts: z.array(z.object({id: z.string()}).loose())}).parse(
      await toolOk("artifact_list", {archived: "include"}),
    ).artifacts;
    expect(listed.map((entry) => ({id: entry.id, hasArchive: "archive" in entry})).toSorted((a, b) => a.id.localeCompare(b.id)))
      .toEqual([byHttp, byMcp, byCli, batchArtifact].map(({artifact}) => ({
        id: artifact.id, hasArchive: artifact.id === batchArtifact.artifact.id,
      })).toSorted((a, b) => a.id.localeCompare(b.id)));
    expect(listed.find((entry) => entry.id === batchArtifact.artifact.id)).toMatchObject({
      archive: {archivedByPrincipalId: tokenPrincipal},
    });
    expect(batchResult.parse(await okJson(await request("/api/v1/batch", "POST", {
      operation: "archive", items, idempotencyKey: archiveKey,
    })))).toEqual(archiveBatch);
    expect(batchResult.parse(await toolOk("batch_apply", {operation: "archive", items, idempotencyKey: archiveKey}))).toEqual(archiveBatch);
    expect(ids(await okJson(await request("/api/v1/artifacts?archived=only")), "artifacts")).toEqual([batchArtifact.artifact.id]);
    const itemsFile = path.join(installation.dataDirectory, "batch-items.json");
    await writeFile(itemsFile, JSON.stringify(items));
    const unarchiveKey = randomUUID();
    const unarchiveBatch = batchResult.parse(await cli("batch", "unarchive", "--items", itemsFile, "--idempotency-key", unarchiveKey));
    expect(unarchiveBatch.results.map(({status}) => status)).toEqual(["ok", "ok"]);
    expect(batchResult.parse(await toolOk("batch_apply", {operation: "unarchive", items, idempotencyKey: unarchiveKey}))).toEqual(unarchiveBatch);
    expect(await archiveActions(batchArtifact)).toEqual([
      {action: "archive", principalId: tokenPrincipal}, {action: "unarchive", principalId: tokenPrincipal},
    ]);
    expect(folderActions(batchFolder.id)).toEqual([
      {action: "archive", principal_id: tokenPrincipal}, {action: "unarchive", principal_id: tokenPrincipal},
    ]);
  }, 60_000);

  test("ARV-006-F: every refused archive write answers the same code on HTTP, MCP and the CLI, and an absent capability answers 501 and is not advertised", async () => {
    const tables = ["artifacts", "folders", "actions", "folder_actions", "staged_uploads", "idempotency_records"];

    // ARTIFACT_ARCHIVED: a write on an archived artifact, including create-upload for its next version.
    const locked = await publish("Locked report");
    await okJson(await request(`${routeFor(locked)}/archive`, "POST", guard(locked)));
    let before = snapshot(tables);
    await expectCode(await request(`${routeFor(locked)}/name?projectId=${defaultProject}`, "PATCH", {...guard(locked), name: "Renamed"}), 409, "ARTIFACT_ARCHIVED");
    await expectToolCode("artifact_rename", {...guard(locked), artifactId: locked.artifact.id, name: "Renamed", idempotencyKey: randomUUID()}, "ARTIFACT_ARCHIVED");
    await expectCliCode(["rename", locked.artifact.id, "Renamed", "--project", defaultProject, "--expected-current-version", locked.version.id], "ARTIFACT_ARCHIVED");
    const upload = {artifactId: locked.artifact.id, entryPath: "index.html", files: [declaredFile()], projectId: defaultProject};
    await expectCode(await request("/api/v1/uploads", "POST", upload), 409, "ARTIFACT_ARCHIVED");
    await expectToolCode("artifact_create_upload", upload, "ARTIFACT_ARCHIVED");
    expect(snapshot(tables)).toEqual(before);

    // FOLDER_ARCHIVED: unarchiving an artifact below an archived folder.
    const shelf = await createFolder("Shelf");
    const shelved = await publish("Shelved report");
    await place(shelved, shelf.id);
    await okJson(await request(`${foldersPath}/${shelf.id}/archive`, "POST", {expectedRevision: shelf.revision}));
    before = snapshot(tables);
    await expectCode(await request(`${routeFor(shelved)}/unarchive`, "POST", guard(shelved)), 409, "FOLDER_ARCHIVED");
    await expectToolCode("artifact_unarchive", {...guard(shelved), artifactId: shelved.artifact.id, idempotencyKey: randomUUID()}, "FOLDER_ARCHIVED");
    await expectCliCode(["unarchive", shelved.artifact.id, "--project", defaultProject], "FOLDER_ARCHIVED");
    expect(snapshot(tables)).toEqual(before);

    // ARCHIVE_TOO_LARGE: a folder subtree above 10,000 artifacts.
    const bulk = await createFolder("Bulk");
    withDatabase((database) => database.prepare(`
      WITH RECURSIVE bulk(position) AS (SELECT 1 UNION ALL SELECT position + 1 FROM bulk WHERE position < 10001)
      INSERT INTO artifacts (id, project_id, name, search_name, access_setting, created_at, folder_id)
      SELECT 'bulk_' || position, ?, 'Bulk', 'bulk', 'account_required', '2026-11-24T00:00:00.000Z', ?
      FROM bulk
    `).run(defaultProject, bulk.id));
    before = snapshot(["folders", "folder_actions", "actions"]);
    await expectCode(await request(`${foldersPath}/${bulk.id}/archive`, "POST", {expectedRevision: bulk.revision}), 409, "ARCHIVE_TOO_LARGE");
    await expectToolCode("folder_archive", {folderId: bulk.id, expectedRevision: bulk.revision, idempotencyKey: randomUUID(), projectId: defaultProject}, "ARCHIVE_TOO_LARGE");
    await expectCliCode(["archive", "-r", bulk.id, "--project", defaultProject, "--expected-revision", String(bulk.revision)], "ARCHIVE_TOO_LARGE");
    expect(snapshot(["folders", "folder_actions", "actions"])).toEqual(before);
    withDatabase((database) => database.prepare("DELETE FROM artifacts WHERE folder_id = ?").run(bulk.id));

    // DISPATCH_HELD: a thread held by a queued dispatch blocks archive.
    const client = new ApiClient(running(), installation.apiToken);
    const agent = await client.registerAgent({connectionKey: "surface-held", displayName: "surface", workingDirectory: "/work/surface"});
    const held = await publish("Held report");
    const thread = await client.openThread(held, "Fix the heading.", randomUUID());
    expect((await client.sendDispatch({agentId: agent.id, idempotencyKey: randomUUID(), projectId: defaultProject, threadIds: [thread.id]})).status).toBe(201);
    before = snapshot(tables);
    await expectCode(await request(`${routeFor(held)}/archive`, "POST", guard(held)), 409, "DISPATCH_HELD");
    await expectToolCode("artifact_archive", {...guard(held), artifactId: held.artifact.id, idempotencyKey: randomUUID()}, "DISPATCH_HELD");
    await expectCliCode(["archive", held.artifact.id, "--project", defaultProject], "DISPATCH_HELD");
    expect(snapshot(tables)).toEqual(before);

    // PROJECT_ARCHIVED: archive inside an archived project.
    const closed = projectResult.parse(await okJson(await request("/api/v1/projects", "POST", {name: "Closed project"}), 201)).project.id;
    const frozen = await publish("Frozen report", closed);
    expect((await request(`/api/v1/projects/${closed}/archive`, "POST")).status).toBe(200);
    before = snapshot(tables);
    await expectCode(await request(`${routeFor(frozen)}/archive?projectId=${closed}`, "POST", guard(frozen)), 409, "PROJECT_ARCHIVED");
    await expectToolCode("artifact_archive", {...guard(frozen), artifactId: frozen.artifact.id, projectId: closed, idempotencyKey: randomUUID()}, "PROJECT_ARCHIVED");
    await expectCliCode(["archive", frozen.artifact.id, "--project", closed, "--expected-current-version", frozen.version.id], "PROJECT_ARCHIVED");
    expect(snapshot(tables)).toEqual(before);

    // In a batch each refused item answers its own code; the others succeed.
    const free = await publish("Free report");
    const batch = batchResult.parse(await okJson(await request("/api/v1/batch", "POST", {
      operation: "archive",
      idempotencyKey: randomUUID(),
      items: [
        {kind: "artifact", projectId: defaultProject, artifactId: held.artifact.id, expectedCurrentVersionId: held.version.id},
        {kind: "artifact", projectId: defaultProject, artifactId: free.artifact.id, expectedCurrentVersionId: free.version.id},
        {kind: "artifact", projectId: closed, artifactId: frozen.artifact.id, expectedCurrentVersionId: frozen.version.id},
      ],
    })));
    expect(batch.results.map(({status, error}) => [status, error?.code ?? null])).toEqual([
      ["refused", "DISPATCH_HELD"], ["ok", null], ["refused", "PROJECT_ARCHIVED"],
    ]);

    // Without the archive capability: 501 on every route, the same code from every tool and the CLI, nothing advertised.
    await running().stop();
    server = await startTestServer(installation, {fileManagement: "absent"});
    const plain = await publish("Plain report");
    expect(await okJson(await request("/api/v1/session"))).toMatchObject({capabilities: {archive: false}});
    const capabilities = z.record(z.string(), z.json()).parse(await toolOk("artifact_capabilities", {}));
    expect(Object.keys(capabilities)).not.toContain("archive");
    for (const operation of ["archive", "unarchive"] as const) {
      // eslint-disable-next-line no-await-in-loop
      await expectCode(await request(`${routeFor(plain)}/${operation}`, "POST", guard(plain)), 501, "CAPABILITY_UNAVAILABLE");
      // eslint-disable-next-line no-await-in-loop
      await expectCode(await request(`${foldersPath}/fld_${randomUUID()}/${operation}`, "POST", {expectedRevision: 1}), 501, "CAPABILITY_UNAVAILABLE");
      // eslint-disable-next-line no-await-in-loop
      await expectToolCode(`artifact_${operation}`, {...guard(plain), artifactId: plain.artifact.id, idempotencyKey: randomUUID()}, "CAPABILITY_UNAVAILABLE");
      // eslint-disable-next-line no-await-in-loop
      await expectToolCode(`folder_${operation}`, {folderId: `fld_${randomUUID()}`, expectedRevision: 1, idempotencyKey: randomUUID()}, "CAPABILITY_UNAVAILABLE");
    }
    await expectCliCode(["archive", plain.artifact.id, "--project", defaultProject], "CAPABILITY_UNAVAILABLE");
    expect((await artifactJson(plain)).artifact.archive).toBeUndefined();
  }, 90_000);

  function running(): RunningTestServer {
    if (server === null) throw new Error("Start the fixture server first.");
    return server;
  }

  function withDatabase<Result>(operation: (database: DatabaseSync) => Result): Result {
    const database = new DatabaseSync(path.join(installation.dataDirectory, "artifact-server.db"), {timeout: 5_000});
    try {
      return operation(database);
    } finally {
      database.close();
    }
  }

  function snapshot(tables: readonly string[]) {
    return withDatabase((database) => Object.fromEntries(tables.map((table) =>
      [table, database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()])));
  }

  function folderActions(folderId: string) {
    return withDatabase((database) => database.prepare(`
      SELECT action, principal_id FROM folder_actions
      WHERE folder_id = ? AND action IN ('archive', 'unarchive') ORDER BY rowid
    `).all(folderId));
  }

  async function request(route: string, method = "GET", body?: Json, key: string = randomUUID()) {
    const init: RequestInit = {headers: apiHeaders(installation, key), method};
    if (body !== undefined) init.body = JSON.stringify(body);
    return fetch(`${running().baseUrl}${route}`, init);
  }

  async function createFolder(name: string, parentFolderId: string | null = null): Promise<Folder> {
    return folderResult.parse(await okJson(await request(foldersPath, "POST", {name, parentFolderId}), 201)).folder;
  }

  async function publish(name: string, projectId = defaultProject): Promise<PublishResponse> {
    const result = await publishNew(running(), installation, {
      accessSetting: "account_required", content, name, idempotencyKey: randomUUID(), projectId,
    });
    expect(result.response.status).toBe(201);
    return result.body;
  }

  async function place(artifact: PublishResponse, toFolderId: string): Promise<void> {
    await okJson(await request(`${routeFor(artifact)}/move?projectId=${artifact.artifact.projectId}`, "POST", {
      toFolderId, expectedCurrentVersionId: artifact.version.id,
    }));
  }

  async function artifactJson(artifact: PublishResponse | undefined) {
    if (artifact === undefined) throw new Error("The artifact fixture is missing.");
    return artifactRead.parse(await okJson(await request(`${routeFor(artifact)}?projectId=${artifact.artifact.projectId}`)));
  }

  async function archiveActions(artifact: PublishResponse) {
    const {actions} = actionsResult.parse(await okJson(await request(`${routeFor(artifact)}/actions`)));
    return actions
      .filter(({action}) => action === "archive" || action === "unarchive")
      .map(({action, principalId}) => ({action, principalId}))
      .toReversed();
  }

  async function cli(...args: readonly string[]): Promise<Json> {
    const {stdout} = await run(process.execPath, [
      "--import", "tsx", "src/cli/main.ts", ...args, "--server", running().baseUrl, "--token-file", tokenFile,
    ]);
    return z.json().parse(JSON.parse(stdout));
  }

  async function expectCliCode(args: readonly string[], code: string): Promise<void> {
    await expect(cli(...args)).rejects.toMatchObject({code: 1, stderr: expect.stringContaining(code)});
  }

  async function rawTool(name: string, args: Json) {
    const protocol = "2026-07-28";
    const response = await fetch(`${running().baseUrl}/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${installation.apiToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": protocol,
        "Mcp-Method": "tools/call",
        "Mcp-Name": name,
      },
      body: JSON.stringify({
        id: randomUUID(), jsonrpc: "2.0", method: "tools/call",
        params: {
          name, arguments: args,
          _meta: {
            [CLIENT_CAPABILITIES_META_KEY]: {},
            [CLIENT_INFO_META_KEY]: {name: "archive-surface-tests", version: "1"},
            [PROTOCOL_VERSION_META_KEY]: protocol,
          },
        },
      }),
    });
    expect(response.status).toBe(200);
    return toolEnvelope.parse(await response.json()).result;
  }

  async function toolOk(name: string, args: Json): Promise<Json> {
    const result = await rawTool(name, args);
    expect({name, isError: result.isError ?? false, structuredContent: result.structuredContent})
      .toMatchObject({name, isError: false});
    return result.structuredContent;
  }

  async function expectToolCode(name: string, args: Json, code: string): Promise<void> {
    expect({name, result: await rawTool(name, args)}).toMatchObject({
      name, result: {isError: true, structuredContent: {error: {code}}},
    });
  }
});

function routeFor(artifact: PublishResponse): string {
  return `/api/v1/artifacts/${artifact.artifact.id}`;
}

function guard(artifact: PublishResponse) {
  return {expectedCurrentVersionId: artifact.version.id};
}

function declaredFile() {
  return {
    mediaType: "text/html",
    path: "index.html",
    sha256: "a".repeat(64),
    size: 10,
  };
}

async function okJson(response: Response, status = 200): Promise<Json> {
  const body = z.json().parse(await response.json());
  expect({status: response.status, body}).toMatchObject({status});
  return body;
}

async function expectCode(response: Response, status: number, code: string): Promise<void> {
  const body = errorBody.parse(await response.json());
  expect({status: response.status, code: body.error.code}).toEqual({status, code});
}

/** IDs of a page's artifacts or file items, sorted; each surface nests them the same way it always has. */
function ids(page: Json, field: "artifacts" | "items"): string[] {
  const entries = z.object({[field]: z.array(z.object({
    id: z.string().optional(),
    artifact: z.object({id: z.string()}).loose().optional(),
  }).loose())}).loose().parse(page)[field] ?? [];
  return entries.map((entry) => entry.artifact?.id ?? entry.id ?? "").toSorted();
}

function folderIds(page: Json): string[] {
  return z.object({folders: z.array(z.object({id: z.string()}).loose())}).loose().parse(page).folders
    .map(({id}) => id).toSorted();
}
