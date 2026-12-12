import {expect, test, type Page} from "@playwright/test";
import {z} from "zod";

import {publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {
  type BrowserFixture,
  chooseAnnotate,
  chooseOption,
  clickTopBarControl,
  localLogin,
  openDrawer,
  startBrowserFixture,
  stopBrowserFixture,
} from "./browser-fixture.js";
import {createReplyOverApi, createThreadOverApi, listThreadsOverApi} from "./comment-api.js";

/*
 * End-to-end journeys for file archive and project status (ARTSV-18.6,
 * archive-spec.md sections 4, 6.2, 8 and 10). Each starts from files
 * published on a real server, real SQLite and real disk, and moves between
 * the projects page, Files and Review the way the owner does:
 *
 * 1. archive from the projects page, Undo offered, hidden from Files until
 *    Show archived, read-only in Review, unarchived from the banner;
 * 2. a folder archived as one group, its files refusing a single unarchive,
 *    and unarchiving the folder returning exactly that group;
 * 3. Add files moving another project's file here with its versions, threads,
 *    replies and tags, both projects' figures following;
 * 4. a project walking through 待審閱, 正常, 需處理 and 已歸檔.
 *
 * The first journey also runs at 390 pixels, without sideways scroll.
 */

const projectId = "prj_default";

const summarySchema = z.object({
  projectId: z.string(),
  name: z.string(),
  status: z.string(),
  artifactCount: z.number(),
  versionCount: z.number(),
  openThreads: z.number(),
  archivedArtifacts: z.number(),
});
const summariesSchema = z.object({projects: z.array(summarySchema)});
const createdProjectSchema = z.object({project: z.object({id: z.string()})});
const createdFolderSchema = z.object({folder: z.object({id: z.string(), revision: z.number()})});
const artifactSchema = z.object({
  artifact: z.object({archive: z.unknown().optional(), projectId: z.string(), tags: z.array(z.string())}).loose(),
}).loose();
const versionsSchema = z.object({versions: z.array(z.object({version: z.object({id: z.string()}).loose()}).loose())}).loose();
const filesSchema = z.object({items: z.array(z.object({id: z.string(), name: z.string()}).loose())}).loose();

const viewports = [
  {height: 900, label: "desktop 1440", width: 1440},
  {height: 844, label: "narrow 390", width: 390},
] as const;

function html(heading: string): string {
  return `<!doctype html><html lang="en"><title>${heading}</title><body><main><h1>${heading}</h1>`
    + `<p id="first">The first claim.</p><p id="second">The second claim.</p></main></body></html>`;
}

async function publish(fixture: BrowserFixture, name: string, key: string, project = projectId): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: html(name),
    idempotencyKey: `${key}-0123456789`,
    name,
    path: "index.html",
    projectId: project,
  })).body;
}

/** A JSON request body; every body here is built from literals in this file. */
type RequestBody = Readonly<Record<string, z.infer<ReturnType<typeof z.json>>>>;

async function call(fixture: BrowserFixture, route: string, key: string, method = "GET", body?: RequestBody): Promise<Response> {
  const init: RequestInit = {headers: apiHeaders(fixture.installation, `key-0123456789-${key}`), method};
  if (body !== undefined) init.body = JSON.stringify(body);
  return fetch(`${fixture.server.baseUrl}${route}`, init);
}

async function createProject(fixture: BrowserFixture, name: string, key: string): Promise<string> {
  const response = await call(fixture, "/api/v1/projects", key, "POST", {name});
  expect(response.status).toBe(201);
  return createdProjectSchema.parse(await response.json()).project.id;
}

async function readSummary(fixture: BrowserFixture, project: string): Promise<z.infer<typeof summarySchema>> {
  const response = await call(fixture, "/api/v1/project-summaries", `summaries-${crypto.randomUUID()}`);
  expect(response.status).toBe(200);
  const found = summariesSchema.parse(await response.json()).projects.find((summary) => summary.projectId === project);
  if (found === undefined) throw new Error(`No summary for ${project}.`);
  return found;
}

