import {mkdir, mkdtemp, realpath, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Browser, type BrowserContext, type Page} from "@playwright/test";
import {z} from "zod";

import {publishNew} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, removeTestInstallation, startTestServer,
  type RunningTestServer, type TestInstallation,
} from "../support/runtime-harness.js";
import {type BrowserFixture, chooseOption, expectChosen, localLogin, openVersionTab, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";

/*
 * UXR-034 (ARTSV-34.3, audit batch B2): Files, Trash and Linked folders read
 * like the rest of the product. An empty project is not a filter miss, loading
 * never shows zeros, the sort carries its direction, dates read in the
 * interface language, rows stay quiet, Trash names who trashed an item, Linked
 * folders uses the shared segmented control and one filled button, and every
 * screen shows exactly one shared loading, empty or error state.
 */

const createdProjectSchema = z.object({project: z.object({id: z.string()})});
const sessionSchema = z.object({principal: z.object({id: z.string(), displayName: z.string().optional()}).loose()}).loose();
const trashPageSchema = z.object({items: z.array(z.object({trashedBy: z.string().nullable()}).loose())}).loose();

/** Where screenshots go when a run asks for them; tests never depend on it. */
const screenshotDirectory = process.env["UXR_034_SCREENSHOT_DIR"];

async function capture(page: Page, name: string): Promise<void> {
  if (screenshotDirectory === undefined || screenshotDirectory === "") return;
  await page.screenshot({fullPage: true, path: `${screenshotDirectory}/${name}.png`});
}

async function publish(server: RunningTestServer, installation: TestInstallation, name: string, key: string, projectId = "prj_default") {
  return (await publishNew(server, installation, {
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

/** A Traditional Chinese context signed in as the fixture's browser. */
async function chineseContext(
  browser: Browser, fixture: BrowserFixture, width: number, theme: "dawn" | "moon" = "dawn",
): Promise<BrowserContext> {
  const context = await browser.newContext({viewport: {height: 900, width}});
  await context.addCookies(await fixture.context.cookies());
  await context.addInitScript((value) => window.localStorage.setItem("artifact-review-theme", value), theme);
  return context;
}

/** Make every GET to one API path fail the way a broken server does. */
async function failRequests(page: Page, pattern: RegExp): Promise<void> {
  await page.route(pattern, async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }
    await route.fulfill({
      body: JSON.stringify({error: {code: "INTERNAL_ERROR", message: "Storage is temporarily unavailable."}}),
      contentType: "application/json",
      status: 500,
    });
  });
}

/** The page's shared state cards, whichever state they show. */
function stateCards(page: Page) {
  return page.getByRole("main").locator("[data-slot=empty-state]");
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.locator(".as-page__scroll").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
}

/** Axe reads blended colors, so it runs once entrance and theme transitions finish. */
async function expectAccessible(page: Page): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const results = await new AxeBuilder({page}).include("main").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
}

/** Buttons drawn with the filled primary look. */
function filledButtons(page: Page) {
  return page.getByRole("main").locator("button.bg-primary");
}

async function startLinkedFixture(browser: Browser) {
  const installation = await createTestInstallation();
  const linkRoot = await mkdtemp(path.join(await realpath(tmpdir()), "artifact-server-uxr-034-"));
  const server = await startTestServer(installation, {linkedFiles: "on", linkedFolderWatch: "off", linkRoots: [linkRoot]});
  const context = await browser.newContext({viewport: {height: 900, width: 1440}});
  const page = await context.newPage();
  return {
    context, installation, linkRoot, page, server,
    stop: async () => {
      await context.close();
      await server.stop();
      await removeTestInstallation(installation);
      await rm(linkRoot, {force: true, recursive: true});
    },
  };
}

test.describe("UXR-034 Files, Trash and Linked folders", () => {
  test("UXR-034-B: an empty project is not a filter miss, loading shows no count, the sort carries its direction, dates read in Chinese, unlinked rows show a dash, Trash names who trashed, and Location keeps the section inset", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      const {installation, server} = fixture;
      await localLogin(fixture);
      const empty = await createProject(fixture, "Empty", "uxr-034-empty");
      await publish(server, installation, "Bravo notes", "uxr-034-bravo");
      await publish(server, installation, "Alpha notes", "uxr-034-alpha");
      await publish(server, installation, "Charlie notes", "uxr-034-charlie");

      const context = await chineseContext(browser, fixture, 1440);
      try {
        const page = await context.newPage();

        // An empty project reads as no files yet, with nothing to clear (UI-04).
        await page.goto(`${server.baseUrl}/review/files?project=${empty}`);
        await expect(page.getByRole("heading", {name: "還沒有檔案"})).toBeVisible();
        await expect(page.getByRole("heading", {name: "沒有符合篩選條件的檔案"})).toHaveCount(0);
        await expect(page.getByRole("button", {name: "清除篩選"})).toHaveCount(0);
        await expect(stateCards(page)).toHaveCount(1);
        await capture(page, "files-empty__light-zh-1440");

        // While the list loads, the All tab shows no count and the screen shows the shared loading state (UI-08, UI-19).
        const held = Promise.withResolvers<void>();
        await page.route(/\/api\/v1\/files\?/u, async (route) => {
          await held.promise;
          await route.fallback();
        });
        await page.goto(`${server.baseUrl}/review/files`);
        const allTab = page.getByRole("navigation", {name: "檔案分頁"}).getByRole("link", {name: /^全部/u});
        await expect(stateCards(page)).toHaveAttribute("data-state", "loading");
        await expect(allTab).toHaveText("全部");
        await capture(page, "ld-files__light-zh-1440");
        held.resolve();
        await page.unroute(/\/api\/v1\/files\?/u);
        await expect(page.locator("tbody tr")).toHaveCount(3);
        await expect(allTab).toHaveText(/^全部\s*3$/u);

        // The sort names its direction in one menu; no separate Descending button (UI-35).
        const sort = page.getByRole("combobox", {name: "排序"});
        await expectChosen(sort, "updated:desc");
        await expect(sort).toHaveText("最近更新：新到舊");
        await expect(page.getByRole("button", {name: /^(?:遞減|遞增)$/u})).toHaveCount(0);
        await chooseOption(sort, {label: "名稱：A 到 Z"});
        await expect(page).toHaveURL(/sort=name/u);
        await expect(page.locator("tbody tr").first()).toContainText("Alpha notes");
        await chooseOption(sort, {label: "名稱：Z 到 A"});
        await expect(page).toHaveURL(/direction=desc/u);
        await expect(page.locator("tbody tr").first()).toContainText("Charlie notes");

        // Dates read as 年-月-日 whatever the browser locale; the browser's mm/dd/yyyy field is never shown (UI-36).
        // One range trigger opens quick ranges, a month the keyboard drives, and typed days (ARTSV-59.7).
        await expect(page.locator(".as-files-toolbar input[type=date]")).toHaveCount(0);
        const range = page.getByRole("button", {name: /^更新時間：/u});
        await expect(range).toHaveAccessibleName("更新時間：不限時間");
        await range.click();
        const from = page.getByRole("textbox", {name: "更新時間起"});
        await expect(from).toHaveAttribute("placeholder", "年-月-日");
        await from.fill("2020-01-01");
        await expect(page).toHaveURL(/updatedAfter=2020-01-01/u);
        await expect(page.locator("tbody tr")).toHaveCount(3);
        // The last day is included: through 2020-01-31 is before 2020-02-01, the address's meaning unchanged.
        await page.getByRole("textbox", {name: "更新時間迄"}).fill("2020-01-31");
        await expect(page).toHaveURL(/updatedBefore=2020-02-01/u);
        await expect(range).toHaveAccessibleName("更新時間：2020-01-01 – 2020-01-31");
        // Quick ranges: 近 7 天 ends today and starts six days back.
        await page.getByRole("group", {name: "快速區間"}).getByRole("button", {name: "近 7 天"}).click();
        const today = await page.evaluate(() => {
          const now = new Date();
          return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
        });
        const day = (offset: number): string => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
        await expect(page).toHaveURL(new RegExp(`updatedAfter=${day(-6)}.*updatedBefore=${day(1)}`, "u"));
        // The calendar is a grid of day buttons in the palette's paper, not the browser's white picker.
        const calendar = page.getByRole("grid");
        const todayButton = calendar.locator(`[data-date="${today}"]`);
        await expect(todayButton).toHaveAttribute("aria-current", "date");
        await todayButton.focus();
        await page.keyboard.press("ArrowLeft");
        await expect(calendar.locator(`[data-date="${day(-1)}"]`)).toBeFocused();
        await page.keyboard.press("Enter");
        await page.keyboard.press("ArrowLeft");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`updatedAfter=${day(-2)}.*updatedBefore=${day(0)}`, "u"));
        expect(await page.locator("[data-slot=date-range]").evaluate((popup) => {
          const paper = document.createElement("div");
          paper.style.background = "var(--color-paper)";
          document.body.append(paper);
          const expected = getComputedStyle(paper).backgroundColor;
          paper.remove();
          return getComputedStyle(popup).backgroundColor === expected;
        })).toBe(true);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("grid")).toHaveCount(0);
        await expect(page.getByRole("button", {name: "清除篩選"})).toBeVisible();
        await page.getByRole("button", {name: "清除篩選"}).click();
        await expect(range).toHaveAccessibleName("更新時間：不限時間");

        // With no linked file in the list the linked column is left out; names underline only on hover, and the time names the full instant on hover (UI-43).
        const first = page.locator("tbody tr").first();
        await expect(page.getByRole("columnheader", {name: "連結"})).toHaveCount(0);
        await expect(first.locator(".as-files-source")).toHaveCount(0);
        const name = first.locator(".as-files-name a");
        expect(await name.evaluate((node) => getComputedStyle(node).textDecorationLine)).toBe("none");
        await name.hover();
        expect(await name.evaluate((node) => getComputedStyle(node).textDecorationLine)).toBe("underline");
        await expect(first.locator("time")).toHaveAttribute("title", /\d/u);
        await page.mouse.move(0, 0);
        await expectAccessible(page);
        await capture(page, "files__light-zh-1440");

        // Trash names the member who trashed an item, and an unknown principal reads as Unknown member (UI-28).
        await page.getByRole("checkbox", {name: "選取「Alpha notes」"}).check();
        await page.getByRole("toolbar", {name: "選取項目的操作"}).getByRole("button", {name: "更多操作"}).click();
        await page.getByRole("menuitem", {name: "移到垃圾桶"}).click();
        await expect(page.getByRole("status").filter({hasText: "已將 1 個檔案移到垃圾桶。"})).toBeVisible();
        const session = sessionSchema.parse(await page.evaluate(async () => (await fetch("/api/v1/session")).json()));
        const trash = trashPageSchema.parse(await page.evaluate(async () => (await fetch("/api/v1/trash")).json()));
        expect(trash.items.map(({trashedBy}) => trashedBy)).toEqual([session.principal.id]);
        await page.goto(`${server.baseUrl}/review/files/trash`);
        const trashed = page.getByRole("row").filter({hasText: "Alpha notes"});
        await expect(trashed.getByRole("cell").nth(4)).toHaveText(session.principal.displayName ?? "未知成員");
        await expect(trashed).not.toContainText(session.principal.id);
        await expect(trashed.locator("time")).toHaveAttribute("title", /\d/u);
        await capture(page, "fl-trash-list__light-zh-1440");
        await page.route(/\/api\/v1\/trash(?:\?|$)/u, async (route) => {
          const response = await route.fetch();
          // Every item names a principal this reader cannot resolve.
          const body = z.object({
            items: z.array(z.object({trashedBy: z.string().nullable(), trashedByName: z.string().nullable()}).loose()),
          }).loose().parse(await response.json());
          for (const item of body.items) {
            item.trashedBy = "member_0000-unknown";
            item.trashedByName = null;
          }
          await route.fulfill({response, json: body});
        });
        await page.reload();
        await expect(page.getByRole("row").filter({hasText: "Alpha notes"}).getByRole("cell").nth(4)).toHaveText("未知成員");
        await expect(page.getByText("member_0000-unknown")).toHaveCount(0);
        await page.unroute(/\/api\/v1\/trash(?:\?|$)/u);

        // Purge cannot be undone, so its confirmation is the danger button.
        await page.reload();
        await page.getByRole("row").filter({hasText: "Alpha notes"}).getByRole("button", {name: "永久刪除 Alpha notes"}).click();
        const purge = page.getByRole("dialog", {name: "永久刪除「Alpha notes」？"});
        await expect(purge.getByRole("button", {name: "永久刪除", exact: true})).toHaveClass(/text-\[var\(--color-bad\)\]/u);
        await purge.getByRole("button", {name: "取消"}).click();
      } finally {
        await context.close();
      }

      // Version info's Location section uses the same header inset as the sections around it (UI-38).
      const {page} = fixture;
      await page.goto(`${server.baseUrl}/review?project=prj_default`);
      await openVersionTab(page, "Details");
      const drawer = page.locator("#review-version-drawer");
      const location = drawer.locator(".as-inspector-section").filter({has: page.getByRole("heading", {name: "Location", level: 2})});
      await expect(location).toHaveCount(1);
      const inset = async (heading: string) => drawer.getByRole("heading", {name: heading, exact: true, level: 2}).evaluate((node) => {
        const section = node.closest(".as-inspector-section");
        return section === null ? -1 : node.getBoundingClientRect().left - section.getBoundingClientRect().left;
      });
      const artifactInset = await inset("Artifact");
      expect(artifactInset).toBeGreaterThan(0);
      expect(await inset("Location")).toBe(artifactInset);
      await expect(location.getByRole("navigation", {name: "Location"})).toBeVisible();
      await capture(page, "rv-version-Details__light-en-1440");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-034-B: Linked folders uses the shared segmented control, one filled button, and shows capture for a selection only once something is selected", async ({browser}) => {
    const fixture = await startLinkedFixture(browser);
    try {
      const output = path.join(fixture.linkRoot, "notes-output");
      await mkdir(output, {recursive: true});
      await writeFile(path.join(output, "alpha.md"), "# Alpha\n");
      await writeFile(path.join(output, "beta.md"), "# Beta\n");
      const {page, server} = fixture;
      await page.goto(server.baseUrl);
      await expect(page).toHaveURL(/\/review\?project=prj_default/u);
      const linked = await fetch(`${server.baseUrl}/api/v1/projects/prj_default/folder-links`, {
        body: JSON.stringify({folderId: null, ignore: [], newFolderName: null, path: output}),
        headers: apiHeaders(fixture.installation, "key-0123456789-uxr-034-link"),
        method: "POST",
      });
      expect(linked.status).toBe(201);
      await page.goto(`${server.baseUrl}/review/linked-folders?project=prj_default`);
      const inventory = page.getByRole("region", {name: /notes-output 裡的檔案/u});
      await expect(inventory.getByRole("checkbox", {name: /alpha\.md/u})).toBeVisible();

      // The view filter is the shared segmented control, not a one-off toggle group (UI-14).
      const filter = inventory.getByRole("group", {name: "顯示"});
      // ARTSV-59.11: that control is ui/toggle-group, the same one as every segmented choice.
      await expect(filter).toHaveClass(/as-segmented/u);
      await expect(filter).toHaveAttribute("data-slot", "toggle-group");
      await expect(filter.getByRole("button", {name: "待擷取"})).toHaveAttribute("aria-pressed", "true");
      await filter.getByRole("button", {name: "全部", exact: true}).click();
      await expect(filter.getByRole("button", {name: "全部", exact: true})).toHaveAttribute("aria-pressed", "true");
      await filter.getByRole("button", {name: "待擷取"}).click();

      // One filled button on the page; capturing a selection appears only once something is selected (UI-15).
      await expect(filledButtons(page)).toHaveCount(1);
      await expect(filledButtons(page)).toHaveText("連結資料夾");
      await expect(inventory.getByRole("button", {name: /^擷取選取/u})).toHaveCount(0);
      await inventory.getByRole("checkbox", {name: /alpha\.md/u}).click();
      await expect(inventory.getByRole("button", {name: "擷取選取的 1 個"})).toBeVisible();
      await expect(inventory.getByRole("button", {name: "擷取全部"})).toBeVisible();
      await expect(filledButtons(page)).toHaveCount(1);
      await expectAccessible(page);
      await capture(page, "linked__light-zh-1440");
      await page.setViewportSize({height: 844, width: 390});
      await expectNoSidewaysScroll(page);
      await capture(page, "linked__light-zh-390");
    } finally {
      await fixture.stop();
    }
  });

  test("UXR-034-F: failed Files, Trash and Linked folders reads each show one error card with a retry and never an empty state, and the narrow screens keep their width", async ({browser}) => {
    const fixture = await startLinkedFixture(browser);
    try {
      const output = path.join(fixture.linkRoot, "site-output");
      await mkdir(output, {recursive: true});
      await writeFile(path.join(output, "index.html"), "<!doctype html><title>Home</title><h1>Home</h1>");
      const {page, server} = fixture;
      await page.goto(server.baseUrl);
      await expect(page).toHaveURL(/\/review\?project=prj_default/u);
      await publish(server, fixture.installation, "Steady notes", "uxr-034-steady");

      // Files: the failed read is one error card, the All tab shows no count, and Try again recovers.
      await failRequests(page, /\/api\/v1\/files\?/u);
      await page.goto(`${server.baseUrl}/review/files`);
      await expect(page.getByRole("heading", {name: "要求失敗"})).toBeVisible();
      await expect(stateCards(page)).toHaveCount(1);
      await expect(stateCards(page)).toHaveAttribute("data-state", "error");
      await expect(page.getByRole("heading", {name: "還沒有檔案"})).toHaveCount(0);
      await expect(page.getByRole("navigation", {name: "檔案分頁"}).getByRole("link", {name: /^全部/u})).toHaveText("全部");
      await capture(page, "er-files__light-zh-1440");
      await page.unroute(/\/api\/v1\/files\?/u);
      await page.getByRole("button", {name: "再試一次"}).click();
      await expect(page.locator("tbody tr")).toHaveCount(1);
      await expect(stateCards(page)).toHaveCount(0);

      // Trash: the same single error card, then the empty state once the read succeeds.
      await failRequests(page, /\/api\/v1\/trash(?:\?|$)/u);
      await page.goto(`${server.baseUrl}/review/files/trash`);
      await expect(stateCards(page)).toHaveCount(1);
      await expect(stateCards(page)).toHaveAttribute("data-state", "error");
      await expect(page.getByRole("heading", {name: "垃圾桶是空的"})).toHaveCount(0);
      await page.unroute(/\/api\/v1\/trash(?:\?|$)/u);
      await page.getByRole("button", {name: "再試一次"}).click();
      await expect(page.getByRole("heading", {name: "垃圾桶是空的"})).toBeVisible();
      await expect(stateCards(page)).toHaveCount(1);
      await expect(stateCards(page)).toHaveAttribute("data-state", "empty");

      // Linked folders: a failed list is one error card and never the empty state beside it.
      await failRequests(page, /\/api\/v1\/projects\/prj_default\/folder-links(?:\?|$)/u);
      await page.goto(`${server.baseUrl}/review/linked-folders?project=prj_default`);
      await expect(stateCards(page)).toHaveCount(1);
      await expect(stateCards(page)).toHaveAttribute("data-state", "error");
      await expect(page.getByRole("heading", {name: "還沒有連結的資料夾"})).toHaveCount(0);
      await capture(page, "er-linked__light-zh-1440");
      await page.unroute(/\/api\/v1\/projects\/prj_default\/folder-links(?:\?|$)/u);
      await page.getByRole("button", {name: "再試一次"}).click();
      await expect(page.getByRole("heading", {name: "還沒有連結的資料夾"})).toBeVisible();
      await expect(stateCards(page)).toHaveCount(1);

      // A linked folder whose file list fails shows the error card with a retry in the list's place.
      const linked = await fetch(`${server.baseUrl}/api/v1/projects/prj_default/folder-links`, {
        body: JSON.stringify({folderId: null, ignore: [], newFolderName: null, path: output}),
        headers: apiHeaders(fixture.installation, "key-0123456789-uxr-034-failing-link"),
        method: "POST",
      });
      expect(linked.status).toBe(201);
      await failRequests(page, /\/api\/v1\/folder-links\/[^/]+\/inventory/u);
      await page.reload();
      const inventory = page.getByRole("region", {name: /site-output 裡的檔案/u});
      await expect(inventory.locator("[data-slot=empty-state]")).toHaveAttribute("data-state", "error");
      await expect(inventory.getByRole("heading", {name: "沒有需要擷取的檔案"})).toHaveCount(0);
      await page.unroute(/\/api\/v1\/folder-links\/[^/]+\/inventory/u);
      await inventory.getByRole("button", {name: "再試一次"}).click();
      await expect(inventory.getByRole("checkbox", {name: /index\.html/u})).toBeVisible();

      // Narrow screens keep their width in both themes.
      for (const theme of ["dawn", "moon"] as const) {
        // eslint-disable-next-line no-await-in-loop
        const narrow = await browser.newContext({viewport: {height: 844, width: 390}});
        try {
          // eslint-disable-next-line no-await-in-loop
          await narrow.addCookies(await fixture.context.cookies());
          // eslint-disable-next-line no-await-in-loop
          await narrow.addInitScript((value) => window.localStorage.setItem("artifact-review-theme", value), theme);
          // eslint-disable-next-line no-await-in-loop
          const phone = await narrow.newPage();
          for (const [route, ready] of [
            ["/review/files", "tbody tr"],
            ["/review/files/trash", "[data-slot=empty-state]"],
            ["/review/linked-folders?project=prj_default", "#linked-folder-inventory"],
          ] as const) {
            // eslint-disable-next-line no-await-in-loop
            await phone.goto(`${server.baseUrl}${route}`);
            // eslint-disable-next-line no-await-in-loop
            await expect(phone.locator(ready).first()).toBeVisible();
            // eslint-disable-next-line no-await-in-loop
            await expectNoSidewaysScroll(phone);
          }
          // eslint-disable-next-line no-await-in-loop
          await phone.goto(`${server.baseUrl}/review/files`);
          // eslint-disable-next-line no-await-in-loop
          await expect(phone.locator("tbody tr")).toHaveCount(1);
          // eslint-disable-next-line no-await-in-loop
          await capture(phone, `files__${theme === "dawn" ? "light" : "dark"}-zh-390`);
        } finally {
          // eslint-disable-next-line no-await-in-loop
          await narrow.close();
        }
      }
    } finally {
      await fixture.stop();
    }
  });
});
