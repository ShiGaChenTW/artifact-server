import {randomUUID} from "node:crypto";
import path from "node:path";
import {constants, DatabaseSync} from "node:sqlite";

import {Effect, ManagedRuntime} from "effect";
import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {z} from "zod";

import {ProjectStatusService} from "../../src/application/project-status.js";
import {membershipRoles, principalKinds, type Principal} from "../../src/core/identity.js";
import {SystemClock, SystemIdGenerator} from "../../src/core/system.js";
import {createLocalApplicationLayer} from "../../src/local/create-local-application-layer.js";
import {LocalBlobStore} from "../../src/storage/local-blob-store.js";
import {LocalStagingStore} from "../../src/storage/local-staging-store.js";
import {SqliteArtifactRepository} from "../../src/storage/sqlite-artifact-repository.js";
import {SqliteIdentityRepository} from "../../src/storage/sqlite-identity-repository.js";
import {readProjectSummaryFacts} from "../../src/storage/sqlite-project-summaries.js";
import {
  ApiClient, dispatchCreationSchema, issueApiKey, MutableClock, signInAdministrator,
} from "../support/agent-dispatch.js";
import {publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, removeTestInstallation, type RunningTestServer, startTestServer,
  type TestInstallation,
} from "../support/runtime-harness.js";

const defaultProject = "prj_default";
const start = "2026-11-01T00:00:00.000Z";
const hour = 3_600_000;

const statusSchema = z.enum(["archived", "needs_attention", "awaiting_review", "normal"]);
const summaryRowSchema = z.object({
  projectId: z.string(),
  name: z.string(),
  createdAt: z.string(),
  archivedAt: z.string().nullable(),
  artifactCount: z.number(),
  versionCount: z.number(),
  latestVersionAt: z.string().nullable(),
  logicalBytes: z.number(),
  inProgressDispatches: z.number(),
  failedDispatches: z.number(),
  openThreads: z.number(),
  archivedOpenThreads: z.number(),
  archivedArtifacts: z.number(),
  awaitingReviewArtifacts: z.number(),
  status: statusSchema,
  statusReasons: z.object({openThreads: z.number(), awaitingReviewArtifacts: z.number()}).strict(),
  gitHistory: z.object({state: z.string()}).strict(),
}).strict();
type SummaryRow = z.infer<typeof summaryRowSchema>;
const summariesSchema = z.object({
  generatedAt: z.string(),
  projects: z.array(summaryRowSchema),
  totals: z.object({
    projects: z.number(),
    awaitingReviewProjects: z.number(),
    needsAttentionProjects: z.number(),
    archivedArtifacts: z.number(),
    openThreads: z.number(),
    logicalBytes: z.number(),
  }).strict(),
}).strict();
const singleSummarySchema = z.object({generatedAt: z.string(), project: summaryRowSchema}).strict();
const failureSchema = z.object({error: z.object({code: z.string()}).loose()});
const insightsSchema = z.object({insights: z.object({overview: z.object({
  projects: z.array(z.object({
    projectId: z.string(),
    artifactCount: z.number(),
    versionCount: z.number(),
    latestVersionAt: z.string().nullable(),
    logicalBytes: z.number(),
    inProgressDispatches: z.number(),
    failedDispatches: z.number(),
    openThreads: z.number(),
  }).loose()),
}).loose()}).loose()});
const projectsSchema = z.object({projects: z.array(z.object({
  id: z.string(), name: z.string(), createdAt: z.string(), archivedAt: z.string().nullable(),
}).loose())});
const viewRowsSchema = z.array(z.object({
  installation_id: z.string(),
  project_id: z.string(),
  artifact_id: z.string(),
  version_id: z.string(),
  principal_id: z.string(),
  first_viewed_at: z.string(),
}));
const threadSchema = z.object({thread: z.object({id: z.string()}).loose()});
const sessionSchema = z.object({principal: z.object({id: z.string()}).loose()}).loose();

type Json = z.infer<ReturnType<typeof z.json>>;

interface Cookies {
  readonly csrf: string;
  readonly header: string;
}

