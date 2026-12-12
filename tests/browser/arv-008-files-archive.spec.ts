import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Browser, type Page} from "@playwright/test";
import {z} from "zod";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew, type PublishResponse} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {type BrowserFixture, chooseOption, englishContext, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * The Files page's part of ARV-008 (archive-spec.md §10, ARTSV-18.5): archive
 * from the selection bar with Undo, the 顯示已歸檔 toggle kept across a
 * reload with archived rows marked 已歸檔, plain-language batch failures, and
 * no archive affordance without management or without the capability.
 */

const createdProjectSchema = z.object({project: z.object({id: z.string()})});
const createdFolderSchema = z.object({folder: z.object({id: z.string(), revision: z.number()})});
const artifactSchema = z.object({artifact: z.object({archive: z.unknown().optional()}).loose()});
const sessionBodySchema = z.object({capabilities: z.object({}).loose(), principal: z.object({}).loose()}).loose();
type SessionBody = z.infer<typeof sessionBodySchema>;

/** Where screenshots go when a run asks for them; tests never depend on it. */
const screenshotDirectory = process.env["ARV_008_SCREENSHOT_DIR"];

async function capture(page: Page, name: string): Promise<void> {
  if (screenshotDirectory === undefined || screenshotDirectory === "") return;
  await page.screenshot({fullPage: true, path: `${screenshotDirectory}/${name}.png`});
}

async function publish(fixture: BrowserFixture, name: string, key: string, projectId = "prj_default"): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1></html>`,
    idempotencyKey: `${key}-0123456789`,
    name,
    projectId,
  })).body;
}

async function createProject(fixture: BrowserFixture, name: string, key: string): Promise<string> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/projects`, {
    body: JSON.stringify({name}), headers: apiHeaders(fixture.installation, key), method: "POST",
  });
  expect(response.status).toBe(201);
  return createdProjectSchema.parse(await response.json()).project.id;
}

