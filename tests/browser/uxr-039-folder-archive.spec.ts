import path from "node:path";
import {DatabaseSync} from "node:sqlite";

import {expect, test, type Browser, type Page} from "@playwright/test";
import {z} from "zod";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew, type PublishResponse} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {englishContext, localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * Folder archive and unarchive from the Files page's folder tree (UXR-039,
 * review-refinements-spec.md §23, archive-spec.md §4.2 and §10). Every case
 * runs against a real server, real SQLite and real disk: the menu acts at
 * once, the bottom notice offers Undo (復原) which runs the reverse, refusals
 * read in plain words, and the menu is absent without management or without
 * the archive capability.
 */

const projectId = "prj_default";
const createdFolderSchema = z.object({folder: z.object({id: z.string(), revision: z.number()})});
const folderPageSchema = z.object({
  folders: z.array(z.object({id: z.string(), archive: z.unknown().optional()}).loose()),
}).loose();
const sessionBodySchema = z.object({capabilities: z.object({}).loose(), principal: z.object({}).loose()}).loose();
type SessionBody = z.infer<typeof sessionBodySchema>;

async function publish(fixture: BrowserFixture, name: string, key: string): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1></html>`,
    idempotencyKey: `${key}-0123456789`,
    name,
    projectId,
  })).body;
}

async function createFolder(fixture: BrowserFixture, name: string, key: string, parentFolderId: string | null = null) {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/projects/${projectId}/folders`, {
    body: JSON.stringify({name, parentFolderId}),
    headers: apiHeaders(fixture.installation, `key-0123456789-${key}`),
    method: "POST",
  });
  expect(response.status).toBe(201);
  return createdFolderSchema.parse(await response.json()).folder;
}

