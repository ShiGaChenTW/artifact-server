import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Page} from "@playwright/test";

import {ApiClient} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/** The four areas, in the order every page's top bar lists them. */
const areas = ["Home", "Files", "Review", "Projects"] as const;

function primary(page: Page) {
  return page.getByRole("navigation", {name: "Primary"});
}

function topBarProject(page: Page) {
  return page.locator(".as-topbar").getByRole("combobox", {name: "Project"});
}

function summaryValue(page: Page, label: string) {
  return page.getByRole("region", {name: "Readings"}).locator(".as-readings__cell")
    .filter({has: page.locator("dt").getByText(label, {exact: true})}).locator(".as-readings__value");
}

/** The project selector sits after the brand and before the area links. */
async function expectSelectorBeforeAreas(page: Page, selector: string): Promise<void> {
  expect(await page.locator(".as-topbar").evaluate((bar, projectSelector) => {
    const project = bar.querySelector(projectSelector);
    const nav = bar.querySelector("nav");
    return project !== null && nav !== null
      && (project.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  }, selector)).toBe(true);
}

test.describe("UXR-022 Top bar", () => {
  let fixture: BrowserFixture;
  let alpha: string;
  let beta: string;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    const client = new ApiClient(fixture.server, fixture.installation.apiToken);
    alpha = await client.createProject("Alpha", "uxr-022-alpha");
    beta = await client.createProject("Beta", "uxr-022-beta");
    const publish = (projectId: string, name: string) => publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: `<!doctype html><title>${name}</title><h1>${name}</h1>`,
      idempotencyKey: `uxr-022-${name.replaceAll(" ", "-")}`,
      name,
      projectId,
    });
    await publish(alpha, "Alpha report");
    await publish(alpha, "Alpha notes");
    await publish(beta, "Beta report");
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-022-B: every page lists the project selector, then Home, Files, Review, Projects, and the top-bar project drives Home and Files", async () => {
    const {page, server} = fixture;

    // Review: its own picker is the top bar's project selector.
    await expect(primary(page).getByRole("link")).toHaveText([...areas]);
    await expect(primary(page).getByRole("link", {name: "Review"})).toHaveAttribute("aria-current", "page");
    await expectSelectorBeforeAreas(page, ".as-project-trigger");

    // Files: no in-page project choice; the top bar's choice filters the list and lands in the URL.
    await primary(page).getByRole("link", {name: "Files"}).click();
    await expect(page).toHaveURL(/\/review\/files/u);
    await expect(primary(page).getByRole("link")).toHaveText([...areas]);
    await expect(primary(page).getByRole("link", {name: "Files"})).toHaveAttribute("aria-current", "page");
    await expectSelectorBeforeAreas(page, ".as-topbar__project");
    await expect(page.getByRole("main").getByRole("combobox", {name: "Project"})).toHaveCount(0);
    await topBarProject(page).selectOption({label: "Alpha"});
    await expect(page).toHaveURL(new RegExp(`project=${alpha}`, "u"));
    await expect(page.getByRole("row").filter({hasText: "Alpha"})).toHaveCount(2);
    await expect(page.getByRole("row").filter({hasText: "Beta report"})).toHaveCount(0);
    // All projects stays available on Files.
    await topBarProject(page).selectOption({label: "All projects"});
    await expect(page.getByRole("row").filter({hasText: "Beta report"})).toHaveCount(1);
    await topBarProject(page).selectOption({label: "Beta"});
    await expect(page.getByRole("row").filter({hasText: "Beta report"})).toHaveCount(1);
    await expect(page.getByRole("row").filter({hasText: "Alpha"})).toHaveCount(0);

    // Trash sits under Files, so Files stays the current area there (ARTSV-17).
    await page.getByRole("navigation", {name: "Files sections"}).getByRole("link", {name: /^Trash/u}).click();
    await expect(page).toHaveURL(new RegExp(`/review/files/trash\\?project=${beta}`, "u"));
    await expect(primary(page).getByRole("link", {name: "Files"})).toHaveAttribute("aria-current", "page");
    await expect(primary(page).getByRole("link", {name: "Home"})).not.toHaveAttribute("aria-current", /.+/u);

    // Home keeps the project chosen on Files; changing it there updates the readings.
    await primary(page).getByRole("link", {name: "Home"}).click();
    await expect(page).toHaveURL(new RegExp(`/review/dashboard\\?project=${beta}`, "u"));
    await expect(primary(page).getByRole("link")).toHaveText([...areas]);
    await expect(primary(page).getByRole("link", {name: "Home"})).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main").getByRole("combobox", {name: "Project"})).toHaveCount(0);
    await expect(topBarProject(page)).toHaveValue(beta);
    await expect(summaryValue(page, "Artifacts")).toHaveText("1");
    await topBarProject(page).selectOption({label: "Alpha"});
    await expect(page).toHaveURL(new RegExp(`project=${alpha}`, "u"));
    await expect(summaryValue(page, "Artifacts")).toHaveText("2");
    // Overview and Storage are Home tabs, so Home stays the current area.
    for (const tab of ["Overview", "Storage"]) {
      // eslint-disable-next-line no-await-in-loop
      await page.getByRole("navigation", {name: "Home sections"}).getByRole("link", {name: tab}).click();
      // eslint-disable-next-line no-await-in-loop
      await expect(page).toHaveURL(new RegExp(`/review/dashboard/${tab.toLowerCase()}\\?project=${alpha}`, "u"));
      // eslint-disable-next-line no-await-in-loop
      await expect(primary(page).getByRole("link", {name: "Home"})).toHaveAttribute("aria-current", "page");
      // eslint-disable-next-line no-await-in-loop
      await expect(primary(page).getByRole("link", {name: "Files"})).not.toHaveAttribute("aria-current", /.+/u);
    }

    // Review opens in the same project.
    await expect(primary(page).getByRole("link", {name: "Review"})).toHaveAttribute("href", `/review?project=${alpha}`);
    await primary(page).getByRole("link", {name: "Review"}).click();
    await expect(page.locator(".as-project-trigger")).toContainText("Alpha");

    // Projects opens the settings list of projects and is marked current; Settings stays marked as its section.
    await primary(page).getByRole("link", {name: "Projects"}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/settings/projects`);
    await expect(primary(page).getByRole("link")).toHaveText([...areas]);
    await expect(primary(page).getByRole("link", {name: "Projects"})).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".as-topbar").getByRole("link", {name: "Settings", exact: true})).toHaveAttribute("aria-current", "true");
    await expectSelectorBeforeAreas(page, ".as-topbar__project");

    // Settings does not reopen the projects list Projects already shows; it opens the next settings page.
    await page.locator(".as-topbar").getByRole("link", {name: "Settings", exact: true}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/settings/mcp`);

    // Other settings pages keep Settings current and Projects unmarked.
    await page.goto(`${server.baseUrl}/review/settings/mcp`);
    await expect(primary(page).getByRole("link")).toHaveText([...areas]);
    await expect(page.locator(".as-topbar").getByRole("link", {name: "Settings", exact: true})).toHaveAttribute("aria-current", "page");
    await expect(primary(page).getByRole("link", {name: "Projects"})).not.toHaveAttribute("aria-current", /.+/u);
    expect((await new AxeBuilder({page}).include(".as-topbar").withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  });

  test("UXR-022-F: a deep link to an unknown project shows not found, never another project's data, and the top bar recovers", async ({browser}) => {
    const {page, server} = fixture;
    await page.goto(`${server.baseUrl}/review/dashboard?project=prj_missing`);
    await expect(page.getByRole("heading", {name: "Project not found"})).toBeVisible();
    await expect(topBarProject(page)).toHaveValue("prj_missing");
    await topBarProject(page).selectOption({label: "All projects"});
    await expect(page).toHaveURL(`${server.baseUrl}/review/dashboard`);
    await expect(page.getByRole("heading", {name: "Project not found"})).toHaveCount(0);
    await expect(summaryValue(page, "Artifacts")).toHaveText("3");

    // At 390 pixels the top bar wraps its areas to a second row instead of scrolling the page sideways.
    const phone = await browser.newContext({viewport: {height: 844, width: 390}});
    try {
      const narrow = await phone.newPage();
      await narrow.goto(server.baseUrl);
      await narrow.goto(`${server.baseUrl}/review/files`);
      await expect(narrow.getByRole("navigation", {name: "主要"}).getByRole("link")).toHaveText(["首頁", "檔案", "審閱", "專案"]);
      await expect(narrow.locator(".as-topbar").getByRole("combobox", {name: "專案"})).toBeVisible();
      expect(await narrow.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    } finally {
      await phone.close();
    }
  });
});