async function archivedOnServer(fixture: BrowserFixture, published: PublishResponse): Promise<boolean> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/artifacts/${published.artifact.id}?projectId=prj_default`, {
    headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-files-read"),
  });
  expect(response.status).toBe(200);
  const {archive: mark} = artifactSchema.parse(await response.json()).artifact;
  return mark !== undefined && mark !== null;
}

function row(page: Page, name: string) {
  return page.locator("tbody tr").filter({hasText: name});
}

/** Axe reads blended colors, so it runs once entrance and theme transitions finish. */
async function accessibilityViolations(page: Page, include: string) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  return (await new AxeBuilder({page}).include(include).withTags(["wcag2a", "wcag2aa"]).analyze()).violations;
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.locator(".as-page__scroll").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
}

/** A second context on the same server whose session reads differently. */
async function contextWithSession(
  browser: Browser,
  fixture: BrowserFixture,
  change: (body: SessionBody) => SessionBody,
) {
  const context = await englishContext(browser, {viewport: {height: 900, width: 1440}});
  await context.addCookies(await fixture.context.cookies());
  await context.route("**/api/v1/session", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) {
      await route.fulfill({response});
      return;
    }
    const body = sessionBodySchema.parse(await response.json());
    await route.fulfill({response, json: change(body)});
  });
  return context;
}

test.describe("ARV-008 Files page archive", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("ARV-008-B (Files part): archive two files with Undo, show archived files marked Archived across a reload, open one in Review and unarchive it from the banner", async ({browser}) => {
    const {page, server} = fixture;
    const alpha = await publish(fixture, "Alpha brief", "arv-008-files-alpha");
    const beta = await publish(fixture, "Beta brief", "arv-008-files-beta");
    await publish(fixture, "Gamma brief", "arv-008-files-gamma");

    await page.goto(`${server.baseUrl}/review/files`);
    await expect(page.locator("tbody tr")).toHaveCount(3);

    // Archive two files: they leave the list with an Undo notice, and Undo brings them back.
    await page.getByRole("checkbox", {name: "Select Alpha brief"}).check();
    await page.getByRole("checkbox", {name: "Select Beta brief"}).check();
    const selection = page.getByRole("toolbar", {name: "Selection actions"});
    await selection.getByRole("button", {name: "More actions"}).click();
    await expect(page.getByRole("menuitem", {name: "Unarchive", exact: true})).toHaveCount(0);
    await page.getByRole("menuitem", {name: "Archive", exact: true}).click();
    const notice = page.getByRole("status").filter({hasText: "Archived 2 files."});
    await expect(notice).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    expect(await archivedOnServer(fixture, alpha)).toBe(true);
    await notice.getByRole("button", {name: "Undo"}).click();
    await expect(page.getByRole("status").filter({hasText: "Unarchived 2 files."})).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(3);
    expect(await archivedOnServer(fixture, alpha)).toBe(false);

    // Archive them again and leave them archived.
    await page.getByRole("checkbox", {name: "Select Alpha brief"}).check();
    await page.getByRole("checkbox", {name: "Select Beta brief"}).check();
    await selection.getByRole("button", {name: "More actions"}).click();
    await page.getByRole("menuitem", {name: "Archive", exact: true}).click();
    await expect(page.getByRole("status").filter({hasText: "Archived 2 files."})).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    expect(await archivedOnServer(fixture, beta)).toBe(true);

    // Show archived: archived rows come back marked Archived; active rows carry no mark.
    const toggle = page.getByRole("group", {name: "Archived files"}).getByRole("button", {name: "Show archived"});
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(page).toHaveURL(/archived=include/u);
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await expect(row(page, "Alpha brief").getByText("Archived", {exact: true})).toBeVisible();
    await expect(row(page, "Beta brief").getByText("Archived", {exact: true})).toBeVisible();
    await expect(row(page, "Gamma brief").getByText("Archived", {exact: true})).toHaveCount(0);

    // The toggle survives a reload.
    await page.reload();
    await expect(page.getByRole("button", {name: "Show archived"})).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("tbody tr")).toHaveCount(3);
    await expect(row(page, "Alpha brief").getByText("Archived", {exact: true})).toBeVisible();
    expect(await accessibilityViolations(page, "main")).toEqual([]);

    // Archived only narrows to the archived files.
    await page.getByRole("button", {name: "Archived only"}).click();
    await expect(page).toHaveURL(/archived=only/u);
    await expect(page.locator("tbody tr")).toHaveCount(2);
    await page.getByRole("button", {name: "Archived only"}).click();
    await expect(page.locator("tbody tr")).toHaveCount(3);

    // With only archived files selected, the selection offers Unarchive instead of Archive.
    await page.getByRole("checkbox", {name: "Select Beta brief"}).check();
    await selection.getByRole("button", {name: "More actions"}).click();
    await expect(page.getByRole("menuitem", {name: "Archive", exact: true})).toHaveCount(0);
    await expect(page.getByRole("menuitem", {name: "Unarchive", exact: true})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("checkbox", {name: "Select Beta brief"}).uncheck();

    // Open Alpha brief in Review: it reads under the archive banner, and Unarchive there returns it to the default list.
    await row(page, "Alpha brief").getByRole("link", {name: "Alpha brief"}).click();
    const banner = page.locator(".as-archive-banner");
    await expect(banner).toContainText("This file is archived and can only be read.");
    await banner.getByRole("button", {name: "Unarchive", exact: true}).click();
    await expect(banner).toHaveCount(0);
    expect(await archivedOnServer(fixture, alpha)).toBe(false);
    await page.goto(`${server.baseUrl}/review/files`);
    await expect(page.getByRole("button", {name: "Show archived"})).toHaveAttribute("aria-pressed", "false");
    await expect(row(page, "Alpha brief")).toBeVisible();
    await expect(row(page, "Beta brief")).toHaveCount(0);

    // Traditional Chinese, both themes, at 1440 and 390 pixels: the toggle and mark read in Chinese and the page never scrolls sideways.
    for (const theme of ["dawn", "moon"] as const) {
      for (const width of [1440, 390]) {
        // eslint-disable-next-line no-await-in-loop
        const context = await browser.newContext({viewport: {height: 900, width}});
        try {
          // eslint-disable-next-line no-await-in-loop
          await context.addCookies(await fixture.context.cookies());
          // eslint-disable-next-line no-await-in-loop
          await context.addInitScript((value) => window.localStorage.setItem("artifact-review-theme", value), theme);
          // eslint-disable-next-line no-await-in-loop
          const zh = await context.newPage();
          // eslint-disable-next-line no-await-in-loop
          await zh.goto(`${server.baseUrl}/review/files?archived=include`);
          // eslint-disable-next-line no-await-in-loop
          if (width < 761) await zh.getByRole("button", {name: /^篩選/u}).click();
          // eslint-disable-next-line no-await-in-loop
          await expect(zh.getByRole("button", {name: "顯示已歸檔"})).toHaveAttribute("aria-pressed", "true");
          // eslint-disable-next-line no-await-in-loop
          await expect(row(zh, "Beta brief").getByText("已歸檔", {exact: true})).toBeVisible();
          // eslint-disable-next-line no-await-in-loop
          await zh.getByRole("checkbox", {name: "選取「Gamma brief」"}).check();
          // eslint-disable-next-line no-await-in-loop
          await zh.getByRole("toolbar", {name: "選取項目的操作"}).getByRole("button", {name: "更多操作"}).click();
          // eslint-disable-next-line no-await-in-loop
          await expect(zh.getByRole("menuitem", {name: "歸檔", exact: true})).toBeVisible();
          // eslint-disable-next-line no-await-in-loop
          await zh.keyboard.press("Escape");
          // eslint-disable-next-line no-await-in-loop
          await expectNoSidewaysScroll(zh);
          // eslint-disable-next-line no-await-in-loop
          await capture(zh, `files-archived__${theme === "dawn" ? "light" : "dark"}-zh-${width}`);
        } finally {
          // eslint-disable-next-line no-await-in-loop
          await context.close();
        }
      }
    }
  });

  test("ARV-008-F, ARV-006-F (Files part): a batch with a dispatch-held item and an item below an archived folder names each reason in plain words, a reader without management and a deployment without the capability see no archive interface, and 390 pixels never scroll sideways", async ({browser}) => {
    const {page, server} = fixture;
    await publish(fixture, "Kept report", "arv-008-files-kept");
    const held = await publish(fixture, "Held report", "arv-008-files-held");
    const filed = await publish(fixture, "Filed report", "arv-008-files-filed");
    await createProject(fixture, "Beta", "arv-008-files-beta-project");

    // A queued dispatch holds Held report's thread.
    const thread = await createThreadOverApi(fixture, {
      artifactId: held.artifact.id, body: "Agent, look.", idempotencyKey: "arv-008-files-thread-0123456789", versionId: held.version.id,
    });
    const cookies = await signInAdministrator(server, fixture.installation);
    const token = await issueApiKey(server, cookies, ["agent:connect"], "ARV-008 files bridge key");
    const agent = await new ApiClient(server, token).registerAgent({
      agentSessionId: "arv-008-files-session", connectionKey: "arv-008-files-connection-key", displayName: "Helper", workingDirectory: "/work/helper",
    });
    const dispatched = await fetch(`${server.baseUrl}/api/v1/agent-dispatches`, {
      body: JSON.stringify({agentId: agent.id, projectId: "prj_default", threadIds: [thread.id]}),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-files-dispatch"),
      method: "POST",
    });
    expect(dispatched.status).toBe(201);

    // Filed report sits in a folder that is archived after the page loads.
    const foldersUrl = `${server.baseUrl}/api/v1/projects/prj_default/folders`;
    const folderResponse = await fetch(foldersUrl, {
      body: JSON.stringify({name: "Done"}), headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-files-folder"), method: "POST",
    });
    const {folder} = createdFolderSchema.parse(await folderResponse.json());
    const moved = await fetch(`${server.baseUrl}/api/v1/batch`, {
      body: JSON.stringify({
        operation: "move", idempotencyKey: "arv-008-files-into-folder-0123456789", params: {toFolderId: folder.id},
        items: [{kind: "artifact", projectId: "prj_default", artifactId: filed.artifact.id, expectedCurrentVersionId: filed.version.id}],
      }),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-files-into-folder"),
      method: "POST",
    });
    expect(moved.status).toBe(200);

    await page.goto(`${server.baseUrl}/review/files`);
    await expect(row(page, "Filed report")).toBeVisible();
    const archivedFolder = await fetch(`${foldersUrl}/${folder.id}/archive`, {
      body: JSON.stringify({expectedRevision: folder.revision + 1}),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-files-folder-archive"),
      method: "POST",
    });
    if (archivedFolder.status !== 200) {
      const retried = await fetch(`${foldersUrl}/${folder.id}/archive`, {
        body: JSON.stringify({expectedRevision: folder.revision}),
        headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-files-folder-archive-2"),
        method: "POST",
      });
      expect(retried.status).toBe(200);
    }

    // Archiving Held report is refused while its dispatch holds it, in plain words.
    await page.getByRole("checkbox", {name: "Select Held report"}).check();
    await page.getByRole("checkbox", {name: "Select Kept report"}).check();
    await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "More actions"}).click();
    await page.getByRole("menuitem", {name: "Archive", exact: true}).click();
    const refused = page.getByRole("dialog", {name: "1 item did not change"});
    await expect(refused.getByRole("listitem").filter({hasText: "Held report"})).toContainText("An agent is working on its comments.");
    await refused.getByRole("button", {name: "Close", exact: true}).last().click();
    await expect(page.getByRole("status").filter({hasText: "Archived 1 file."})).toBeVisible();

    // One batch with the held item and the item below the archived folder names each reason.
    await page.getByRole("button", {name: "Show archived"}).click();
    await expect(row(page, "Filed report").getByText("Archived", {exact: true})).toBeVisible();
    await page.getByRole("checkbox", {name: "Select Held report"}).check();
    await page.getByRole("checkbox", {name: "Select Filed report"}).check();
    await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "Move…"}).click();
    const move = page.getByRole("dialog", {name: "Move 2 files"});
    await chooseOption(move.getByRole("combobox", {name: "Project"}), {label: "Beta"});
    await move.getByRole("button", {name: "Move here"}).click();
    const result = page.getByRole("dialog", {name: "2 items did not change"});
    await expect(result.getByRole("listitem").filter({hasText: "Held report"})).toContainText("An agent is working on its comments.");
    await expect(result.getByRole("listitem").filter({hasText: "Filed report"})).toContainText(/archived/u);
    expect(await accessibilityViolations(page, "[role=dialog]")).toEqual([]);
    await result.getByRole("button", {name: "Close", exact: true}).last().click();

    // Unarchiving a file below the archived folder says to unarchive the folder first.
    await page.getByRole("checkbox", {name: "Select Filed report"}).check();
    await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "More actions"}).click();
    await page.getByRole("menuitem", {name: "Unarchive", exact: true}).click();
    const below = page.getByRole("dialog", {name: "1 item did not change"});
    await expect(below.getByRole("listitem").filter({hasText: "Filed report"})).toContainText("Unarchive the folder first.");
    await below.getByRole("button", {name: "Close", exact: true}).last().click();

    // At 390 pixels with archived files shown and a selection open, nothing scrolls sideways.
    await page.setViewportSize({height: 844, width: 390});
    await page.getByRole("checkbox", {name: "Select Kept report"}).check();
    await expect(page.getByRole("toolbar", {name: "Selection actions"})).toBeVisible();
    await expectNoSidewaysScroll(page);

    // A reader without artifact management sees the toggle but no archive or unarchive action.
    const reader = await contextWithSession(browser, fixture, (body) => ({
      ...body, principal: {...body.principal, kind: "service", capabilities: ["artifact:read"]},
    }));
    try {
      const readerPage = await reader.newPage();
      await readerPage.goto(`${server.baseUrl}/review/files?archived=include`);
      await expect(row(readerPage, "Kept report")).toBeVisible();
      await readerPage.getByRole("checkbox", {name: "Select Kept report"}).check();
      await readerPage.getByRole("checkbox", {name: "Select Filed report"}).check();
      await expect(readerPage.getByRole("toolbar", {name: "Selection actions"})).toBeVisible();
      await expect(readerPage.getByRole("button", {name: "Archive", exact: true})).toHaveCount(0);
      await expect(readerPage.getByRole("button", {name: "Unarchive", exact: true})).toHaveCount(0);
    } finally {
      await reader.close();
    }

    // Without the archive capability the page renders no archive interface, whatever the URL asks for.
    const absent = await contextWithSession(browser, fixture, (body) => ({
      ...body, capabilities: {...body.capabilities, archive: false},
    }));
    try {
      const absentPage = await absent.newPage();
      await absentPage.goto(`${server.baseUrl}/review/files?archived=include`);
      await expect(row(absentPage, "Kept report")).toHaveCount(0);
      await expect(row(absentPage, "Held report")).toBeVisible();
      await expect(absentPage.getByRole("group", {name: "Archived files"})).toHaveCount(0);
      await expect(absentPage.getByRole("button", {name: "Show archived"})).toHaveCount(0);
      await expect(absentPage.getByText("Archived", {exact: true})).toHaveCount(0);
      await absentPage.getByRole("checkbox", {name: "Select Held report"}).check();
      await expect(absentPage.getByRole("toolbar", {name: "Selection actions"})).toBeVisible();
      await expect(absentPage.getByRole("button", {name: "Archive", exact: true})).toHaveCount(0);
    } finally {
      await absent.close();
    }
  });
});