async function place(fixture: BrowserFixture, files: readonly PublishResponse[], folderId: string, key: string): Promise<void> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/batch`, {
    body: JSON.stringify({
      operation: "move", idempotencyKey: `${key}-0123456789`, params: {toFolderId: folderId},
      items: files.map((file) => ({
        kind: "artifact", projectId, artifactId: file.artifact.id, expectedCurrentVersionId: file.version.id,
      })),
    }),
    headers: apiHeaders(fixture.installation, `key-0123456789-${key}`),
    method: "POST",
  });
  expect(response.status).toBe(200);
}

/** Whether the server holds the folder archived, read from its parent's listing with archived folders included. */
async function folderArchived(fixture: BrowserFixture, folderId: string, parentFolderId: string | null = null): Promise<boolean> {
  const response = await fetch(
    `${fixture.server.baseUrl}/api/v1/projects/${projectId}/folders/${parentFolderId ?? "root"}?foldersOnly=true&archived=include`,
    {headers: apiHeaders(fixture.installation, `key-0123456789-read-${crypto.randomUUID()}`)},
  );
  expect(response.status).toBe(200);
  const found = folderPageSchema.parse(await response.json()).folders.find(({id}) => id === folderId);
  if (found === undefined) throw new Error(`Folder ${folderId} is missing.`);
  return found.archive !== undefined && found.archive !== null;
}

function tree(page: Page) {
  return page.locator("#files-folder-tree");
}

function notice(page: Page) {
  return page.locator('[data-slot="undo-notice"]');
}

async function chooseFolderAction(page: Page, folder: string, action: string): Promise<void> {
  await tree(page).getByRole("button", {name: new RegExp(`^(?:Actions for folder ${folder}|資料夾「${folder}」的操作)$`, "u")}).click();
  await page.getByRole("button", {name: action, exact: true}).click();
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.locator(".as-page__scroll").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
}

/** A second context on the same server whose session reads differently. */
async function contextWithSession(browser: Browser, fixture: BrowserFixture, change: (body: SessionBody) => SessionBody) {
  const context = await englishContext(browser, {viewport: {height: 900, width: 1440}});
  await context.addCookies(await fixture.context.cookies());
  await context.route("**/api/v1/session", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) {
      await route.fulfill({response});
      return;
    }
    await route.fulfill({response, json: change(sessionBodySchema.parse(await response.json()))});
  });
  return context;
}

test.describe("UXR-039 folder archive on the Files page", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-039-B: a folder archives from its tree menu at once with Undo, Undo unarchives it, Show archived lists it marked Archived with Unarchive folder and Undo, and Chinese reads 歸檔資料夾, 解除歸檔 and 復原", async ({browser}) => {
    const {page, server} = fixture;
    const first = await publish(fixture, "Finished first", "uxr-039-first");
    const second = await publish(fixture, "Finished second", "uxr-039-second");
    await publish(fixture, "Still active", "uxr-039-active");
    const folder = await createFolder(fixture, "Finished", "uxr-039-folder");
    await place(fixture, [first, second], folder.id, "uxr-039-place");

    await page.goto(`${server.baseUrl}/review/files?project=${projectId}`);
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await expect(tree(page).getByRole("button", {name: "Finished", exact: true})).toBeVisible();

    // Archive folder acts at once: the folder and its files leave the default lists, and the bottom notice offers Undo.
    await chooseFolderAction(page, "Finished", "Archive folder");
    await expect(notice(page)).toContainText("Archived folder “Finished” and everything in it.");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(tree(page).getByRole("button", {name: "Finished", exact: true})).toHaveCount(0);
    expect(await folderArchived(fixture, folder.id)).toBe(true);

    // Undo runs the reverse: the folder and both files come back.
    await notice(page).getByRole("button", {name: "Undo"}).click();
    await expect(notice(page)).toContainText("Unarchived folder “Finished”.");
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await expect(tree(page).getByRole("button", {name: "Finished", exact: true})).toBeVisible();
    expect(await folderArchived(fixture, folder.id)).toBe(false);

    // Archive it again; with Show archived the folder is listed, marked Archived, and its menu offers Unarchive folder.
    await chooseFolderAction(page, "Finished", "Archive folder");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByRole("button", {name: "Show archived"}).click();
    const archivedNode = tree(page).getByRole("button", {name: /^Finished/u});
    await expect(archivedNode.getByText("Archived", {exact: true})).toBeVisible();
    await chooseFolderAction(page, "Finished", "Unarchive folder");
    await expect(notice(page)).toContainText("Unarchived folder “Finished”.");
    await expect(archivedNode.getByText("Archived", {exact: true})).toHaveCount(0);
    expect(await folderArchived(fixture, folder.id)).toBe(false);
    await notice(page).getByRole("button", {name: "Undo"}).click();
    await expect(notice(page)).toContainText("Archived folder “Finished” and everything in it.");
    await expect(archivedNode.getByText("Archived", {exact: true})).toBeVisible();
    expect(await folderArchived(fixture, folder.id)).toBe(true);

    // Traditional Chinese at 1440 and 390 pixels: 解除歸檔 and 歸檔資料夾 act, the notice offers 復原, and nothing scrolls sideways.
    for (const width of [1440, 390]) {
      // eslint-disable-next-line no-await-in-loop
      const context = await browser.newContext({viewport: {height: 900, width}});
      try {
        // eslint-disable-next-line no-await-in-loop
        await context.addCookies(await fixture.context.cookies());
        // eslint-disable-next-line no-await-in-loop
        const zh = await context.newPage();
        // eslint-disable-next-line no-await-in-loop
        await zh.goto(`${server.baseUrl}/review/files?project=${projectId}&archived=include`);
        if (width === 390) {
          // eslint-disable-next-line no-await-in-loop
          await zh.getByRole("button", {name: "資料夾", exact: true}).click();
        }
        // eslint-disable-next-line no-await-in-loop
        await expect(tree(zh).getByRole("button", {name: /^Finished/u}).getByText("已歸檔", {exact: true})).toBeVisible();
        // eslint-disable-next-line no-await-in-loop
        await chooseFolderAction(zh, "Finished", "解除歸檔");
        // eslint-disable-next-line no-await-in-loop
        await expect(notice(zh)).toContainText("已解除資料夾「Finished」的歸檔。");
        // eslint-disable-next-line no-await-in-loop
        await expectNoSidewaysScroll(zh);
        // eslint-disable-next-line no-await-in-loop
        await notice(zh).getByRole("button", {name: "復原"}).click();
        // eslint-disable-next-line no-await-in-loop
        await expect(notice(zh)).toContainText("已將資料夾「Finished」和裡面的檔案歸檔。");
        // eslint-disable-next-line no-await-in-loop
        expect(await folderArchived(fixture, folder.id)).toBe(true);
        // eslint-disable-next-line no-await-in-loop
        await chooseFolderAction(zh, "Finished", "解除歸檔");
        // eslint-disable-next-line no-await-in-loop
        await expect(notice(zh)).toContainText("已解除資料夾「Finished」的歸檔。");
        // eslint-disable-next-line no-await-in-loop
        await chooseFolderAction(zh, "Finished", "歸檔資料夾");
        // eslint-disable-next-line no-await-in-loop
        await expect(notice(zh)).toContainText("已將資料夾「Finished」和裡面的檔案歸檔。");
        // eslint-disable-next-line no-await-in-loop
        await expect(notice(zh).getByRole("button", {name: "復原"})).toBeVisible();
        // eslint-disable-next-line no-await-in-loop
        await expectNoSidewaysScroll(zh);
      } finally {
        // eslint-disable-next-line no-await-in-loop
        await context.close();
      }
    }
    expect(await folderArchived(fixture, folder.id)).toBe(true);
  });

  test("UXR-039-F: archiving a folder with a dispatch-held file, one over 10,000 files, and unarchiving one below an archived folder each say why in plain words and change nothing; without management or the capability no folder menu appears; 390 pixels never scroll sideways", async ({browser}) => {
    const {page, server} = fixture;

    // Held: a queued dispatch holds a thread on a file in this folder.
    const held = await publish(fixture, "Held report", "uxr-039-held");
    const heldFolder = await createFolder(fixture, "Held", "uxr-039-held-folder");
    await place(fixture, [held], heldFolder.id, "uxr-039-held-place");
    const thread = await createThreadOverApi(fixture, {
      artifactId: held.artifact.id, body: "Agent, look.", idempotencyKey: "uxr-039-thread-0123456789", versionId: held.version.id,
    });
    const cookies = await signInAdministrator(server, fixture.installation);
    const token = await issueApiKey(server, cookies, ["agent:connect"], "UXR-039 bridge key");
    const agent = await new ApiClient(server, token).registerAgent({
      agentSessionId: "uxr-039-session", connectionKey: "uxr-039-connection-key", displayName: "Helper", workingDirectory: "/work/helper",
    });
    const dispatched = await fetch(`${server.baseUrl}/api/v1/agent-dispatches`, {
      body: JSON.stringify({agentId: agent.id, projectId, threadIds: [thread.id]}),
      headers: apiHeaders(fixture.installation, "key-0123456789-uxr-039-dispatch"),
      method: "POST",
    });
    expect(dispatched.status).toBe(201);

    // Nested: Inner sits in Outer, and Outer is archived with it as one group.
    const outer = await createFolder(fixture, "Outer", "uxr-039-outer");
    const inner = await createFolder(fixture, "Inner", "uxr-039-inner", outer.id);
    const archivedOuter = await fetch(`${server.baseUrl}/api/v1/projects/${projectId}/folders/${outer.id}/archive`, {
      body: JSON.stringify({expectedRevision: outer.revision}),
      headers: apiHeaders(fixture.installation, "key-0123456789-uxr-039-outer-archive"),
      method: "POST",
    });
    expect(archivedOuter.status).toBe(200);

    // Bulk: a folder holding more than 10,000 files, seeded straight into the server's SQLite file as the ARV-003 surface test does.
    const bulk = await createFolder(fixture, "Bulk", "uxr-039-bulk");
    const database = new DatabaseSync(path.join(fixture.installation.dataDirectory, "artifact-server.db"));
    try {
      database.prepare(`
        WITH RECURSIVE bulk(position) AS (SELECT 1 UNION ALL SELECT position + 1 FROM bulk WHERE position < 10001)
        INSERT INTO artifacts (id, project_id, name, search_name, access_setting, created_at, folder_id)
        SELECT 'bulk_' || position, ?, 'Bulk', 'bulk', 'account_required', '2026-11-24T00:00:00.000Z', ?
        FROM bulk
      `).run(projectId, bulk.id);
    } finally {
      database.close();
    }

    await page.goto(`${server.baseUrl}/review/files?project=${projectId}&archived=include`);
    await expect(tree(page).getByRole("button", {name: "Held", exact: true})).toBeVisible();

    // A dispatch-held file blocks the folder's archive, in plain words; nothing changes.
    await chooseFolderAction(page, "Held", "Archive folder");
    await expect(notice(page)).toContainText("An agent is working on comments in this folder. Archive it once the dispatch finishes or is marked failed.");
    await expect(notice(page).getByRole("button", {name: "Undo"})).toHaveCount(0);
    expect(await folderArchived(fixture, heldFolder.id)).toBe(false);

    // More than 10,000 files is too many to archive at once.
    await chooseFolderAction(page, "Bulk", "Archive folder");
    await expect(notice(page)).toContainText("This folder holds more than 10,000 files, too many to archive at once.");
    await expect(notice(page).getByRole("button", {name: "Undo"})).toHaveCount(0);
    expect(await folderArchived(fixture, bulk.id)).toBe(false);

    // A folder below an archived folder cannot be unarchived on its own.
    await tree(page).getByRole("button", {name: "Show folders in Outer"}).click();
    await expect(tree(page).getByRole("button", {name: /^Inner/u}).getByText("Archived", {exact: true})).toBeVisible();
    await chooseFolderAction(page, "Inner", "Unarchive folder");
    await expect(notice(page)).toContainText("A folder above this one is archived. Unarchive that folder instead.");
    await expect(notice(page).getByRole("button", {name: "Undo"})).toHaveCount(0);
    expect(await folderArchived(fixture, inner.id, outer.id)).toBe(true);

    // The same three refusals in Traditional Chinese, at 390 pixels, without a sideways scroll.
    const zhContext = await browser.newContext({viewport: {height: 844, width: 390}});
    try {
      await zhContext.addCookies(await fixture.context.cookies());
      const zh = await zhContext.newPage();
      await zh.goto(`${server.baseUrl}/review/files?project=${projectId}&archived=include`);
      await zh.getByRole("button", {name: "資料夾", exact: true}).click();
      await chooseFolderAction(zh, "Held", "歸檔資料夾");
      await expect(notice(zh)).toContainText("這個資料夾裡有檔案的留言正在派工給 Agent。等派工完成或標為失敗後再歸檔。");
      await chooseFolderAction(zh, "Bulk", "歸檔資料夾");
      await expect(notice(zh)).toContainText("這個資料夾裡超過 10,000 個檔案，無法一次歸檔。");
      await tree(zh).getByRole("button", {name: "顯示「Outer」裡的資料夾"}).click();
      await chooseFolderAction(zh, "Inner", "解除歸檔");
      await expect(notice(zh)).toContainText("上層資料夾已歸檔，請改為解除上層資料夾的歸檔。");
      await expectNoSidewaysScroll(zh);
    } finally {
      await zhContext.close();
    }
    expect(await folderArchived(fixture, heldFolder.id)).toBe(false);
    expect(await folderArchived(fixture, bulk.id)).toBe(false);

    // A reader without artifact management sees the folders but no folder menu.
    const reader = await contextWithSession(browser, fixture, (body) => ({
      ...body, principal: {...body.principal, kind: "service", capabilities: ["artifact:read"]},
    }));
    try {
      const readerPage = await reader.newPage();
      await readerPage.goto(`${server.baseUrl}/review/files?project=${projectId}&archived=include`);
      await expect(tree(readerPage).getByRole("button", {name: "Held", exact: true})).toBeVisible();
      await expect(tree(readerPage).getByRole("button", {name: /^Actions for folder/u})).toHaveCount(0);
    } finally {
      await reader.close();
    }

    // Without the archive capability no folder menu appears either.
    const absent = await contextWithSession(browser, fixture, (body) => ({
      ...body, capabilities: {...body.capabilities, archive: false},
    }));
    try {
      const absentPage = await absent.newPage();
      await absentPage.goto(`${server.baseUrl}/review/files?project=${projectId}`);
      await expect(tree(absentPage).getByRole("button", {name: "Held", exact: true})).toBeVisible();
      await expect(tree(absentPage).getByRole("button", {name: /^Actions for folder/u})).toHaveCount(0);
      await expect(tree(absentPage).getByRole("button", {name: /^Outer/u})).toHaveCount(0);
    } finally {
      await absent.close();
    }
  });
});
