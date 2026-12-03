import {randomUUID} from "node:crypto";
import {cp, mkdir, realpath, rename, writeFile} from "node:fs/promises";
import path from "node:path";
import {DatabaseSync, type SQLOutputValue} from "node:sqlite";

import {
  CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import {Effect, ManagedRuntime} from "effect";
import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {z} from "zod";

import {ArchiveService} from "../../src/application/archive.js";
import type {ApplicationRuntime, ApplicationServices} from "../../src/application/application-runtime.js";
import {ArtifactManagementService} from "../../src/application/artifact-management.js";
import {FileCatalogService} from "../../src/application/file-catalog.js";
import type {ArchivedFilter} from "../../src/core/archive.js";
import {
  membershipRoles, principalCapabilities, principalKinds, type Principal,
} from "../../src/core/identity.js";
import {SystemClock, SystemIdGenerator} from "../../src/core/system.js";
import {checkCompactIntegrity} from "../../src/lifecycle/integrity-check.js";
import {createLocalApplicationLayer} from "../../src/local/create-local-application-layer.js";
import {LocalBlobStore} from "../../src/storage/local-blob-store.js";
import {LocalStagingStore} from "../../src/storage/local-staging-store.js";
import {SqliteArtifactInsightsStore} from "../../src/storage/sqlite-artifact-insights.js";
import {SqliteArtifactRepository} from "../../src/storage/sqlite-artifact-repository.js";
import {SqliteIdentityRepository} from "../../src/storage/sqlite-identity-repository.js";
import {requiredSqliteSchemaVersion} from "../../src/storage/sqlite-schema.js";
import {browserLoginKinds, privateTeamBrowserAccess} from "../../src/core/browser-access.js";
import {OidcIdentityProvider} from "../../src/identity/oidc-identity-provider.js";
import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {startStubOidcProvider} from "../support/stub-oidc-provider.js";
import {LinkedFolderClient, waitFor} from "../support/linked-folders.js";
import {parsePublishResponse, publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, fetchVersion, removeTestInstallation, reserveLoopbackPort,
  startTestServer, type RunningTestServer, type TestInstallation,
} from "../support/runtime-harness.js";
import {availableHealthProbe, configuredGitHistory, RecordingGitHistoryProvider} from "../support/git-history-provider.js";
import {downgradeToSchemaSeventeen} from "../support/schema-seventeen.js";

const defaultProject = "prj_default";
const foldersPath = `/api/v1/projects/${defaultProject}/folders`;
const content = "<!doctype html><title>Kept fixture</title>";
const markSchema = z.object({
  archivedAt: z.string(),
  archivedByPrincipalId: z.string(),
  archiveGroupId: z.string(),
  archivedFolderId: z.string().optional(),
});
const folderSchema = z.object({id: z.string(), name: z.string(), parentFolderId: z.string().nullable(), revision: z.number()});
const folderResult = z.object({folder: folderSchema});
const artifactResult = z.object({artifact: z.object({id: z.string(), archive: markSchema.optional()}).loose()}).loose();
const artifactPage = z.object({artifacts: z.array(z.object({artifact: z.object({id: z.string()}).loose()}).loose())}).loose();
const folderPage = z.object({
  folders: z.array(z.object({id: z.string()}).loose()),
  artifacts: z.array(z.object({artifact: z.object({id: z.string()}).loose()}).loose()),
}).loose();
const filePage = z.object({items: z.array(z.object({id: z.string()}).loose())}).loose();
const facetsResult = z.object({facets: z.object({total: z.number()}).loose()}).loose();
const insightsResult = z.object({insights: z.object({
  overview: z.object({
    artifactCount: z.number(),
    versionCount: z.number(),
    projects: z.array(z.object({projectId: z.string(), artifactCount: z.number(), versionCount: z.number(), logicalBytes: z.number()}).loose()),
    recentArtifacts: z.array(z.object({artifactId: z.string()}).loose()),
  }).loose(),
}).loose()}).loose();
const actionsResult = z.object({actions: z.array(z.object({action: z.string(), principalId: z.string()}).loose())});
const versionsResult = z.object({versions: z.array(z.object({version: z.object({id: z.string()}).loose()}).loose())});
const projectResult = z.object({project: z.object({id: z.string()})});
const dispatchResult = z.object({dispatch: z.object({id: z.string(), state: z.string()}).loose()}).loose();
const threadResult = z.object({thread: z.object({id: z.string()})});
const toolEnvelope = z.object({result: z.object({isError: z.boolean().optional(), structuredContent: z.json()})});
const batchResult = z.object({results: z.array(z.object({status: z.string(), error: z.object({code: z.string()}).loose().optional()}).loose())});
const relinkSuggestions = z.object({suggestions: z.array(z.object({
  artifactId: z.string(), expectedSha256: z.string(), toEntryId: z.string(), toRelativePath: z.string(),
}).loose())});
const archiveRows = z.array(z.object({
  id: z.string(),
  archived_at: z.string().nullable(),
  archived_by: z.string().nullable(),
  archive_group_id: z.string().nullable(),
}));

const owner: Principal = {
  authorizedByPrincipalId: null,
  capabilities: [],
  displayName: "Archive owner",
  id: "usr_archive_owner",
  installationId: "local",
  kind: principalKinds.human,
  membershipRole: membershipRoles.administrator,
};
const manager: Principal = {
  authorizedByPrincipalId: null,
  capabilities: [principalCapabilities.manageAnyArtifact, principalCapabilities.readArtifacts],
  displayName: "Manager key",
  id: "key_archive_manager",
  installationId: "local",
  kind: principalKinds.service,
  membershipRole: membershipRoles.member,
};
const reader: Principal = {...manager, capabilities: [principalCapabilities.readArtifacts], displayName: "Reader key", id: "key_archive_reader"};
const delegate: Principal = {...owner, authorizedByPrincipalId: "usr_someone_else", displayName: "Delegate", id: "agt_archive_delegate"};
const foreign: Principal = {...owner, installationId: "another-installation", id: "usr_foreign_owner"};

type Json = z.infer<ReturnType<typeof z.json>>;
type Folder = z.infer<typeof folderSchema>;

describe("file and folder archive in the core and SQLite", () => {
  let installation: TestInstallation;
  let source: TestInstallation;
  let server: RunningTestServer | null;
  let runtime: ApplicationRuntime | null;
  let repository: SqliteArtifactRepository | null;
  let identity: SqliteIdentityRepository | null;
  let insights: SqliteArtifactInsightsStore | null;

  beforeEach(async () => {
    installation = await createTestInstallation();
    source = await createTestInstallation();
    runtime = null;
    repository = null;
    identity = null;
    insights = null;
    server = await startTestServer(installation, {linkedFiles: "on", linkRoots: [source.dataDirectory]});
  });

  afterEach(async () => {
    await closeServices();
    if (server !== null) await server.stop();
    await Promise.all([removeTestInstallation(installation), removeTestInstallation(source)]);
  });

  test("ARV-001-B: an archived artifact keeps every read and ID, leaves the default lists, shows through the archived filter and comes back on unarchive", async () => {
    const folder = await createFolder("Reports");
    const artifact = await publish("Quarterly report");
    const visible = await publish("Visible report");
    await place(artifact, folder.id);
    expect((await request(`${routeFor(artifact)}/tags`, "PATCH", {expectedCurrentVersionId: artifact.version.id, tags: ["finance"]})).status).toBe(200);
    await addComment(artifact);
    const detailBefore = await artifactJson(artifact);
    const versionsBefore = await versions(artifact);
    const linkStatus = (await fetch(artifact.links.artifact, {redirect: "manual"})).status;
    const figures = async () => {
      const {artifactCount, versionCount, projects} = (await insightsJson()).overview;
      return {artifactCount, versionCount, projects};
    };
    const overviewBefore = await figures();

    const archived = await archiveArtifact(artifact);
    expect(archived.changed).toBe(true);
    const mark = markSchema.parse(archived.artifact.archive);
    expect(mark).toMatchObject({archivedByPrincipalId: owner.id, archiveGroupId: expect.stringMatching(/^agp_/u)});

    const detail = await artifactJson(artifact);
    expect(detail.artifact.archive).toEqual(mark);
    const {archive: _mark, ...unchanged} = detail.artifact;
    expect(unchanged).toEqual(detailBefore.artifact);
    expect(await versions(artifact)).toEqual(versionsBefore);
    expect(await (await fetchVersion(running(), artifact.links.version)).text()).toBe(content);
    expect((await fetch(artifact.links.artifact, {redirect: "manual"})).status).toBe(linkStatus);

    const hidden = [artifact.artifact.id];
    expect(await defaultListIds()).toEqual({
      list: [visible.artifact.id], search: [visible.artifact.id], folder: [], files: [visible.artifact.id], recent: [visible.artifact.id],
    });
    expect(facetsResult.parse(await (await request("/api/v1/files/facets")).json()).facets.total).toBe(1);
    expect(await figures()).toEqual(overviewBefore);
    expect(await serviceListIds("only")).toEqual(hidden);
    expect((await serviceListIds("include")).toSorted()).toEqual([artifact.artifact.id, visible.artifact.id].toSorted());
    expect(await fileListIds("only")).toEqual(hidden);
    expect(await folderServiceIds(folder.id, "only")).toEqual(hidden);

    const restored = await unarchiveArtifact(artifact);
    expect(restored).toMatchObject({changed: true});
    expect(restored.artifact.archive).toBeUndefined();
    expect(await defaultListIds()).toEqual({
      list: expect.arrayContaining(hidden), search: expect.arrayContaining(hidden), folder: hidden,
      files: expect.arrayContaining(hidden), recent: expect.arrayContaining(hidden),
    });
    const actions = (await artifactActions(artifact)).map(({action, principalId}) => ({action, principalId}));
    expect(actions.filter(({action}) => action === "archive" || action === "unarchive")).toEqual(expect.arrayContaining([
      {action: "archive", principalId: owner.id}, {action: "unarchive", principalId: owner.id},
    ]));
    expect(actions.filter(({action}) => action === "archive" || action === "unarchive")).toHaveLength(2);
    expect(await versions(artifact)).toEqual(versionsBefore);
    expect(await artifactJson(artifact)).toEqual(detailBefore);

    // The same archive over HTTP, read back by MCP artifact_get with identical IDs and listed by the archived option.
    const overHttp = await request(`${routeFor(artifact)}/archive`, "POST", {expectedCurrentVersionId: artifact.version.id});
    expect(overHttp.status).toBe(200);
    const httpMark = markSchema.parse(artifactResult.parse(await overHttp.json()).artifact.archive);
    expect(await tool("artifact_get", {artifactId: artifact.artifact.id})).toMatchObject({structuredContent: {
      artifact: {id: artifact.artifact.id, currentVersionId: artifact.version.id, archive: httpMark},
      current: {version: {id: artifact.version.id}},
    }});
    expect(pageIds(artifactPage.parse(await (await request("/api/v1/artifacts?archived=only")).json()))).toEqual(hidden);
    expect(pageIds(artifactPage.parse(await (await request("/api/v1/artifacts?search=report&archived=only")).json()))).toEqual(hidden);
    expect(pageIds(artifactPage.parse(await (await request("/api/v1/artifacts?archived=include")).json())))
      .toEqual([artifact.artifact.id, visible.artifact.id].toSorted());
    expect(filePage.parse(await (await request("/api/v1/files?archived=only")).json()).items.map(({id}) => id)).toEqual(hidden);
    expect(facetsResult.parse(await (await request("/api/v1/files/facets?archived=include")).json()).facets.total).toBe(2);
    expect(pageIds(folderPage.parse(await (await request(`${foldersPath}/${folder.id}?archived=only`)).json()))).toEqual(hidden);
    expect(pageIds(folderPage.parse(await (await request(`${foldersPath}/${folder.id}`)).json()))).toEqual([]);
    expect(z.object({artifacts: z.array(z.object({id: z.string()}).loose())}).parse(
      (await tool("artifact_list", {archived: "only"})).structuredContent,
    ).artifacts.map(({id}) => id)).toEqual(hidden);
    const backOverHttp = await request(`${routeFor(artifact)}/unarchive`, "POST", {expectedCurrentVersionId: artifact.version.id});
    expect(backOverHttp.status).toBe(200);
    await expect(backOverHttp.json()).resolves.toMatchObject({changed: true});
    expect(await artifactJson(artifact)).toEqual(detailBefore);
    expect(await versions(artifact)).toEqual(versionsBefore);
  });

  test("ARV-001-F: stale, conflicting, hidden and archived-project archive requests write nothing, a repeat is unchanged, and reads never expose the mark", async () => {
    const artifact = await publish("Guarded report");
    const other = await publish("Other report");
    const trashed = await publish("Trashed report");
    expect((await request(routeFor(trashed), "DELETE", {expectedCurrentVersionId: trashed.version.id})).status).toBe(200);
    const second = projectResult.parse(await (await request("/api/v1/projects", "POST", {name: "Second project"})).json()).project.id;
    const elsewhere = await publish("Elsewhere report", "public_link", second);
    const closed = projectResult.parse(await (await request("/api/v1/projects", "POST", {name: "Closed project"})).json()).project.id;
    const frozen = await publish("Frozen report", "public_link", closed);
    expect((await request(`/api/v1/projects/${closed}/archive`, "POST")).status).toBe(200);
    const before = snapshot(["artifacts", "actions", "idempotency_records"]);

    const stale = await archiveFailure(artifact, {expectedCurrentVersionId: other.version.id});
    expect(stale).toMatchObject({_tag: "PublishConflict"});
    expect(JSON.stringify(stale)).toContain(artifact.version.id);
    expect(await archiveFailure(trashed)).toMatchObject({_tag: "ArtifactNotFound"});
    const unknown = await archiveFailure({...artifact, artifact: {...artifact.artifact, id: `art_${randomUUID()}`}});
    const crossProject = await archiveFailure(elsewhere, {projectId: defaultProject});
    expect(crossProject).toMatchObject({_tag: "ArtifactNotFound"});
    expect(crossProject.message).toBe(unknown.message);
    expect(await archiveFailure(frozen, {projectId: closed})).toMatchObject({_tag: "ProjectArchived"});
    expect(snapshot(["artifacts", "actions", "idempotency_records"])).toEqual(before);

    const key = randomUUID();
    await archiveArtifact(artifact, {idempotencyKey: key});
    const replay = await archiveArtifact(artifact, {idempotencyKey: key});
    expect(replay.changed).toBe(true);
    expect(await archiveFailure(other, {idempotencyKey: key})).toMatchObject({_tag: "IdempotencyConflict"});
    const settled = snapshot(["artifacts", "actions", "idempotency_records"]);
    const repeat = await archiveArtifact(artifact);
    expect(repeat.changed).toBe(false);
    expect(snapshot(["artifacts", "actions", "idempotency_records"])).toEqual(settled);

    const raw = await fetchVersion(running(), artifact.links.version);
    const body = await raw.text();
    expect(body).toBe(content);
    expect([...raw.headers.keys()].join(" ")).not.toMatch(/archiv/iu);
    // The stable link answers on the application origin; its target is read through
    // the loopback Host header, since *.localhost does not resolve on every platform.
    const shared = await fetch(artifact.links.artifact, {redirect: "manual"});
    expect(shared.headers.get("location")).toBe(artifact.links.version);
    expect([...shared.headers.keys()].join(" ")).not.toMatch(/archiv/iu);
    expect(await shared.text()).not.toMatch(/archiv/iu);
    const sharedTarget = await fetchVersion(running(), artifact.links.version);
    expect(await sharedTarget.text()).toBe(content);
  });

  test("ARV-002-B: an archived artifact still turns its public link off, goes to trash and back, unarchives, and follows its active folder's rename and move", async () => {
    const parent = await createFolder("Parent");
    const folder = await createFolder("Reports");
    const artifact = await publish("Kept report");
    await place(artifact, folder.id);
    const mark = markSchema.parse((await archiveArtifact(artifact)).artifact.archive);

    expect((await request(`${routeFor(artifact)}/access`, "PATCH", {accessSetting: "account_required", expectedCurrentVersionId: artifact.version.id})).status).toBe(200);
    expect((await request(routeFor(artifact), "DELETE", {expectedCurrentVersionId: artifact.version.id})).status).toBe(200);
    expect((await request(`${routeFor(artifact)}/recover`, "POST")).status).toBe(200);
    expect((await artifactJson(artifact)).artifact).toMatchObject({accessSetting: "account_required", archive: mark});

    // Review still records a member's view of the archived version (archive-spec.md section 8.2).
    await recordBrowserView(artifact);
    expect(countRows("version_views")).toBe(1);
    expect((await artifactJson(artifact)).artifact).toMatchObject({archive: mark});

    const record = await artifactJson(artifact);
    expect((await request(`${foldersPath}/${folder.id}`, "PATCH", {name: "Renamed", expectedRevision: folder.revision})).status).toBe(200);
    expect((await request(`${foldersPath}/${folder.id}`, "PATCH", {parentFolderId: parent.id, expectedRevision: folder.revision + 1})).status).toBe(200);
    expect(await artifactJson(artifact)).toEqual(record);
    expect(await folderServiceIds(folder.id, "only")).toEqual([artifact.artifact.id]);

    expect((await unarchiveArtifact(artifact)).changed).toBe(true);
    expect((await artifactJson(artifact)).artifact.archive).toBeUndefined();
  });

  test("ARV-002-F: every content, placement, metadata and comment write on an archived artifact, and every write into an archived folder, is refused and changes nothing", async () => {
    const shelf = await createFolder("Shelf");
    const artifact = await publish("Locked report", "account_required");
    const next = await publishVersion(running(), installation, {
      artifactId: artifact.artifact.id, content: "<p>second</p>", expectedCurrentVersionId: artifact.version.id,
      idempotencyKey: randomUUID(), projectId: defaultProject,
    });
    expect(next.response.status).toBe(201);
    const current = next.body.version.id;
    await place({...artifact, version: next.body.version}, shelf.id);
    const thread = await addComment({...artifact, version: next.body.version});
    const settled = await addComment({...artifact, version: next.body.version});
    expect((await request(`${routeFor(artifact)}/comments/${settled}`, "PATCH", {state: "resolved"})).status).toBe(200);
    const linked = await linkFile("locked-source.html");
    expect((await archiveArtifact(artifact, {expectedCurrentVersionId: current})).changed).toBe(true);
    expect((await archiveArtifact(linked)).changed).toBe(true);
    const tables = [
      "artifacts", "versions", "actions", "comment_threads", "comment_replies", "folders", "folder_actions",
      "idempotency_records",
    ];
    const uploadsBefore = snapshot(["staged_uploads"]);
    const before = snapshot(tables);
    const route = routeFor(artifact);
    const guard = {expectedCurrentVersionId: current};

    const refusals: readonly (readonly [string, string, Json?])[] = [
      [`${route}/restore`, "POST", {...guard, versionId: artifact.version.id}],
      [`${route}/name`, "PATCH", {...guard, name: "Renamed"}],
      [`${route}/move`, "POST", {...guard, toFolderId: null}],
      [`${route}/tags`, "PATCH", {...guard, tags: ["late"]}],
      [`${route}/access`, "PATCH", {...guard, accessSetting: "public_link"}],
      [`${route}/description`, "PUT", {...guard, idempotencyKey: randomUUID(), short: "Late"}],
      [`${route}/description/confirm`, "POST", {...guard, idempotencyKey: randomUUID()}],
      ["/api/v1/uploads", "POST", {artifactId: artifact.artifact.id, entryPath: "index.html", files: [declaredFile()], projectId: defaultProject}],
      [`${route}/comments/${thread}`, "PATCH", {body: "Edited body"}],
      [`${route}/comments/${settled}`, "PATCH", {state: "open"}],
      [`${routeFor(linked)}/capture`, "POST", {expectedCurrentVersionId: linked.version.id}],
      [`${routeFor(linked)}/source`, "PUT", {path: path.join(source.dataDirectory, "locked-source.html"), expectedSha256: "a".repeat(64)}],
      [`${route}/versions/${current}/comments`, "POST", {body: "Late comment"}],
      [`${route}/comments/${thread}/replies`, "POST", {body: "Late reply"}],
      [`${route}/comments/${thread}`, "PATCH", {state: "resolved"}],
      [`${route}/comments/${thread}`, "DELETE"],
      [`/api/v1/projects/${defaultProject}/artifacts/${artifact.artifact.id}/comments/clear`, "POST", {state: "all"}],
    ];
    for (const [target, method, body] of refusals) {
      // eslint-disable-next-line no-await-in-loop
      await expectArchived(await request(target, method, body), "ARTIFACT_ARCHIVED", target);
    }
    expect(await tool("artifact_create_upload", {
      artifactId: artifact.artifact.id, entryPath: "index.html", files: [declaredFile()], projectId: defaultProject,
    })).toMatchObject({isError: true, structuredContent: {error: {code: "ARTIFACT_ARCHIVED", archivedAt: expect.any(String)}}});
    // Naming the artifact refuses the upload before anything is staged.
    expect(snapshot(["staged_uploads"])).toEqual(uploadsBefore);
    // A client that does not name it up front is still refused at commit.
    await expect(publishVersion(running(), installation, {
      artifactId: artifact.artifact.id, content: "<p>third</p>", expectedCurrentVersionId: current,
      idempotencyKey: randomUUID(), projectId: defaultProject,
    })).rejects.toThrow(/HTTP 409.*"code":"ARTIFACT_ARCHIVED".*"archivedAt"/u);
    const client = new ApiClient(running(), installation.apiToken);
    const agent = await client.registerAgent({connectionKey: "archive-send", displayName: "archive", workingDirectory: "/work/archive"});
    await expectArchived(await client.sendDispatch({
      agentId: agent.id, idempotencyKey: randomUUID(), projectId: defaultProject, threadIds: [thread],
    }), "ARTIFACT_ARCHIVED", "dispatch send");
    expect(snapshot(tables)).toEqual(before);

    // In a batch the archived item fails with its code and the other item still moves.
    const companion = await publish("Companion report");
    const batch = await request("/api/v1/batch", "POST", {
      operation: "move", idempotencyKey: randomUUID(), params: {toFolderId: shelf.id},
      items: [
        {kind: "artifact", projectId: defaultProject, artifactId: artifact.artifact.id, expectedCurrentVersionId: current},
        {kind: "artifact", projectId: defaultProject, artifactId: companion.artifact.id, expectedCurrentVersionId: companion.version.id},
      ],
    });
    expect(batch.status).toBe(200);
    expect(batchResult.parse(await batch.json()).results.map(({status, error}) => [status, error?.code ?? null])).toEqual([
      ["refused", "ARTIFACT_ARCHIVED"], ["ok", null],
    ]);

    const vault = await createFolder("Vault");
    const loose = await publish("Loose report");
    const wanderer = await createFolder("Wanderer");
    const archivedVault = await archiveFolder(vault);
    expect(archivedVault).toMatchObject({changed: true, artifactCount: 0});
    const folderBefore = snapshot(tables);
    const folderRefusals: readonly (readonly [string, string, Json])[] = [
      [`${foldersPath}/${vault.id}`, "PATCH", {name: "Renamed vault", expectedRevision: vault.revision}],
      [`${foldersPath}/${vault.id}`, "PATCH", {parentFolderId: shelf.id, expectedRevision: vault.revision}],
      [foldersPath, "POST", {name: "Child", parentFolderId: vault.id}],
      [`${routeFor(loose)}/move`, "POST", {expectedCurrentVersionId: loose.version.id, toFolderId: vault.id}],
      [`${foldersPath}/${wanderer.id}`, "PATCH", {parentFolderId: vault.id, expectedRevision: wanderer.revision}],
    ];
    for (const [target, method, body] of folderRefusals) {
      // eslint-disable-next-line no-await-in-loop
      await expectArchived(await request(target, method, body), "FOLDER_ARCHIVED", target);
    }
    const directory = path.join(await realpath(source.dataDirectory), "vault-link");
    await mkdir(directory);
    await writeFile(path.join(directory, "a.md"), "# a\n");
    await expectArchived(await new LinkedFolderClient(running(), installation.apiToken).link(directory, {folderId: vault.id}), "FOLDER_ARCHIVED", "folder link");
    expect(snapshot(tables)).toEqual(folderBefore);
  });

  test("ARV-003-B: archiving a folder marks its live subtree as one group, and unarchiving clears exactly that group", async () => {
    const top = await createFolder("Top");
    const inner = await createFolder("Inner", top.id);
    const alone = await publish("Separately archived");
    const upper = await publish("Upper report");
    const lower = await publish("Lower report");
    await place(alone, inner.id);
    await place(upper, top.id);
    await place(lower, inner.id);
    const own = markSchema.parse((await archiveArtifact(alone)).artifact.archive);
    const actionsBefore = countRows("actions");
    const folderActionsBefore = countRows("folder_actions");

    const archived = await archiveFolder(top);
    expect(archived).toMatchObject({changed: true, artifactCount: 2});
    const group = archived.folder.archive?.archiveGroupId;
    expect(group).toMatch(/^agp_/u);
    expect(marks("folders", [top.id, inner.id]).map(({archive_group_id: id}) => id)).toEqual([group, group]);
    expect(marks("artifacts", [upper.artifact.id, lower.artifact.id]).map(({archive_group_id: id}) => id)).toEqual([group, group]);
    expect(marks("artifacts", [alone.artifact.id])[0]?.archive_group_id).toBe(own.archiveGroupId);
    expect(countRows("actions") - actionsBefore).toBe(2);
    expect(countRows("folder_actions") - folderActionsBefore).toBe(1);
    expect((await artifactJson(lower)).artifact.archive).toMatchObject({archiveGroupId: group, archivedFolderId: top.id});

    const cleared = await unarchiveFolder(top);
    expect(cleared).toMatchObject({changed: true, artifactCount: 2});
    expect(marks("folders", [top.id, inner.id]).every(({archived_at: at}) => at === null)).toBe(true);
    expect(marks("artifacts", [upper.artifact.id, lower.artifact.id]).every(({archived_at: at}) => at === null)).toBe(true);
    expect(marks("artifacts", [alone.artifact.id])[0]?.archive_group_id).toBe(own.archiveGroupId);
  });

  test("ARV-003-F: unarchiving below an archived folder, an oversized subtree and a stale revision are refused with nothing written", async () => {
    const top = await createFolder("Top");
    const inner = await createFolder("Inner", top.id);
    const lower = await publish("Lower report");
    await place(lower, inner.id);
    await archiveFolder(top);
    const tables = ["artifacts", "folders", "actions", "folder_actions"];
    const before = snapshot(tables);
    expect(await unarchiveArtifactFailure(lower)).toMatchObject({_tag: "ArchiveRefused", reason: "folder-archived", archivedFolderId: inner.id});
    expect(await folderFailure("unarchive", inner)).toMatchObject({_tag: "ArchiveRefused", reason: "folder-archived", archivedFolderId: top.id});
    const fresh = await createFolder("Fresh");
    const stale = await folderFailure("archive", {...fresh, revision: fresh.revision + 1});
    expect(stale).toMatchObject({_tag: "FolderFailure", reason: "revision"});
    expect(snapshot(tables)).toEqual({...before, folders: expect.any(Array), folder_actions: expect.any(Array)});

    const bulk = await createFolder("Bulk");
    withDatabase((database) => database.prepare(`
      WITH RECURSIVE bulk(position) AS (SELECT 1 UNION ALL SELECT position + 1 FROM bulk WHERE position < 10001)
      INSERT INTO artifacts (id, project_id, name, search_name, access_setting, created_at, folder_id)
      SELECT 'bulk_' || position, ?, 'Bulk', 'bulk', 'account_required', '2026-11-24T00:00:00.000Z', ?
      FROM bulk
    `).run(defaultProject, bulk.id));
    const bulkBefore = snapshot(["folders", "folder_actions", "actions"]);
    expect(await folderFailure("archive", bulk)).toMatchObject({_tag: "ArchiveRefused", reason: "too-large"});
    expect(snapshot(["folders", "folder_actions", "actions"])).toEqual(bulkBefore);
    expect(withDatabase((database) => database.prepare(
      "SELECT COUNT(*) AS count FROM artifacts WHERE folder_id = ? AND archived_at IS NULL",
    ).get(bulk.id))).toEqual({count: 10_001});
  }, 30_000);

  test("ARV-004-B: archive survives trash and recover, recovery into an archived folder archives the item, an archived linked folder pauses, and Git history keeps issuing clone tokens with an unchanged mirror", async () => {
    const group = await createFolder("Group");
    const grouped = await publish("Grouped report");
    await place(grouped, group.id);
    const groupMark = (await archiveFolder(group)).folder.archive;
    expect((await request(`${foldersPath}/${group.id}?expectedRevision=${group.revision}`, "DELETE")).status).toBe(200);
    expect((await request(`${foldersPath}/${group.id}/recover`, "POST", {})).status).toBe(200);
    expect(marks("folders", [group.id])[0]?.archive_group_id).toBe(groupMark?.archiveGroupId);
    expect((await artifactJson(grouped)).artifact.archive).toMatchObject({archiveGroupId: groupMark?.archiveGroupId});

    const shelf = await createFolder("Shelf");
    const returning = await publish("Returning report");
    await place(returning, shelf.id);
    expect((await request(routeFor(returning), "DELETE", {expectedCurrentVersionId: returning.version.id})).status).toBe(200);
    const shelfMark = (await archiveFolder(shelf)).folder.archive;
    const recovered = await request(`${routeFor(returning)}/recover`, "POST");
    expect(recovered.status).toBe(200);
    expect(await recovered.json()).toMatchObject({placement: "original", archivedFolderId: shelf.id});
    expect((await artifactJson(returning)).artifact.archive).toMatchObject({archiveGroupId: shelfMark?.archiveGroupId, archivedFolderId: shelf.id});
    expect((await unarchiveFolder(shelf)).artifactCount).toBe(1);
    expect((await artifactJson(returning)).artifact.archive).toBeUndefined();

    const directory = path.join(await realpath(source.dataDirectory), "archived-link");
    await mkdir(directory);
    await writeFile(path.join(directory, "a.md"), "# a\n");
    const client = new LinkedFolderClient(running(), installation.apiToken);
    const link = await client.linkOk(directory, {key: randomUUID(), name: "Linked"});
    const linkedFolder = await folderRecord(link.folderId);
    await archiveFolder(linkedFolder);
    expect(await client.get(link.id)).toMatchObject({state: "paused", paused: false, archived: true});
    expect((await client.inventory(link.id)).map(({relativePath}) => relativePath)).toEqual(["a.md"]);
    await unarchiveFolder(linkedFolder);
    expect(await waitFor(() => client.get(link.id), (current) => current.state === "active")).toMatchObject({state: "active", archived: false});

    // A link the owner paused before archive stays paused after unarchive.
    const ownerPaused = path.join(await realpath(source.dataDirectory), "owner-paused-link");
    await mkdir(ownerPaused);
    await writeFile(path.join(ownerPaused, "b.md"), "# b\n");
    const pausedLink = await client.linkOk(ownerPaused, {key: randomUUID(), name: "Owner paused"});
    expect(await client.update(pausedLink.id, {expectedRevision: pausedLink.revision, paused: true})).toMatchObject({paused: true});
    const pausedFolder = await folderRecord(pausedLink.folderId);
    expect((await request(`${foldersPath}/${pausedFolder.id}/archive`, "POST", {expectedRevision: pausedFolder.revision})).status).toBe(200);
    expect(await client.get(pausedLink.id)).toMatchObject({state: "paused", paused: true, archived: true});
    expect((await request(`${foldersPath}/${pausedFolder.id}/unarchive`, "POST", {expectedRevision: pausedFolder.revision})).status).toBe(200);
    expect(await client.get(pausedLink.id)).toMatchObject({state: "paused", paused: true, archived: false});

    await expectGitHistoryUntouchedByArchive();
  }, 30_000);

  test("ARV-004-F: held dispatches, cross-project moves and archived linked folders (relink included) refuse with nothing changed, and an agent reply on an archived held thread fails cleanly", async () => {
    const client = new ApiClient(running(), installation.apiToken);
    const agent = await client.registerAgent({connectionKey: "archive-held", displayName: "archive", workingDirectory: "/work/archive"});
    const holder = await createFolder("Holder");
    const held = await publish("Held report");
    await place(held, holder.id);
    const thread = await client.openThread(held, "Fix the heading.", randomUUID());
    const sent = await client.sendDispatch({agentId: agent.id, idempotencyKey: randomUUID(), projectId: defaultProject, threadIds: [thread.id]});
    const dispatchId = dispatchResult.parse(await sent.json()).dispatch.id;
    const tables = ["artifacts", "folders", "actions", "folder_actions"];
    const before = snapshot(tables);
    expect(await archiveFailure(held)).toMatchObject({_tag: "ArchiveRefused", reason: "dispatch-held"});
    expect(await folderFailure("archive", holder)).toMatchObject({_tag: "ArchiveRefused", reason: "dispatch-held"});
    expect(snapshot(tables)).toEqual(before);

    const second = projectResult.parse(await (await request("/api/v1/projects", "POST", {name: "Second project"})).json()).project.id;
    const archived = await publish("Archived traveller");
    await archiveArtifact(archived);
    const archivedFolder = await createFolder("Archived folder");
    await archiveFolder(archivedFolder);
    const carrier = await createFolder("Carrier");
    const carried = await publish("Carried report");
    await place(carried, carrier.id);
    await archiveArtifact(carried);
    const movable = await publish("Movable report");
    const moveBefore = snapshot(tables);
    const scope = `?projectId=${defaultProject}`;
    await expectArchived(await request(`${routeFor(archived)}/move${scope}`, "POST", {
      toProjectId: second, toFolderId: null, expectedCurrentVersionId: archived.version.id,
    }), "ARTIFACT_ARCHIVED", "artifact across projects");
    await expectArchived(await request(`${foldersPath}/${archivedFolder.id}/move-to-project`, "POST", {
      toProjectId: second, toParentFolderId: null, expectedRevision: archivedFolder.revision,
    }), "FOLDER_ARCHIVED", "archived folder across projects");
    const carrierMove = await request(`${foldersPath}/${carrier.id}/move-to-project`, "POST", {
      toProjectId: second, toParentFolderId: null, expectedRevision: carrier.revision,
    });
    await expectArchived(carrierMove, "ARTIFACT_ARCHIVED", "folder holding archived artifacts", {archivedArtifactCount: 1});
    await expectArchived(await request(`${routeFor(movable)}/move${scope}`, "POST", {
      toFolderId: archivedFolder.id, expectedCurrentVersionId: movable.version.id,
    }), "FOLDER_ARCHIVED", "into archived folder");
    expect(snapshot(tables)).toEqual(moveBefore);

    const directory = path.join(await realpath(source.dataDirectory), "paused-link");
    await mkdir(directory);
    await writeFile(path.join(directory, "a.md"), "# a\n");
    const links = new LinkedFolderClient(running(), installation.apiToken);
    const link = await links.linkOk(directory, {key: randomUUID(), name: "Paused"});
    const entries = await links.inventory(link.id);
    await archiveFolder(await folderRecord(link.folderId));
    const linkedFolder = {archivedFolderId: link.folderId};
    const current = await links.get(link.id);
    await expectArchived(await links.request(`/api/v1/folder-links/${link.id}`, "PATCH", {expectedRevision: current.revision, paused: false}), "FOLDER_ARCHIVED", "resume", linkedFolder);
    await expectArchived(await links.request(`/api/v1/folder-links/${link.id}/scan`, "POST"), "FOLDER_ARCHIVED", "scan", linkedFolder);
    await expectArchived(await links.request(`/api/v1/folder-links/${link.id}/capture`, "POST", {entryIds: entries.map(({id}) => id)}), "FOLDER_ARCHIVED", "capture", linkedFolder);
    await expectArchived(await links.request(`/api/v1/folder-links/${link.id}/entries/${entries[0]?.id ?? ""}/live-sessions`, "POST"), "FOLDER_ARCHIVED", "live preview", linkedFolder);

    // A held thread on an archived artifact can only come from data written before archive existed.
    withDatabase((database) => database.prepare(`
      UPDATE artifacts SET archived_at = '2026-11-24T00:00:00.000Z', archived_by = 'usr_archive_owner', archive_group_id = 'agp_seeded'
      WHERE id = ?
    `).run(held.artifact.id));
    expect((await client.claim(agent.id)).status).toBe(200);
    await expectArchived(await request(`${routeFor(held)}/comments/${thread.id}/replies${scope}`, "POST", {body: "Done."}), "ARTIFACT_ARCHIVED", "agent reply");
    const failed = await client.reportFailed(dispatchId, agent.id, "The artifact is archived.");
    expect(failed.status).toBe(200);
    expect(dispatchResult.parse(await failed.json()).dispatch.state).toBe("failed");

    await expectRelinkRefusedWhileArchived();
  }, 30_000);

  test("ARV-005-B: direct members and manage-any keys archive and unarchive, and a read key lists archived items", async () => {
    const byOwner = await publish("Owner report");
    const byKey = await publish("Key report");
    const ownerFolder = await createFolder("Owner folder");
    const keyFolder = await createFolder("Key folder");
    expect((await archiveArtifact(byOwner, {principal: owner})).changed).toBe(true);
    expect((await archiveArtifact(byKey, {principal: manager})).artifact.archive?.archivedByPrincipalId).toBe(manager.id);
    expect((await archiveFolder(ownerFolder, owner)).changed).toBe(true);
    expect((await archiveFolder(keyFolder, manager)).changed).toBe(true);
    expect((await serviceListIds("only", reader)).toSorted()).toEqual([byOwner.artifact.id, byKey.artifact.id].toSorted());
    expect((await unarchiveArtifact(byOwner, owner)).changed).toBe(true);
    expect((await unarchiveArtifact(byKey, manager)).changed).toBe(true);
    expect((await unarchiveFolder(ownerFolder, owner)).changed).toBe(true);
    expect((await unarchiveFolder(keyFolder, manager)).changed).toBe(true);
  });

  test("ARV-005-F: read keys, delegated principals and other installations cannot archive, and nothing is disclosed", async () => {
    const artifact = await publish("Protected report");
    const folder = await createFolder("Protected folder");
    const before = snapshot(["artifacts", "folders", "actions", "folder_actions"]);
    for (const principal of [reader, delegate]) {
      // eslint-disable-next-line no-await-in-loop
      expect(await archiveFailure(artifact, {principal})).toMatchObject({_tag: "AuthorizationDenied"});
      // eslint-disable-next-line no-await-in-loop
      expect(await folderFailure("archive", folder, principal)).toMatchObject({_tag: "AuthorizationDenied"});
    }
    const known = await archiveFailure(artifact, {principal: foreign});
    const unknown = await archiveFailure({...artifact, artifact: {...artifact.artifact, id: `art_${randomUUID()}`}}, {principal: foreign});
    expect(known).toEqual(unknown);
    const listed = await services().runPromise(Effect.flip(ArtifactManagementService.use((service) => service.listArtifacts({
      archived: "only", cursor: null, limit: 50, principal: foreign, projectId: defaultProject, search: null, tags: [],
    }))));
    expect(listed).toMatchObject({_tag: known._tag});
    expect(snapshot(["artifacts", "folders", "actions", "folder_actions"])).toEqual(before);

    // Over HTTP a read-only key is refused, and an anonymous caller on a private-team server is asked to sign in.
    const readKey = await issueApiKey(running(), await signInAdministrator(running(), installation), ["artifact:read"], "archive reader");
    const asReader = (route: string, body: Json) => fetch(`${running().baseUrl}${route}`, {
      method: "POST",
      body: JSON.stringify(body),
      headers: {Authorization: `Bearer ${readKey}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID()},
    });
    expect((await asReader(`${routeFor(artifact)}/archive`, {expectedCurrentVersionId: artifact.version.id})).status).toBe(403);
    expect((await asReader(`${foldersPath}/${folder.id}/archive`, {expectedRevision: folder.revision})).status).toBe(403);
    expect(snapshot(["artifacts", "folders", "actions", "folder_actions"])).toEqual(before);
    // A private-team server starts on its own data directory; the bootstrap identity cannot change on this one.
    const team = await createTestInstallation();
    const provider = await startStubOidcProvider({clientId: "archive-anonymous-test"});
    let teamServer: RunningTestServer | null = null;
    try {
      const port = await reserveLoopbackPort();
      const applicationOrigin = `http://127.0.0.1:${port}`;
      teamServer = await startTestServer(team, {
        port,
        applicationOrigin,
        browserAccess: privateTeamBrowserAccess(browserLoginKinds.oidc),
        interactiveIdentityProvider: new OidcIdentityProvider({
          clientId: provider.clientId, clientSecret: null, issuer: provider.issuer,
          redirectUri: `${applicationOrigin}/auth/callback`, scopes: "openid email profile",
        }),
      });
      const teamArtifact = (await publishNew(teamServer, team, {
        accessSetting: "account_required", content, name: "Team report", idempotencyKey: randomUUID(), projectId: defaultProject,
      })).body;
      const teamRows = () => {
        const database = new DatabaseSync(path.join(team.dataDirectory, "artifact-server.db"), {timeout: 5_000});
        try {
          return database.prepare("SELECT * FROM artifacts ORDER BY rowid").all();
        } finally {
          database.close();
        }
      };
      const rowsBefore = teamRows();
      const anonymous = await fetch(`${teamServer.baseUrl}${routeFor(teamArtifact)}/archive`, {
        method: "POST",
        body: JSON.stringify({expectedCurrentVersionId: teamArtifact.version.id, idempotencyKey: randomUUID()}),
        headers: {"Content-Type": "application/json"},
      });
      expect(anonymous.status).toBe(401);
      expect(teamRows()).toEqual(rowsBefore);
    } finally {
      await provider.stop();
      if (teamServer !== null) await teamServer.stop();
      await removeTestInstallation(team);
    }
    expect(snapshot(["artifacts", "folders", "actions", "folder_actions"])).toEqual(before);
  }, 30_000);

  test("ARV-007-B: migration leaves every item active with no views, and a stopped backup restores archive marks, groups and version views", async () => {
    const folder = await createFolder("Reports");
    const artifact = await publish("Migrated report");
    await place(artifact, folder.id);
    await closeServices();
    await stop();
    withDatabase(downgradeToSchemaSeventeen);
    const tables = ["artifacts", "versions", "folders", "actions", "folder_actions"];
    const legacy = snapshot(tables);
    server = await startTestServer(installation, {linkedFiles: "on", linkRoots: [source.dataDirectory]});
    expect(withDatabase((database) => database.prepare("PRAGMA user_version").get())).toEqual({user_version: requiredSqliteSchemaVersion});
    const migrated = snapshot(tables);
    for (const table of tables) {
      const rows = migrated[table] ?? [];
      expect({table, rows: rows.map(withoutArchiveColumns)}).toEqual({table, rows: legacy[table]});
      expect(rows.every((row) => row["archived_at"] === undefined || row["archived_at"] === null)).toBe(true);
    }
    expect(countRows("version_views")).toBe(0);

    const archivedOne = await publish("Archived report");
    await archiveArtifact(archivedOne);
    const group = await createFolder("Group");
    const grouped = await publish("Grouped report");
    await place(grouped, group.id);
    await archiveFolder(group);
    const archivedTrashed = await publish("Archived and trashed");
    await archiveArtifact(archivedTrashed);
    expect((await request(routeFor(archivedTrashed), "DELETE", {expectedCurrentVersionId: archivedTrashed.version.id})).status).toBe(200);
    await recordBrowserView(archivedOne);
    await recordBrowserView(grouped);
    expect(countRows("version_views")).toBe(2);
    const surfaces = async () => ({
      only: await serviceListIds("only"),
      detail: (await artifactJson(grouped)).artifact.archive,
      list: await defaultListIds(),
    });
    const surfacesBefore = await surfaces();
    await closeServices();
    await stop();
    const backupTables = ["artifacts", "folders", "actions", "folder_actions", "idempotency_records", "version_views"];
    const backedUp = snapshot(backupTables);
    const restore = await createTestInstallation();
    try {
      await cp(installation.dataDirectory, restore.dataDirectory, {recursive: true});
      expect((await Effect.runPromise(checkCompactIntegrity(restore.dataDirectory))).problems).toEqual([]);
      const original = installation;
      installation = restore;
      try {
        expect(snapshot(backupTables)).toEqual(backedUp);
        server = await startTestServer(restore);
        expect(await surfaces()).toEqual(surfacesBefore);
        await closeServices();
        await stop();
      } finally {
        installation = original;
      }
    } finally {
      await removeTestInstallation(restore);
    }
  }, 60_000);

  test("ARV-007-F: an interrupted archive migration leaves schema 17 usable and a rerun completes it; integrity reports each archive corruption and each stray version view", async () => {
    const artifact = await publish("Interrupted report");
    await closeServices();
    await stop();
    withDatabase(downgradeToSchemaSeventeen);
    withDatabase((database) => database.exec("CREATE TABLE folder_actions_archive (blocker INTEGER)"));
    const databasePath = path.join(installation.dataDirectory, "artifact-server.db");
    expect(() => new SqliteArtifactRepository(databasePath, "local").close()).toThrow(/folder_actions_archive already exists/u);
    expect(withDatabase((database) => ({
      version: database.prepare("PRAGMA user_version").get(),
      columns: database.prepare("SELECT name FROM pragma_table_info('artifacts') WHERE name LIKE 'archive%'").all(),
    }))).toEqual({version: {user_version: 17}, columns: []});
    withDatabase((database) => database.exec("DROP TABLE folder_actions_archive"));
    server = await startTestServer(installation, {linkedFiles: "on", linkRoots: [source.dataDirectory]});
    expect((await artifactJson(artifact)).artifact.archive).toBeUndefined();

    const archivedFolder = await createFolder("Archived");
    const activeChild = await createFolder("Active child", archivedFolder.id);
    const activeArtifact = await publish("Active below");
    await place(activeArtifact, archivedFolder.id);
    const second = projectResult.parse(await (await request("/api/v1/projects", "POST", {name: "Second project"})).json()).project.id;
    const elsewhere = await publish("Elsewhere", "public_link", second);
    const archived = await archiveFolder(archivedFolder);
    const group = archived.folder.archive?.archiveGroupId ?? "";
    const viewedHere = await publish("Viewed here");
    const viewedMoved = await publish("Viewed then re-scoped");
    await recordBrowserView(viewedHere);
    await recordBrowserView(viewedMoved);
    await closeServices();
    await stop();
    withDatabase((database) => {
      // One view names another artifact's version; another names a project its artifact is not in.
      database.prepare("UPDATE version_views SET version_id = ? WHERE artifact_id = ?").run(elsewhere.version.id, viewedHere.artifact.id);
      database.prepare("UPDATE version_views SET project_id = ? WHERE artifact_id = ?").run(second, viewedMoved.artifact.id);
      database.prepare("UPDATE folders SET archived_at = NULL, archived_by = NULL, archive_group_id = NULL WHERE id = ?").run(activeChild.id);
      database.prepare("UPDATE artifacts SET archived_at = NULL, archived_by = NULL, archive_group_id = NULL WHERE id = ?").run(activeArtifact.artifact.id);
      database.prepare(`
        UPDATE artifacts SET archived_at = '2026-11-24T00:00:00.000Z', archived_by = 'usr_archive_owner', archive_group_id = ?
        WHERE id = ?
      `).run(group, elsewhere.artifact.id);
    });
    const report = await Effect.runPromise(checkCompactIntegrity(installation.dataDirectory));
    expect(report.status).toBe("corrupt");
    expect(report.problems.map(({code, folderId, artifactId}) => ({code, folderId, artifactId}))).toEqual(expect.arrayContaining([
      {code: "archive_placement_invalid", folderId: activeChild.id, artifactId: "unknown"},
      {code: "archive_placement_invalid", folderId: undefined, artifactId: activeArtifact.artifact.id},
      {code: "archive_group_mismatch", folderId: archivedFolder.id, artifactId: "unknown"},
      {code: "version_view_invalid", folderId: undefined, artifactId: viewedHere.artifact.id},
      {code: "version_view_invalid", folderId: undefined, artifactId: viewedMoved.artifact.id},
    ]));
  }, 60_000);

  /** Record a member's Review view of an artifact's published version through a browser session. */
  async function recordBrowserView(artifact: PublishResponse): Promise<void> {
    const cookies = await signInAdministrator(running(), installation);
    const response = await fetch(`${running().baseUrl}${routeFor(artifact)}/versions/${artifact.version.id}/views`, {
      body: JSON.stringify({projectId: artifact.artifact.projectId}),
      headers: {
        "Content-Type": "application/json", Cookie: cookies.header, Origin: running().baseUrl,
        "Sec-Fetch-Mode": "cors", "Sec-Fetch-Site": "same-origin", "X-CSRF-Token": cookies.csrf,
      },
      method: "POST",
    });
    expect(response.status).toBe(204);
  }

  function running(): RunningTestServer {
    if (server === null) throw new Error("Start the fixture server first.");
    return server;
  }

  async function stop(): Promise<void> {
    await running().stop();
    server = null;
  }

  /** Service-layer principals (members, keys, delegates, other installations) run through the shared service on the same database. */
  function services(): ApplicationRuntime {
    if (runtime !== null) return runtime;
    const databasePath = path.join(installation.dataDirectory, "artifact-server.db");
    const store = new SqliteArtifactRepository(databasePath, "local");
    const identities = new SqliteIdentityRepository(databasePath);
    const insightStore = new SqliteArtifactInsightsStore(databasePath, "local");
    repository = store;
    identity = identities;
    insights = insightStore;
    runtime = ManagedRuntime.make(createLocalApplicationLayer({
      apiToken: null,
      archive: store.archive,
      blobs: new LocalBlobStore(path.join(installation.dataDirectory, "blobs")),
      bootstrapAdministratorEmail: "administrator@example.test",
      clock: new SystemClock(),
      descriptions: store.descriptions,
      dispatches: store,
      externalApiBearerVerifier: null,
      externalMcpBearerVerifier: null,
      externalMcpOAuthVerifier: null,
      fileCatalog: store.fileCatalog,
      folders: store.folders,
      identityRepository: identities,
      ids: new SystemIdGenerator(),
      insights: insightStore,
      installationId: "local",
      interactiveIdentityProvider: null,
      localBootstrapCredential: null,
      protectBootstrapAdministrator: false,
      repository: store,
      staging: new LocalStagingStore(path.join(installation.dataDirectory, "staging")),
      trash: store.trash,
    }));
    return runtime;
  }

  async function closeServices(): Promise<void> {
    if (runtime !== null) await runtime.dispose();
    insights?.close();
    identity?.close();
    repository?.close();
    runtime = null;
    insights = null;
    identity = null;
    repository = null;
  }

  function run<A, E>(effect: Effect.Effect<A, E, ApplicationServices>): Promise<A> {
    return services().runPromise(effect);
  }

  function failure<A, E>(effect: Effect.Effect<A, E, ApplicationServices>): Promise<E> {
    return services().runPromise(Effect.flip(effect));
  }

  function artifactCommand(artifact: PublishResponse, options: ArchiveOptions = {}) {
    return {
      artifactId: artifact.artifact.id,
      expectedCurrentVersionId: options.expectedCurrentVersionId ?? artifact.version.id,
      idempotencyKey: options.idempotencyKey ?? randomUUID(),
      principal: options.principal ?? owner,
      projectId: options.projectId ?? artifact.artifact.projectId,
    };
  }

  function folderCommand(folder: Folder, principal: Principal = owner) {
    return {
      expectedRevision: folder.revision, folderId: folder.id, idempotencyKey: randomUUID(), principal, projectId: defaultProject,
    };
  }

  function archiveArtifact(artifact: PublishResponse, options: ArchiveOptions = {}) {
    return run(ArchiveService.use((service) => service.archiveArtifact(artifactCommand(artifact, options))));
  }

  function archiveFailure(artifact: PublishResponse, options: ArchiveOptions = {}) {
    return failure(ArchiveService.use((service) => service.archiveArtifact(artifactCommand(artifact, options))));
  }

  function unarchiveArtifact(artifact: PublishResponse, principal: Principal = owner) {
    return run(ArchiveService.use((service) => service.unarchiveArtifact(artifactCommand(artifact, {principal}))));
  }

  function unarchiveArtifactFailure(artifact: PublishResponse) {
    return failure(ArchiveService.use((service) => service.unarchiveArtifact(artifactCommand(artifact))));
  }

  function archiveFolder(folder: Folder, principal: Principal = owner) {
    return run(ArchiveService.use((service) => service.archiveFolder(folderCommand(folder, principal))));
  }

  function unarchiveFolder(folder: Folder, principal: Principal = owner) {
    return run(ArchiveService.use((service) => service.unarchiveFolder(folderCommand(folder, principal))));
  }

  function folderFailure(operation: "archive" | "unarchive", folder: Folder, principal: Principal = owner) {
    return failure(ArchiveService.use((service) => operation === "archive"
      ? service.archiveFolder(folderCommand(folder, principal))
      : service.unarchiveFolder(folderCommand(folder, principal))));
  }

  async function serviceListIds(archived: ArchivedFilter, principal: Principal = owner): Promise<string[]> {
    const page = await run(ArtifactManagementService.use((service) => service.listArtifacts({
      archived, cursor: null, limit: 50, principal, projectId: defaultProject, search: null, tags: [],
    })));
    return page.items.map(({id}) => id);
  }

  async function fileListIds(archived: ArchivedFilter): Promise<string[]> {
    const page = await run(FileCatalogService.use((service) => service.list({
      archived, createdAfter: null, createdBefore: null, cursor: null, direction: "desc", folderId: null, kinds: [],
      limit: 50, linked: "any", principal: owner, projectIds: [defaultProject], recursive: false, search: null,
      sort: "updated", tags: [], updatedAfter: null, updatedBefore: null,
    })));
    return page.items.map(({id}) => id);
  }

  async function folderServiceIds(folderId: string, archived: ArchivedFilter): Promise<string[]> {
    const {FolderService} = await import("../../src/application/folders.js");
    const page = await run(FolderService.use((service) => service.list({
      archived, comments: "all", cursor: null, folderId, limit: 50, principal: owner, projectId: defaultProject,
      search: null, sort: "newest", tags: [],
    })));
    return page.artifacts.map(({id}) => id);
  }

  async function defaultListIds() {
    const folders = await rootFolders();
    const folderIds = await Promise.all(folders.map(async (id) => pageIds(folderPage.parse(await (await request(`${foldersPath}/${id}`)).json()))));
    return {
      list: pageIds(artifactPage.parse(await (await request("/api/v1/artifacts")).json())),
      search: pageIds(artifactPage.parse(await (await request("/api/v1/artifacts?search=report")).json())),
      folder: folderIds.flat().toSorted(),
      files: filePage.parse(await (await request("/api/v1/files")).json()).items.map(({id}) => id).toSorted(),
      recent: (await insightsJson()).overview.recentArtifacts.map(({artifactId}) => artifactId).toSorted(),
    };
  }

  async function rootFolders(): Promise<string[]> {
    return folderPage.parse(await (await request(`${foldersPath}/root`)).json()).folders.map(({id}) => id);
  }

  async function insightsJson() {
    return insightsResult.parse(await (await request("/api/v1/insights")).json()).insights;
  }

  async function request(route: string, method = "GET", body?: Json, key: string = randomUUID()) {
    const init: RequestInit = {headers: apiHeaders(installation, key), method};
    if (body !== undefined) init.body = JSON.stringify(body);
    return fetch(`${running().baseUrl}${route}`, init);
  }

  async function tool(name: string, args: Json) {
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
            [CLIENT_INFO_META_KEY]: {name: "archive-core-tests", version: "1"},
            [PROTOCOL_VERSION_META_KEY]: protocol,
          },
        },
      }),
    });
    expect(response.status).toBe(200);
    return toolEnvelope.parse(await response.json()).result;
  }

  async function linkFile(name: string): Promise<PublishResponse> {
    const sourcePath = path.join(source.dataDirectory, name);
    await writeFile(sourcePath, content);
    const response = await request("/api/v1/artifacts/link", "POST", {path: sourcePath, projectId: defaultProject});
    expect(response.status).toBe(201);
    return parsePublishResponse(await response.json());
  }

  async function createFolder(name: string, parentFolderId: string | null = null): Promise<Folder> {
    const response = await request(foldersPath, "POST", {name, parentFolderId});
    expect(response.status).toBe(201);
    return folderResult.parse(await response.json()).folder;
  }

  async function folderRecord(folderId: string): Promise<Folder> {
    const response = await request(`${foldersPath}/${folderId}`);
    expect(response.status).toBe(200);
    const breadcrumbs = z.object({breadcrumbs: z.array(folderSchema)}).loose().parse(await response.json()).breadcrumbs;
    const found = breadcrumbs.find(({id}) => id === folderId);
    if (found === undefined) throw new Error("The folder is missing from its own breadcrumbs.");
    return found;
  }

  async function publish(
    name: string,
    accessSetting: "account_required" | "public_link" = "public_link",
    projectId = defaultProject,
  ): Promise<PublishResponse> {
    const result = await publishNew(running(), installation, {
      accessSetting, content, name, idempotencyKey: randomUUID(), projectId,
    });
    expect(result.response.status).toBe(201);
    return result.body;
  }

  async function place(artifact: PublishResponse, toFolderId: string): Promise<void> {
    const response = await request(`${routeFor(artifact)}/move?projectId=${artifact.artifact.projectId}`, "POST", {
      toFolderId, expectedCurrentVersionId: artifact.version.id,
    });
    const body: unknown = await response.json();
    expect({status: response.status, body}).toEqual({status: 200, body: expect.anything()});
  }

  async function addComment(artifact: PublishResponse): Promise<string> {
    const response = await request(`${routeFor(artifact)}/versions/${artifact.version.id}/comments`, "POST", {body: "Review the saved bytes."});
    expect(response.status).toBe(201);
    return threadResult.parse(await response.json()).thread.id;
  }

  async function artifactJson(artifact: PublishResponse) {
    const response = await request(`${routeFor(artifact)}?projectId=${artifact.artifact.projectId}`);
    expect(response.status).toBe(200);
    return artifactResult.parse(await response.json());
  }

  async function versions(artifact: PublishResponse) {
    return versionsResult.parse(await (await request(`${routeFor(artifact)}/versions`)).json()).versions;
  }

  async function artifactActions(artifact: PublishResponse) {
    const response = await request(`${routeFor(artifact)}/actions`);
    const body: unknown = await response.json();
    expect({status: response.status, body}).toMatchObject({status: 200, body: {actions: expect.any(Array)}});
    return actionsResult.parse(body).actions;
  }

  function withDatabase<Result>(operation: (database: DatabaseSync) => Result): Result {
    const database = new DatabaseSync(path.join(installation.dataDirectory, "artifact-server.db"), {timeout: 5_000});
    try {
      return operation(database);
    } finally {
      database.close();
    }
  }

  /**
   * On a Git-enabled installation: enabling history backfills an archived
   * artifact, clone tokens are still issued for archived artifacts, and
   * neither archive nor unarchive adds a commit or changes the mirror.
   */
  async function expectGitHistoryUntouchedByArchive(): Promise<void> {
    const gitInstallation = await createTestInstallation();
    const provider = new RecordingGitHistoryProvider();
    const gitServer = await startTestServer(gitInstallation, {
      gitHistory: configuredGitHistory(), gitHistoryHealthProbe: availableHealthProbe, gitHistoryProvider: provider,
    });
    try {
      const call = (route: string, method: string, body: Json = null) => fetch(`${gitServer.baseUrl}${route}`, {
        method,
        body: method === "GET" ? null : JSON.stringify(body ?? {}),
        headers: {Authorization: `Bearer ${gitInstallation.apiToken}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID()},
      });
      const gitHistorySession = z.object({capabilities: z.object({gitHistory: z.object({providerState: z.string()}).loose()}).loose()}).loose();
      await expect.poll(async () => gitHistorySession.parse(await (await call("/api/v1/session", "GET")).json())
        .capabilities.gitHistory.providerState, {timeout: 5_000}).toBe("available");
      const publishOne = async (name: string) => (await publishNew(gitServer, gitInstallation, {
        accessSetting: "account_required", content: `${name} content`, idempotencyKey: randomUUID(), name, projectId: defaultProject,
      })).body;
      const archiveCall = (operation: "archive" | "unarchive", published: PublishResponse) =>
        call(`/api/v1/artifacts/${published.artifact.id}/${operation}?projectId=${defaultProject}`, "POST", {
          expectedCurrentVersionId: published.version.id,
        });
      const shelved = await publishOne("Shelved before history");
      const archivedLater = await publishOne("Archived after history");
      expect((await archiveCall("archive", shelved)).status).toBe(200);

      // Enabling Git history backfills an archived artifact like any other live artifact.
      expect((await call(`/api/v1/projects/${defaultProject}/git-history`, "PUT", {confirmEstimate: true, enabled: true})).status).toBe(200);
      await expect.poll(() => provider.commitCalls, {timeout: 8_000}).toBe(2);
      expect(provider.commits.get(shelved.artifact.id)?.has(shelved.version.id)).toBe(true);

      expect((await archiveCall("archive", archivedLater)).status).toBe(200);
      const mirror = () => [shelved, archivedLater].map(({artifact}) => ({
        artifactId: artifact.id,
        commits: [...(provider.commits.get(artifact.id)?.entries() ?? [])].map(([versionId, {commitId}]) => ({commitId, versionId})),
        repository: provider.repositories.get(artifact.id),
      }));
      const mirrorBefore = mirror();
      for (const archived of [shelved, archivedLater]) {
        // eslint-disable-next-line no-await-in-loop
        const clone = await call(`/api/v1/projects/${defaultProject}/artifacts/${archived.artifact.id}/history/clone-token`, "POST", {ttlSeconds: 60});
        expect(clone.status).toBe(201);
        // eslint-disable-next-line no-await-in-loop
        expect(await clone.json()).toMatchObject({defaultBranch: "main", remote: `https://git.example.test/${archived.artifact.id}`});
      }
      expect(provider.issueCredentialCalls).toBe(2);

      // A later active publish proves the mirror worker ran after archive; it commits only the new version.
      const later = await publishOne("Active after archive");
      await expect.poll(() => provider.commitCalls, {timeout: 8_000}).toBe(3);
      expect(provider.commitRequests.at(-1)?.metadata.versionId).toBe(later.version.id);
      expect(mirror()).toEqual(mirrorBefore);

      // Unarchive is not a version either.
      expect((await archiveCall("unarchive", archivedLater)).status).toBe(200);
      expect(mirror()).toEqual(mirrorBefore);
      expect(provider.commitCalls).toBe(3);
      expect(provider.deleteCalls).toBe(0);
    } finally {
      await gitServer.stop();
      await removeTestInstallation(gitInstallation);
    }
  }

  /** Accepting a relink suggestion on an archived linked folder is refused, and works again after unarchive. */
  async function expectRelinkRefusedWhileArchived(): Promise<void> {
    const directory = path.join(await realpath(source.dataDirectory), "relink-link");
    await mkdir(path.join(directory, "moved"), {recursive: true});
    await writeFile(path.join(directory, "report.md"), "# report body that keeps its size\n");
    const links = new LinkedFolderClient(running(), installation.apiToken);
    const link = await links.linkOk(directory, {key: randomUUID(), name: "Relink"});
    const [captured] = await links.captureOk(link.id, {all: true});
    await rename(path.join(directory, "report.md"), path.join(directory, "moved", "report.md"));
    await links.scan(link.id);
    const suggestions = relinkSuggestions.parse(await (await links.request(`/api/v1/folder-links/${link.id}/relink-suggestions`)).json());
    const [suggestion] = suggestions.suggestions;
    expect(suggestion).toMatchObject({artifactId: captured?.artifactId, toRelativePath: "moved/report.md"});
    const accept = {
      artifactId: suggestion?.artifactId ?? "", entryId: suggestion?.toEntryId ?? "", expectedSha256: suggestion?.expectedSha256 ?? "",
    };

    const folder = await folderRecord(link.folderId);
    await archiveFolder(folder);
    const tables = ["artifacts", "folders", "actions", "folder_actions", "folder_inventory"];
    const before = snapshot(tables);
    await expectArchived(await links.request(`/api/v1/folder-links/${link.id}/relink`, "POST", accept), "FOLDER_ARCHIVED", "relink", {
      archivedFolderId: link.folderId,
    });
    expect(snapshot(tables)).toEqual(before);

    await unarchiveFolder(folder);
    await waitFor(() => links.get(link.id), (current) => current.state === "active");
    expect((await links.request(`/api/v1/folder-links/${link.id}/relink`, "POST", accept)).status).toBe(200);
  }

  function snapshot(tables: readonly string[]) {
    return withDatabase((database) => Object.fromEntries(tables.map((table) =>
      [table, database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()])));
  }

  function countRows(table: string): number {
    return z.object({count: z.number()}).parse(withDatabase((database) =>
      database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get())).count;
  }

  function marks(table: "artifacts" | "folders", ids: readonly string[]) {
    return archiveRows.parse(withDatabase((database) => database.prepare(`
      SELECT id, archived_at, archived_by, archive_group_id FROM ${table}
      WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id
    `).all(JSON.stringify(ids)))).toSorted((left, right) => ids.indexOf(left.id) - ids.indexOf(right.id));
  }
});