async function archivedOnServer(fixture: BrowserFixture, published: PublishResponse, project = projectId): Promise<boolean> {
  const response = await call(fixture, `/api/v1/artifacts/${published.artifact.id}?projectId=${project}`, `read-${crypto.randomUUID()}`);
  expect(response.status).toBe(200);
  const {archive: mark} = artifactSchema.parse(await response.json()).artifact;
  return mark !== undefined && mark !== null;
}

function artifactFrame(page: Page) {
  return page.frameLocator(".as-artifact-frame").frameLocator("iframe");
}

async function openReview(page: Page, published: PublishResponse, heading: string): Promise<void> {
  const url = new URL(published.links.review);
  url.searchParams.delete("view");
  await page.goto(url.href);
  await expect(artifactFrame(page).getByRole("heading", {level: 1, name: heading})).toBeVisible();
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const scroller = page.locator(".as-page__scroll");
  if (await scroller.count() > 0) {
    expect(await scroller.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
}

function projectFiles(page: Page) {
  return page.getByRole("region", {name: "Files"});
}

function projectFileRow(page: Page, name: string) {
  return projectFiles(page).getByRole("row").filter({hasText: name});
}

function filesRow(page: Page, name: string) {
  return page.locator("tbody tr").filter({hasText: name});
}

function statusFigure(page: Page, label: string) {
  return page.locator('dl[aria-label="Status"] > div')
    .filter({has: page.getByRole("term").filter({hasText: new RegExp(`^${label}$`, "u")})})
    .getByRole("definition");
}

function projectRow(page: Page, name: string) {
  return page.getByRole("navigation", {name: "Projects", exact: true}).getByRole("listitem")
    .filter({has: page.getByRole("link", {name: new RegExp(`^${name}`, "u")})});
}

async function openProjectsPage(page: Page, fixture: BrowserFixture, project = projectId): Promise<void> {
  await page.goto(`${fixture.server.baseUrl}/review/projects?project=${project}`);
  await expect(page.locator(".as-projects__figures")).toBeVisible();
}

test.describe("ARTSV-18.6 archive and project status journeys", () => {
  let fixture: BrowserFixture;

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  for (const viewport of viewports) {
    test(`ARV-008-B ARV-001-B: journey 1, archive from the projects page with Undo offered, hidden from Files until Show archived, read-only in Review, and unarchived from the banner back into every list (${viewport.label})`, async ({browser}) => {
      fixture = await startBrowserFixture(browser, {viewport: {height: viewport.height, width: viewport.width}});
      await localLogin(fixture);
      const {page, server} = fixture;
      const narrow = viewport.width <= 600;
      const report = await publish(fixture, "Quarterly report", "journey-one-report");
      await publish(fixture, "Working notes", "journey-one-notes");

      // The projects page: select Quarterly report and archive it.
      await openProjectsPage(page, fixture);
      await expect(statusFigure(page, "Archived files")).toHaveText("0");
      await projectFiles(page).getByRole("checkbox", {name: "Select Quarterly report"}).check();
      await projectFiles(page).getByRole("toolbar", {name: "Selected files"}).getByRole("button", {name: "Archive", exact: true}).click();
      const notice = projectFiles(page).getByRole("status").filter({hasText: "Archived 1 file."});
      await expect(notice).toBeVisible();
      await expect(notice.getByRole("button", {name: "Undo"})).toBeVisible();
      await expect(projectFileRow(page, "Quarterly report")).toHaveCount(0);
      await expect(projectFileRow(page, "Working notes")).toBeVisible();
      await expect(statusFigure(page, "Archived files")).toHaveText("1");
      if (narrow) await expectNoSidewaysScroll(page);
      expect(await archivedOnServer(fixture, report)).toBe(true);

      // Files hides it by default and shows it, marked Archived, with Show archived.
      await page.goto(`${server.baseUrl}/review/files?project=${projectId}`);
      await expect(filesRow(page, "Working notes")).toBeVisible();
      await expect(filesRow(page, "Quarterly report")).toHaveCount(0);
      // A phone keeps the advanced filters behind one toggle.
      if (narrow) await page.getByRole("button", {name: /^Filters/u}).click();
      await page.getByRole("group", {name: "Archived files"}).getByRole("button", {name: "Show archived"}).click();
      await expect(page).toHaveURL(/archived=include/u);
      await expect(filesRow(page, "Quarterly report").getByText("Archived", {exact: true})).toBeVisible();
      await expect(filesRow(page, "Working notes").getByText("Archived", {exact: true})).toHaveCount(0);
      if (narrow) await expectNoSidewaysScroll(page);

      // Review opens it read-only: the banner, no Annotate, no comment composer, no Send to agent.
      await filesRow(page, "Quarterly report").getByRole("link", {name: "Quarterly report"}).click();
      await expect(artifactFrame(page).getByRole("heading", {level: 1, name: "Quarterly report"})).toBeVisible();
      const banner = page.locator(".as-archive-banner");
      await expect(banner).toContainText("This file is archived and can only be read.");
      await expect(page.locator(".as-app")).toHaveAttribute("data-review-mode", "reading");
      await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveCount(0);
      await expect(page.getByRole("button", {name: "Send to agent", exact: true})).toHaveCount(0);
      await openDrawer(page, "comments");
      const comments = page.locator("#review-comments-drawer");
      await expect(comments.getByText("Comments are read-only for this account, an archived file or an archived project.")).toBeVisible();
      await expect(comments.locator("textarea")).toHaveCount(0);
      if (narrow) await expectNoSidewaysScroll(page);
      // On a phone the open drawer covers the banner; close it first.
      await comments.getByRole("button", {name: "Close comments", exact: true}).click();

      // Unarchive from the banner: the ordinary Review comes back.
      await banner.getByRole("button", {name: "Unarchive", exact: true}).click();
      await expect(banner).toHaveCount(0);
      expect(await archivedOnServer(fixture, report)).toBe(false);
      if (!narrow) {
        await expect(page.getByRole("button", {name: "Send to agent", exact: true})).toBeVisible();
        await chooseAnnotate(page);
      }

      // Every list has it back: Files by default, and the projects page with no archived file counted.
      await page.goto(`${server.baseUrl}/review/files?project=${projectId}`);
      if (narrow) await page.getByRole("button", {name: /^Filters/u}).click();
      await expect(page.getByRole("button", {name: "Show archived"})).toHaveAttribute("aria-pressed", "false");
      await expect(filesRow(page, "Quarterly report")).toBeVisible();
      await expect(filesRow(page, "Quarterly report").getByText("Archived", {exact: true})).toHaveCount(0);
      await openProjectsPage(page, fixture);
      await expect(projectFileRow(page, "Quarterly report")).toBeVisible();
      await expect(statusFigure(page, "Archived files")).toHaveText("0");
      if (narrow) {
        await expectNoSidewaysScroll(page);
        // The top bar's trailing controls still work at this width (More menu).
        await clickTopBarControl(page, "button", "Use light theme");
        await expect(page.locator("html")).toHaveAttribute("data-review-theme", "dawn");
        await expectNoSidewaysScroll(page);
      }
    });
  }

  test("ARV-003-B ARV-008-B: journey 2, a folder archived as one group hides its files everywhere, a file in it cannot be unarchived alone, and unarchiving the folder returns exactly that group", async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
    const {page, server} = fixture;
    const first = await publish(fixture, "Finished first", "journey-two-first");
    const second = await publish(fixture, "Finished second", "journey-two-second");
    const loose = await publish(fixture, "Shelved alone", "journey-two-loose");
    await publish(fixture, "Still active", "journey-two-active");

    // A folder holding three files; one of them is archived on its own first.
    const folderResponse = await call(fixture, `/api/v1/projects/${projectId}/folders`, "journey-two-folder", "POST", {name: "Finished"});
    expect(folderResponse.status).toBe(201);
    const {folder} = createdFolderSchema.parse(await folderResponse.json());
    const placed = await call(fixture, "/api/v1/batch", "journey-two-place", "POST", {
      operation: "move", idempotencyKey: "journey-two-place-0123456789", params: {toFolderId: folder.id},
      items: [first, second, loose].map((published) => ({
        kind: "artifact", projectId, artifactId: published.artifact.id, expectedCurrentVersionId: published.version.id,
      })),
    });
    expect(placed.status).toBe(200);
    const alone = await call(fixture, `/api/v1/artifacts/${loose.artifact.id}/archive`, "journey-two-alone", "POST", {
      projectId, expectedCurrentVersionId: loose.version.id,
    });
    expect(alone.status).toBe(200);

    // The folder is archived as one group (over HTTP, as an agent or the CLI would; UXR-039 covers the Files page entry).
    const folderRevision = async (key: string): Promise<number> => {
      const read = await call(fixture, `/api/v1/projects/${projectId}/folders/${folder.id}`, key);
      const {breadcrumbs} = z.object({breadcrumbs: z.array(z.object({id: z.string(), revision: z.number()}).loose())}).loose().parse(await read.json());
      const found = breadcrumbs.find(({id}) => id === folder.id);
      if (found === undefined) throw new Error("The folder is missing from its own breadcrumbs.");
      return found.revision;
    };
    const revision = await folderRevision("journey-two-folder-read");
    const archived = await call(fixture, `/api/v1/projects/${projectId}/folders/${folder.id}/archive`, "journey-two-archive", "POST", {
      expectedRevision: revision,
    });
    expect(archived.status).toBe(200);
    expect(await archived.json()).toMatchObject({changed: true, artifactCount: 2});

    // The projects page and Files list only the active file; Show archived lists the group and the separately archived file.
    await openProjectsPage(page, fixture);
    await expect(projectFileRow(page, "Still active")).toBeVisible();
    for (const name of ["Finished first", "Finished second", "Shelved alone"]) {
      // eslint-disable-next-line no-await-in-loop
      await expect(projectFileRow(page, name)).toHaveCount(0);
    }
    await expect(statusFigure(page, "Archived files")).toHaveText("3");
    await page.goto(`${server.baseUrl}/review/files?project=${projectId}&archived=only`);
    await expect(page.locator("tbody tr")).toHaveCount(3);
    for (const name of ["Finished first", "Finished second", "Shelved alone"]) {
      // eslint-disable-next-line no-await-in-loop
      await expect(filesRow(page, name).getByText("Archived", {exact: true})).toBeVisible();
    }

    // A file of the group opens read-only, and unarchiving it alone is refused in plain words: unarchive the folder first.
    await openReview(page, first, "Finished first");
    const banner = page.locator(".as-archive-banner");
    await expect(banner).toContainText("This file is archived and can only be read.");
    await banner.getByRole("button", {name: "Unarchive", exact: true}).click();
    await expect(banner.getByRole("alert")).toHaveText("It sits in an archived folder. Unarchive the folder first.");
    await expect(banner).toBeVisible();
    expect(await archivedOnServer(fixture, first)).toBe(true);

    // Unarchiving the folder returns exactly its group; the separately archived file stays archived.
    const current = await folderRevision("journey-two-folder-read-again");
    const unarchived = await call(fixture, `/api/v1/projects/${projectId}/folders/${folder.id}/unarchive`, "journey-two-unarchive", "POST", {
      expectedRevision: current,
    });
    expect(unarchived.status).toBe(200);
    expect(await unarchived.json()).toMatchObject({changed: true, artifactCount: 2});
    await page.reload();
    await expect(artifactFrame(page).getByRole("heading", {level: 1, name: "Finished first"})).toBeVisible();
    await expect(page.locator(".as-archive-banner")).toHaveCount(0);
    expect(await archivedOnServer(fixture, second)).toBe(false);
    expect(await archivedOnServer(fixture, loose)).toBe(true);

    await openProjectsPage(page, fixture);
    await expect(projectFileRow(page, "Finished first")).toBeVisible();
    await expect(projectFileRow(page, "Finished second")).toBeVisible();
    await expect(projectFileRow(page, "Shelved alone")).toHaveCount(0);
    await expect(statusFigure(page, "Archived files")).toHaveText("1");
    await page.goto(`${server.baseUrl}/review/files?project=${projectId}`);
    await expect(filesRow(page, "Finished first")).toBeVisible();
    await expect(filesRow(page, "Shelved alone")).toHaveCount(0);
  });

  test("FLD-004-B PST-004-B: journey 3, Add files moves another project's file here with its versions, threads, replies and tags, the source no longer has it, and both projects' figures follow", async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
    const {page} = fixture;
    await publish(fixture, "Home report", "journey-three-home");
    const beta = await createProject(fixture, "Beta", "journey-three-beta");
    const incoming = await publish(fixture, "Incoming report", "journey-three-incoming", beta);
    const incomingTwo = (await publishVersion(fixture.server, fixture.installation, {
      artifactId: incoming.artifact.id,
      content: html("Incoming report two"),
      expectedCurrentVersionId: incoming.version.id,
      idempotencyKey: "journey-three-incoming-two-0123456789",
      path: "index.html",
      projectId: beta,
    })).body;
    const tagged = await call(fixture, `/api/v1/artifacts/${incoming.artifact.id}/tags?projectId=${beta}`, "journey-three-tags", "PATCH", {
      expectedCurrentVersionId: incomingTwo.version.id, tags: ["finance"],
    });
    expect(tagged.status).toBe(200);
    const thread = await createThreadOverApi(fixture, {
      artifactId: incoming.artifact.id, body: "Check the second table.", idempotencyKey: "journey-three-thread-0123456789",
      projectId: beta, versionId: incomingTwo.version.id,
    });
    await createReplyOverApi(fixture, {
      artifactId: incoming.artifact.id, body: "The totals now add up.", idempotencyKey: "journey-three-reply-0123456789",
      projectId: beta, threadId: thread.id,
    });
    const defaultBefore = await readSummary(fixture, projectId);
    const betaBefore = await readSummary(fixture, beta);
    expect(betaBefore).toMatchObject({artifactCount: 1, versionCount: 2, openThreads: 1});

    // From the default project's page: Add files, choose Beta, move Incoming report here.
    await openProjectsPage(page, fixture);
    await expect(statusFigure(page, "Artifacts / versions")).toHaveText(`${defaultBefore.artifactCount} / ${defaultBefore.versionCount}`);
    await projectFiles(page).getByRole("button", {name: /Add files/u}).click();
    const add = page.getByRole("dialog", {name: "Add files"});
    await chooseOption(add.getByRole("combobox", {name: "Source project"}), {label: "Beta"});
    await add.getByRole("checkbox", {name: "Incoming report"}).check();
    await add.getByRole("button", {name: "Move here"}).click();
    await expect(projectFiles(page).getByRole("status")).toContainText("Added 1 file to this project.");
    await expect(projectFileRow(page, "Incoming report")).toBeVisible();

    // Its versions, thread with its reply, and tags came with it; Beta no longer has it.
    const moved = artifactSchema.parse(await (await call(fixture, `/api/v1/artifacts/${incoming.artifact.id}?projectId=${projectId}`, "journey-three-read")).json());
    expect(moved.artifact).toMatchObject({projectId, tags: ["finance"]});
    const versions = versionsSchema.parse(await (await call(fixture, `/api/v1/artifacts/${incoming.artifact.id}/versions?projectId=${projectId}`, "journey-three-versions")).json());
    expect(versions.versions.map(({version}) => version.id).toSorted()).toEqual([incoming.version.id, incomingTwo.version.id].toSorted());
    expect((await listThreadsOverApi(fixture, incoming.artifact.id, projectId)).map(({body, id, replyCount, state}) => ({body, id, replyCount, state})))
      .toEqual([{body: "Check the second table.", id: thread.id, replyCount: 1, state: "open"}]);
    const betaFiles = filesSchema.parse(await (await call(fixture, `/api/v1/files?projectId=${beta}`, "journey-three-beta-files")).json());
    expect(betaFiles.items).toEqual([]);
    expect((await call(fixture, `/api/v1/artifacts/${incoming.artifact.id}/versions?projectId=${beta}`, "journey-three-beta-read")).status).toBe(404);

    // Both projects' figures follow, equal to the summaries.
    const defaultAfter = await readSummary(fixture, projectId);
    const betaAfter = await readSummary(fixture, beta);
    expect(defaultAfter).toMatchObject({
      artifactCount: defaultBefore.artifactCount + 1, versionCount: defaultBefore.versionCount + 2, openThreads: defaultBefore.openThreads + 1,
    });
    expect(betaAfter).toMatchObject({artifactCount: 0, versionCount: 0, openThreads: 0});
    await expect(statusFigure(page, "Artifacts / versions")).toHaveText(`${defaultAfter.artifactCount} / ${defaultAfter.versionCount}`);
    await expect(statusFigure(page, "Open threads")).toHaveText(String(defaultAfter.openThreads));
    await projectRow(page, "Beta").getByRole("link").click();
    await expect(page.getByRole("heading", {level: 2, name: "Beta"})).toBeVisible();
    await expect(statusFigure(page, "Artifacts / versions")).toHaveText("0 / 0");
    await expect(statusFigure(page, "Open threads")).toHaveText("0");
    await expect(projectFileRow(page, "Incoming report")).toHaveCount(0);

    // In Review, the moved file shows its thread and the reply.
    await openProjectsPage(page, fixture);
    await projectFileRow(page, "Incoming report").getByRole("link", {name: "Incoming report"}).click();
    await expect(artifactFrame(page).getByRole("heading", {level: 1, name: "Incoming report two"})).toBeVisible();
    await openDrawer(page, "comments");
    const article = page.locator("#review-comments-drawer").getByRole("article").filter({hasText: "Check the second table."});
    await expect(article).toBeVisible();
    await expect(article).toContainText("The totals now add up.");
  });

  test("PST-002-B PST-004-B: journey 4, a project is awaiting review after a new version, normal once a member opens it, needs attention with an open thread, normal again once resolved, and archived when the project is archived", async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
    const {page, server} = fixture;
    const board = await createProject(fixture, "Status board", "journey-four-project");
    const memo = await publish(fixture, "Status memo", "journey-four-memo", board);
    const status = projectRow(page, "Status board").locator(".as-projects__status");
    const expectStatus = async (expected: string, word: string) => {
      await expect.poll(async () => (await readSummary(fixture, board)).status).toBe(expected);
      await openProjectsPage(page, fixture, board);
      await expect(status).toHaveText(word);
    };

    // A new version nobody has opened or commented on: Awaiting review.
    await expectStatus("awaiting_review", "Awaiting review");

    // A member opens it in Review: Normal.
    await openReview(page, memo, "Status memo");
    await expectStatus("normal", "Normal");

    // A second version: Awaiting review again.
    const memoTwo = (await publishVersion(fixture.server, fixture.installation, {
      artifactId: memo.artifact.id,
      content: html("Status memo two"),
      expectedCurrentVersionId: memo.version.id,
      idempotencyKey: "journey-four-memo-two-0123456789",
      path: "index.html",
      projectId: board,
    })).body;
    await expectStatus("awaiting_review", "Awaiting review");

    // The member comments on it in Annotate: the open thread puts the project in Needs attention.
    await openReview(page, memoTwo, "Status memo two");
    await chooseAnnotate(page);
    await artifactFrame(page).locator("#first").click();
    const composer = page.frameLocator(".as-artifact-frame").getByPlaceholder("Add a comment...");
    await composer.fill("The first claim needs a source.");
    await page.frameLocator(".as-artifact-frame").getByRole("button", {name: "Save", exact: true}).click();
    const commentsDrawer = page.locator("#review-comments-drawer");
    await expect(commentsDrawer.getByRole("article").filter({hasText: "The first claim needs a source."})).toBeVisible();
    await expectStatus("needs_attention", "Needs attention");

    // Resolving the thread returns it to Normal.
    await openReview(page, memoTwo, "Status memo two");
    await openDrawer(page, "comments");
    const thread = commentsDrawer.getByRole("article").filter({hasText: "The first claim needs a source."});
    await thread.focus();
    await thread.getByRole("button", {name: "Resolve", exact: true}).click();
    // The board lists every thread under All (UXR-043): the resolved one stays, offering Reopen.
    await expect(thread.getByRole("button", {name: "Reopen", exact: true})).toBeVisible();
    await expectStatus("normal", "Normal");

    // Archiving the project from its settings: Archived.
    await openProjectsPage(page, fixture, board);
    await page.getByRole("navigation", {name: "Project actions"}).getByRole("link", {name: "Project settings"}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/settings/projects/${board}`);
    await page.getByRole("button", {name: "Archive project"}).click();
    await expect(page.getByText("Archived Status board.", {exact: false})).toBeVisible();
    await expectStatus("archived", "Archived");
  });
});