describe("project status, version views and project summaries", () => {
  let installation: TestInstallation;
  let server: RunningTestServer;
  let clock: MutableClock;
  let client: ApiClient;
  let cookies: Cookies;

  beforeEach(async () => {
    installation = await createTestInstallation();
    clock = new MutableClock(start);
    server = await startTestServer(installation, {clock});
    client = new ApiClient(server, installation.apiToken);
    cookies = await signInAdministrator(server, installation);
  });

  afterEach(async () => {
    await server.stop();
    await removeTestInstallation(installation);
  });

  test("PST-001-B: a member's browser session records one view per version, keeps the first time through Annotate and replays, records a view of an archived artifact, and a cross-project move carries the rows", async () => {
    const first = await publish("Reading report");
    const second = await publishNext(first, "<!doctype html><p>second</p>");
    const memberId = await sessionPrincipalId();

    // Reading displays the version: one row, timed at the first display.
    expect((await recordView(first, {projectId: defaultProject})).status).toBe(204);
    const firstViewedAt = clock.now().toISOString();
    clock.advance(60_000);
    // Annotate displays the same version again, and a client replays the request.
    expect((await recordView(first)).status).toBe(204);
    expect((await recordView(first, {projectId: defaultProject})).status).toBe(204);
    expect(viewRows()).toEqual([{
      installation_id: "local",
      project_id: defaultProject,
      artifact_id: first.artifact.id,
      version_id: first.version.id,
      principal_id: memberId,
      first_viewed_at: firstViewedAt,
    }]);
    // The project may also be named in the query, as every other artifact route allows.
    expect((await browser(`${versionRoute(second)}/views?projectId=${defaultProject}`, "POST")).status).toBe(204);
    expect(viewRows().map(({version_id}) => version_id)).toEqual([first.version.id, second.version.id].toSorted());

    // An archived artifact is read-only, but a view is a read-side record.
    const archived = await publish("Archived report");
    await archiveArtifact(archived);
    expect((await recordView(archived)).status).toBe(204);
    expect(viewRows().filter(({artifact_id}) => artifact_id === archived.artifact.id)).toHaveLength(1);

    // A cross-project move carries every view row of the artifact.
    const destination = await client.createProject("Destination", randomUUID());
    const moved = await client.fetch(`/api/v1/artifacts/${first.artifact.id}/move?projectId=${defaultProject}`, {
      body: JSON.stringify({toProjectId: destination, toFolderId: null, expectedCurrentVersionId: second.version.id}),
      idempotencyKey: randomUUID(),
      method: "POST",
    });
    expect(moved.status).toBe(200);
    const carried = viewRows().filter(({artifact_id}) => artifact_id === first.artifact.id);
    expect(carried.map(({project_id, version_id}) => ({project_id, version_id}))).toEqual(
      [first.version.id, second.version.id].toSorted().map((version_id) => ({project_id: destination, version_id})),
    );
    expect(carried.find(({version_id}) => version_id === first.version.id)?.first_viewed_at).toBe(firstViewedAt);
    // After the move the view is recorded in the destination project, and the old project no longer finds it.
    expect((await recordView({...second, artifact: {...second.artifact, projectId: destination}})).status).toBe(204);
    expect(await failureCode(await recordView(second, {projectId: defaultProject}))).toEqual({status: 404, code: "ARTIFACT_NOT_FOUND"});
  });

  test("PST-001-F: keys, agents, delegated principals, bearer-only members and public visitors record nothing; a trashed artifact is not found; reads, content sessions and catalog loads record nothing; a view adds no action and no activity", async () => {
    const published = await publish("Guarded report", "public_link");
    const readerKey = await issueApiKey(server, cookies, ["artifact:read"], "Reader key");
    const agentKey = await issueApiKey(server, cookies, ["agent:connect", "artifact:read", "comment:write"], "Agent key");
    const agent = await new ApiClient(server, agentKey).registerAgent({
      connectionKey: "pst-agent", displayName: "status agent", workingDirectory: "/work/status",
    });
    expect(agent.id).toEqual(expect.any(String));
    const memberId = await admitMember("Ada", "ada@example.test");
    const delegatedKey = await issueMemberKey(memberId);

    const refusals = await Promise.all([installation.apiToken, readerKey, agentKey, delegatedKey].map(async (credential) =>
      failureCode(await fetch(`${server.baseUrl}${versionRoute(published)}/views`, {
        body: JSON.stringify({projectId: defaultProject}),
        headers: {Authorization: `Bearer ${credential}`, "Content-Type": "application/json"},
        method: "POST",
      }))));
    expect(refusals).toEqual(Array.from({length: 4}, () => ({status: 403, code: "AUTHORIZATION_DENIED"})));
    // A caller with an identity that is not a direct human member is refused above (403); a
    // public-link visitor reads the content anonymously, holds no identity, and is unauthenticated (401).
    expect((await fetch(published.links.artifact, {redirect: "manual"})).status).toBeLessThan(400);
    const anonymous = await fetch(`${server.baseUrl}${versionRoute(published)}/views`, {
      body: JSON.stringify({projectId: defaultProject}),
      headers: {"Content-Type": "application/json"},
      method: "POST",
    });
    expect(await failureCode(anonymous)).toEqual({status: 401, code: "AUTHENTICATION_REQUIRED"});
    expect(viewRows()).toEqual([]);

    // Reading the catalog, the artifact, its versions and a content session is not a view.
    const actionsBefore = await actions(published);
    const activityBefore = await activity();
    const reads = await Promise.all([
      "/api/v1/artifacts",
      `/api/v1/artifacts/${published.artifact.id}?projectId=${defaultProject}`,
      `/api/v1/artifacts/${published.artifact.id}/versions?projectId=${defaultProject}`,
      `${versionRoute(published)}?projectId=${defaultProject}`,
      `/api/v1/files`,
    ].map(async (route) => (await browser(route)).status));
    expect(reads).toEqual([200, 200, 200, 200, 200]);
    expect((await browser(`${versionRoute(published)}/content-sessions?projectId=${defaultProject}`, "POST")).status).toBe(201);
    expect(viewRows()).toEqual([]);

    // A real view adds neither an artifact action nor dashboard activity.
    expect((await recordView(published)).status).toBe(204);
    expect(viewRows()).toHaveLength(1);
    expect(await actions(published)).toEqual(actionsBefore);
    expect(await activity()).toEqual(activityBefore);

    // Malformed input is refused before anything is recorded.
    expect(await failureCode(await browser(`${versionRoute(published)}/views`, "POST", {projectId: defaultProject, extra: true})))
      .toEqual({status: 422, code: "INVALID_INPUT"});

    // A trashed artifact answers not-found and records nothing.
    const trashed = await publish("Trashed report");
    await trash(trashed);
    expect(await failureCode(await recordView(trashed))).toEqual({status: 404, code: "ARTIFACT_NOT_FOUND"});
    expect(viewRows().filter(({artifact_id}) => artifact_id === trashed.artifact.id)).toEqual([]);
  });

  test("PST-002-B: with a fixed clock, status follows archived over needs attention over awaiting review over normal, the 167 and 169 hour versions fall on either side of the rule, and a member's view or comment returns the project to normal", async () => {
    const normalProject = await client.createProject("Normal", randomUUID());
    const awaitingProject = await client.createProject("Awaiting", randomUUID());
    const attentionProject = await client.createProject("Attention", randomUUID());
    const everyRuleProject = await client.createProject("Every rule", randomUUID());
    const commentedProject = await client.createProject("Commented", randomUUID());

    // Published at the start: 169 hours old at the read.
    await publish("Old report", "account_required", normalProject);
    clock.advance(2 * hour);
    // Published two hours later: 167 hours old at the read.
    const recent = await publish("Recent report", "account_required", awaitingProject);
    const discussed = await publish("Discussed report", "account_required", attentionProject);
    await publish("Unseen report", "account_required", attentionProject);
    const everyThread = await publish("Every rule thread", "account_required", everyRuleProject);
    await publish("Every rule unseen", "account_required", everyRuleProject);
    const commented = await publish("Commented report", "account_required", commentedProject);
    await browserThread(discussed, "Please fix the heading.");
    await browserThread(everyThread, "Open on an archived project.");
    expect((await client.fetch(`/api/v1/projects/${everyRuleProject}/archive`, {method: "POST"})).status).toBe(200);

    clock.advance(167 * hour);
    cookies = await signInAdministrator(server, installation);
    const rows = byProject(await summaries());
    expect(pick(rows, normalProject)).toEqual({status: "normal", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 0}});
    expect(pick(rows, awaitingProject)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});
    expect(pick(rows, attentionProject)).toEqual({status: "needs_attention", statusReasons: {openThreads: 1, awaitingReviewArtifacts: 1}});
    expect(pick(rows, everyRuleProject)).toEqual({status: "archived", statusReasons: {openThreads: 1, awaitingReviewArtifacts: 1}});
    expect(pick(rows, commentedProject)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});

    // A member's view of the 167-hour version returns its project to normal.
    expect((await recordView(recent)).status).toBe(204);
    // A member's comment on the version, once resolved, does the same.
    const thread = await browserThread(commented, "Looks right.");
    expect((await browser(`/api/v1/artifacts/${commented.artifact.id}/comments/${thread}?projectId=${commentedProject}`, "PATCH", {state: "resolved"})).status).toBe(200);
    const after = byProject(await summaries());
    expect(pick(after, awaitingProject)).toEqual({status: "normal", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 0}});
    expect(pick(after, commentedProject)).toEqual({status: "normal", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 0}});

    // Once the unseen version passes 168 hours, it no longer holds its project.
    clock.advance(2 * hour);
    expect(pick(byProject(await summaries()), attentionProject))
      .toEqual({status: "needs_attention", statusReasons: {openThreads: 1, awaitingReviewArtifacts: 0}});
  });

  test("PST-002-F: trashed and archived artifacts, agent comments, the local API token's comments, a view of an older version, a restore of an old version and a content session never change the status, and an archived project with open threads stays archived", async () => {
    const quietProject = await client.createProject("Quiet", randomUUID());
    const agentProject = await client.createProject("Agent replies", randomUUID());
    const tokenProject = await client.createProject("Local token comments", randomUUID());
    const olderViewProject = await client.createProject("Older view", randomUUID());
    const restoreProject = await client.createProject("Restore", randomUUID());
    const sessionProject = await client.createProject("Content session", randomUUID());
    const archivedProject = await client.createProject("Archived with threads", randomUUID());
    const agentKey = await issueApiKey(server, cookies, ["artifact:read", "comment:write"], "Agent key");
    const agentClient = new ApiClient(server, agentKey);

    const restored = await publish("Restored report", "account_required", restoreProject);
    clock.advance(2 * hour);

    const trashed = await publish("Trashed report", "account_required", quietProject);
    await browserThread(trashed, "On a trashed file.");
    await trash(trashed);
    const archived = await publish("Archived report", "account_required", quietProject);
    await browserThread(archived, "On an archived file.");
    await archiveArtifact(archived);

    const agentReviewed = await publish("Agent reviewed", "account_required", agentProject);
    const agentThread = await agentClient.openThread(agentReviewed, "An agent's note.", randomUUID());
    expect((await agentClient.fetch(
      `/api/v1/artifacts/${agentReviewed.artifact.id}/comments/${agentThread.id}/replies?projectId=${agentProject}`,
      {body: JSON.stringify({body: "An agent's reply."}), idempotencyKey: randomUUID(), method: "POST"},
    )).status).toBe(201);
    expect((await agentClient.setThreadState(agentReviewed, agentThread.id, "resolved")).status).toBe(200);

    // The local API token is a service principal, not a direct human member.
    const tokenReviewed = await publish("Token reviewed", "account_required", tokenProject);
    const tokenThread = await client.openThread(tokenReviewed, "The local token's note.", randomUUID());
    expect((await client.setThreadState(tokenReviewed, tokenThread.id, "resolved")).status).toBe(200);

    const olderFirst = await publish("Older view", "account_required", olderViewProject);
    await publishNext(olderFirst, "<!doctype html><p>newer</p>");
    expect((await recordView(olderFirst)).status).toBe(204);

    const restoredNext = await publishNext(restored, "<!doctype html><p>restored next</p>");
    expect((await recordView(restoredNext)).status).toBe(204);

    const sessionOnly = await publish("Session only", "account_required", sessionProject);
    expect((await browser(`${versionRoute(sessionOnly)}/content-sessions?projectId=${sessionProject}`, "POST")).status).toBe(201);

    const archivedWithThread = await publish("Archived project thread", "account_required", archivedProject);
    await browserThread(archivedWithThread, "Still open.");
    expect((await client.fetch(`/api/v1/projects/${archivedProject}/archive`, {method: "POST"})).status).toBe(200);

    clock.advance(167 * hour);
    cookies = await signInAdministrator(server, installation);
    const before = byProject(await summaries());
    expect(pick(before, quietProject)).toEqual({status: "normal", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 0}});
    expect(before.get(quietProject)).toMatchObject({archivedOpenThreads: 1, archivedArtifacts: 1, openThreads: 0});
    expect(pick(before, agentProject)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});
    expect(pick(before, tokenProject)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});
    expect(pick(before, olderViewProject)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});
    expect(pick(before, sessionProject)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});
    expect(pick(before, restoreProject)).toEqual({status: "normal", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 0}});
    expect(pick(before, archivedProject)).toEqual({status: "archived", statusReasons: {openThreads: 1, awaitingReviewArtifacts: 0}});

    // Restoring the 169-hour version makes it current with its own creation time.
    const restoreResponse = await client.fetch(`/api/v1/artifacts/${restored.artifact.id}/restore?projectId=${restoreProject}`, {
      body: JSON.stringify({expectedCurrentVersionId: restoredNext.version.id, versionId: restored.version.id}),
      idempotencyKey: randomUUID(),
      method: "POST",
    });
    expect(restoreResponse.status).toBe(200);
    expect(pick(byProject(await summaries()), restoreProject))
      .toEqual({status: "normal", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 0}});
  });

  test("PST-003-B: every figure equals its source read at the same time, open threads reconcile with insights, archived and awaiting counts are exact, and totals are the sum of the rows", async () => {
    const emptyProject = await client.createProject("Empty", randomUUID());
    const twinOne = await client.createProject("Twin", randomUUID());
    const twinTwo = await client.createProject("Twin", randomUUID());
    const archivedProject = await client.createProject("Archived", randomUUID());
    const busy = await client.createProject("Busy", randomUUID());

    const report = await publish("Busy report", "account_required", busy);
    await publishNext(report, "<!doctype html><p>busy second</p>");
    const reviewed = await publish("Busy reviewed", "account_required", busy);
    const archivedFile = await publish("Busy archived", "account_required", busy);
    const trashedFile = await publish("Busy trashed", "account_required", busy);
    await publish("Twin report", "account_required", twinOne);
    await publish("Twin report", "account_required", twinTwo);
    await publish("Archived project report", "account_required", archivedProject);

    // The thread sits on the first version; the second, current version is unseen and awaits review.
    await browserThread(report, "Open on an active file.");
    const queuedThread = await browserThread(reviewed, "Queued for an agent.");
    const failedThread = await browserThread(reviewed, "Failed for an agent.");
    await browserThread(archivedFile, "Open on an archived file.");
    await browserThread(trashedFile, "Open on a trashed file.");
    const agent = await client.registerAgent({
      connectionKey: "pst-summary-agent", displayName: "summary agent", workingDirectory: "/work/summary",
    });
    const failing = await client.sendDispatch({agentId: agent.id, idempotencyKey: randomUUID(), projectId: busy, threadIds: [failedThread]});
    expect(failing.status).toBe(201);
    const failingId = dispatchCreationSchema.parse(await failing.json()).dispatch.id;
    expect((await client.claim(agent.id)).status).toBe(200);
    expect((await client.reportFailed(failingId, agent.id, "Agent crashed")).status).toBe(200);
    expect((await client.sendDispatch({agentId: agent.id, idempotencyKey: randomUUID(), projectId: busy, threadIds: [queuedThread]})).status).toBe(201);
    await archiveArtifact(archivedFile);
    await trash(trashedFile);
    expect((await recordView(reviewed)).status).toBe(204);
    expect((await client.fetch(`/api/v1/projects/${archivedProject}/archive`, {method: "POST"})).status).toBe(200);

    const read = await summaries();
    const insights = insightsSchema.parse(await (await client.fetch("/api/v1/insights?window=all")).json()).insights.overview.projects;
    const projects = projectsSchema.parse(await (await client.fetch("/api/v1/projects")).json()).projects;
    expect(read.projects.map(({projectId}) => projectId)).toEqual(projects.map(({id}) => id));
    const sourceReads = await Promise.all(read.projects.map(async (row) => ({
      gitHistory: z.object({gitHistory: z.object({state: z.string()}).loose()})
        .parse(await (await client.fetch(`/api/v1/projects/${row.projectId}/git-history`)).json()).gitHistory.state,
      single: singleSummarySchema.parse(await (await client.fetch(`/api/v1/projects/${row.projectId}/summary`)).json()).project,
    })));
    for (const [index, row] of read.projects.entries()) {
      const source = insights.find(({projectId}) => projectId === row.projectId);
      const project = projects.find(({id}) => id === row.projectId);
      expect({
        artifactCount: row.artifactCount,
        versionCount: row.versionCount,
        latestVersionAt: row.latestVersionAt,
        logicalBytes: row.logicalBytes,
        inProgressDispatches: row.inProgressDispatches,
        failedDispatches: row.failedDispatches,
        openThreads: row.openThreads + row.archivedOpenThreads,
      }).toEqual({
        artifactCount: source?.artifactCount,
        versionCount: source?.versionCount,
        latestVersionAt: source?.latestVersionAt,
        logicalBytes: source?.logicalBytes,
        inProgressDispatches: source?.inProgressDispatches,
        failedDispatches: source?.failedDispatches,
        openThreads: source?.openThreads,
      });
      expect({name: row.name, createdAt: row.createdAt, archivedAt: row.archivedAt})
        .toEqual({name: project?.name, createdAt: project?.createdAt, archivedAt: project?.archivedAt});
      expect(row.gitHistory.state).toBe(sourceReads[index]?.gitHistory);
      expect(sourceReads[index]?.single).toEqual(row);
    }

    const rows = byProject(read);
    expect(rows.get(emptyProject)).toMatchObject({
      artifactCount: 0, versionCount: 0, latestVersionAt: null, logicalBytes: 0, status: "normal",
      openThreads: 0, archivedOpenThreads: 0, archivedArtifacts: 0, awaitingReviewArtifacts: 0,
    });
    expect(rows.get(busy)).toMatchObject({
      artifactCount: 3, versionCount: 4, openThreads: 3, archivedOpenThreads: 1, archivedArtifacts: 1,
      awaitingReviewArtifacts: 1, inProgressDispatches: 1, failedDispatches: 1, status: "needs_attention",
    });
    expect([rows.get(twinOne)?.name, rows.get(twinTwo)?.name]).toEqual(["Twin", "Twin"]);
    expect(pick(rows, twinOne)).toEqual({status: "awaiting_review", statusReasons: {openThreads: 0, awaitingReviewArtifacts: 1}});
    expect(rows.get(archivedProject)).toMatchObject({status: "archived", awaitingReviewArtifacts: 1, artifactCount: 1});

    expect(read.totals).toEqual({
      projects: read.projects.length,
      awaitingReviewProjects: read.projects.filter(({status}) => status === "awaiting_review").length,
      needsAttentionProjects: read.projects.filter(({status}) => status === "needs_attention").length,
      archivedArtifacts: read.projects.reduce((sum, row) => sum + row.archivedArtifacts, 0),
      openThreads: read.projects.reduce((sum, row) => sum + row.openThreads, 0),
      logicalBytes: read.projects.reduce((sum, row) => sum + row.logicalBytes, 0),
    });
    expect(read.totals).toMatchObject({projects: 6, archivedArtifacts: 1, openThreads: 3});
  });

  test("PST-003-F: unauthorized callers, unknown and foreign projects, malformed input and a deployment without the capability answer their codes, and the statement count does not grow with the number of projects", async () => {
    const creatorKey = await issueApiKey(server, cookies, ["artifact:create"], "Creator key");
    const listing = "/api/v1/project-summaries";
    const single = `/api/v1/projects/${defaultProject}/summary`;
    const refusals = await Promise.all([listing, single].flatMap((route) => [
      fetch(`${server.baseUrl}${route}`).then(failureCode),
      new ApiClient(server, creatorKey).fetch(route).then(failureCode),
    ]));
    expect(refusals).toEqual([listing, single].flatMap(() => [
      {status: 401, code: "AUTHENTICATION_REQUIRED"},
      {status: 403, code: "AUTHORIZATION_DENIED"},
    ]));
    const readerKey = await issueApiKey(server, cookies, ["artifact:read"], "Reader key");
    expect((await new ApiClient(server, readerKey).fetch(listing)).status).toBe(200);

    // Another installation's project lives in the same file but is never disclosed.
    withDatabase((database) => database.prepare(`
      INSERT INTO projects (id, installation_id, name, created_at, archived_at)
      VALUES ('prj_foreign', 'another-installation', 'Foreign', ?, NULL)
    `).run(start));
    expect(await failureCode(await client.fetch("/api/v1/projects/prj_foreign/summary")))
      .toEqual({status: 404, code: "PROJECT_NOT_FOUND"});
    expect(await failureCode(await client.fetch("/api/v1/projects/prj_missing/summary")))
      .toEqual({status: 404, code: "PROJECT_NOT_FOUND"});
    expect((await summaries()).projects.map(({projectId}) => projectId)).not.toContain("prj_foreign");

    expect(await failureCode(await client.fetch(`/api/v1/projects/${"p".repeat(201)}/summary`)))
      .toEqual({status: 422, code: "INVALID_INPUT"});
    expect(await failureCode(await client.fetch(`${listing}?window=all`))).toEqual({status: 422, code: "INVALID_INPUT"});

    // The statement count is the same for one project and for thirty.
    const statements = () => withDatabase((database) => {
      let selects = 0;
      database.setAuthorizer((action) => {
        if (action === constants.SQLITE_SELECT) selects += 1;
        return constants.SQLITE_OK;
      });
      const facts = readProjectSummaryFacts(database, "local", {awaitingReviewSince: start, projectId: null});
      return {projects: facts.length, selects};
    });
    const few = statements();
    await Promise.all(Array.from({length: 29}, async (_, index) => {
      const projectId = await client.createProject(`Bulk ${index}`, randomUUID());
      if (index % 3 === 0) await publish(`Bulk report ${index}`, "account_required", projectId);
    }));
    const many = statements();
    expect(few.projects).toBe(1);
    expect(many.projects).toBe(30);
    expect(many.selects).toBe(few.selects);

    // A deployment whose persistence lacks the summary and view stores answers capability-unavailable.
    const databasePath = path.join(installation.dataDirectory, "artifact-server.db");
    const store = new SqliteArtifactRepository(databasePath, "local");
    const identities = new SqliteIdentityRepository(databasePath);
    const runtime = ManagedRuntime.make(createLocalApplicationLayer({
      apiToken: null,
      blobs: new LocalBlobStore(path.join(installation.dataDirectory, "blobs")),
      bootstrapAdministratorEmail: "administrator@example.test",
      clock: new SystemClock(),
      dispatches: store,
      externalApiBearerVerifier: null,
      externalMcpBearerVerifier: null,
      externalMcpOAuthVerifier: null,
      identityRepository: identities,
      ids: new SystemIdGenerator(),
      installationId: "local",
      interactiveIdentityProvider: null,
      localBootstrapCredential: null,
      protectBootstrapAdministrator: false,
      repository: store,
      staging: new LocalStagingStore(path.join(installation.dataDirectory, "staging")),
    }));
    try {
      const member: Principal = {
        authorizedByPrincipalId: null,
        capabilities: [],
        displayName: "Member",
        id: "member_reader",
        installationId: "local",
        kind: principalKinds.human,
        membershipRole: membershipRoles.administrator,
      };
      const failures = await runtime.runPromise(Effect.all([
        Effect.flip(ProjectStatusService.use((service) => service.listProjectSummaries({principal: member}))),
        Effect.flip(ProjectStatusService.use((service) =>
          service.readProjectSummary({principal: member, projectId: defaultProject}))),
        Effect.flip(ProjectStatusService.use((service) => service.recordVersionView({
          artifactId: "art_missing", browserSession: true, principal: member, projectId: defaultProject, versionId: "ver_missing",
        }))),
      ]));
      expect(failures.map((failure) => failure._tag)).toEqual(["CapabilityUnavailable", "CapabilityUnavailable", "CapabilityUnavailable"]);
    } finally {
      await runtime.dispose();
      identities.close();
      store.close();
    }
  }, 60_000);

  async function publish(
    name: string,
    accessSetting: "account_required" | "public_link" = "account_required",
    projectId = defaultProject,
  ): Promise<PublishResponse> {
    const result = await publishNew(server, installation, {
      accessSetting, content: `<!doctype html><title>${name}</title>`, idempotencyKey: randomUUID(), name, projectId,
    });
    expect(result.response.status).toBe(201);
    return result.body;
  }

  async function publishNext(previous: PublishResponse, content: string): Promise<PublishResponse> {
    clock.advance(1_000);
    const result = await publishVersion(server, installation, {
      artifactId: previous.artifact.id,
      content,
      expectedCurrentVersionId: previous.version.id,
      idempotencyKey: randomUUID(),
      projectId: previous.artifact.projectId,
    });
    expect(result.response.status).toBe(201);
    return result.body;
  }

  function browser(route: string, method = "GET", body?: Json): Promise<Response> {
    const headers = new Headers({
      Cookie: cookies.header,
      Origin: server.baseUrl,
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin",
    });
    const init: RequestInit = {headers, method};
    if (method !== "GET") {
      headers.set("X-CSRF-Token", cookies.csrf);
      headers.set("Idempotency-Key", randomUUID());
    }
    if (body !== undefined) {
      headers.set("Content-Type", "application/json");
      init.body = JSON.stringify(body);
    }
    return fetch(`${server.baseUrl}${route}`, init);
  }

  function recordView(published: PublishResponse, body: Json = {projectId: published.artifact.projectId}): Promise<Response> {
    return browser(`${versionRoute(published)}/views`, "POST", body);
  }

  async function browserThread(published: PublishResponse, body: string): Promise<string> {
    const response = await browser(
      `${versionRoute(published)}/comments?projectId=${published.artifact.projectId}`,
      "POST",
      {body, path: "index.html"},
    );
    expect(response.status).toBe(201);
    return threadSchema.parse(await response.json()).thread.id;
  }

  async function archiveArtifact(published: PublishResponse): Promise<void> {
    const response = await client.fetch(`/api/v1/artifacts/${published.artifact.id}/archive`, {
      body: JSON.stringify({projectId: published.artifact.projectId, expectedCurrentVersionId: published.version.id}),
      idempotencyKey: randomUUID(),
      method: "POST",
    });
    expect(response.status).toBe(200);
  }

  async function trash(published: PublishResponse): Promise<void> {
    const response = await fetch(
      `${server.baseUrl}/api/v1/artifacts/${published.artifact.id}?projectId=${published.artifact.projectId}`,
      {
        body: JSON.stringify({expectedCurrentVersionId: published.version.id}),
        headers: apiHeaders(installation, randomUUID()),
        method: "DELETE",
      },
    );
    expect(response.status).toBe(200);
  }

  async function summaries() {
    const response = await client.fetch("/api/v1/project-summaries");
    expect(response.status).toBe(200);
    return summariesSchema.parse(await response.json());
  }

  async function sessionPrincipalId(): Promise<string> {
    return sessionSchema.parse(await (await browser("/api/v1/session")).json()).principal.id;
  }

  async function admitMember(displayName: string, email: string): Promise<string> {
    const response = await browser("/api/v1/members", "POST", {displayName, email});
    expect(response.status).toBe(201);
    return z.object({member: z.object({id: z.string()})}).parse(await response.json()).member.id;
  }

  async function issueMemberKey(memberId: string): Promise<string> {
    const response = await browser("/api/v1/api-keys", "POST", {
      capabilities: ["artifact:read"], expiresAt: "2099-01-01T00:00:00.000Z", memberId, name: "Ada's key",
    });
    expect(response.status).toBe(201);
    return z.object({token: z.string()}).parse(await response.json()).token;
  }

  async function actions(published: PublishResponse): Promise<Json> {
    return z.json().parse(await (await client.fetch(
      `/api/v1/artifacts/${published.artifact.id}/actions?projectId=${published.artifact.projectId}`,
    )).json());
  }

  async function activity(): Promise<Json> {
    return z.json().parse(await (await client.fetch("/api/v1/insights/activity?window=all")).json());
  }

  function viewRows() {
    return viewRowsSchema.parse(withDatabase((database) => database.prepare(`
      SELECT * FROM version_views ORDER BY artifact_id, version_id, principal_id
    `).all()));
  }

  function withDatabase<Result>(operation: (database: DatabaseSync) => Result): Result {
    const database = new DatabaseSync(path.join(installation.dataDirectory, "artifact-server.db"));
    try {
      return operation(database);
    } finally {
      database.close();
    }
  }
});

function versionRoute(published: PublishResponse): string {
  return `/api/v1/artifacts/${published.artifact.id}/versions/${published.version.id}`;
}

async function failureCode(response: Response): Promise<{readonly code: string; readonly status: number}> {
  return {code: failureSchema.parse(await response.json()).error.code, status: response.status};
}

function byProject(read: z.infer<typeof summariesSchema>): Map<string, SummaryRow> {
  return new Map(read.projects.map((row) => [row.projectId, row]));
}

function pick(rows: Map<string, SummaryRow>, projectId: string) {
  const row = rows.get(projectId);
  return row === undefined ? undefined : {status: row.status, statusReasons: row.statusReasons};
}