interface RefusalDetails {
  readonly archivedAt?: string;
  readonly archivedFolderId?: string;
  readonly archivedArtifactCount?: number;
}

interface ArchiveOptions {
  readonly expectedCurrentVersionId?: string;
  readonly idempotencyKey?: string;
  readonly principal?: Principal;
  readonly projectId?: string;
}

function declaredFile() {
  return {mediaType: "text/html", path: "index.html", sha256: "a".repeat(64), size: 10};
}

function pageIds(page: {readonly artifacts: readonly {readonly artifact: {readonly id: string}}[]}): string[] {
  return page.artifacts.map(({artifact}) => artifact.id).toSorted();
}

function routeFor(artifact: PublishResponse): string {
  return `/api/v1/artifacts/${artifact.artifact.id}`;
}

function withoutArchiveColumns(row: Record<string, SQLOutputValue>): Record<string, SQLOutputValue> {
  const {archived_at: _at, archived_by: _by, archive_group_id: _group, ...rest} = row;
  return rest;
}

async function expectArchived(
  response: Response,
  code: string,
  label: string,
  details: RefusalDetails = {archivedAt: expect.any(String)},
): Promise<void> {
  const body: unknown = await response.json();
  expect({label, status: response.status, body}).toMatchObject({
    label, status: 409, body: {error: {code, ...details}},
  });
}
