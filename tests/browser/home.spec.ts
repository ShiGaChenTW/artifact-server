import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/**
 * The head's tabs on a local installation, by area (ARTSV-17): Home holds the
 * dashboard views and Files holds all files and the trash.
 */
const tabs = [
  {area: "Files", name: "All", path: "/review/files", sections: "Files sections"},
  {area: "Files", name: "Trash", path: "/review/files/trash", sections: "Files sections"},
  {area: "Home", name: "Activity", path: "/review/dashboard", sections: "Home sections"},
  {area: "Home", name: "Overview", path: "/review/dashboard/overview", sections: "Home sections"},
  {area: "Home", name: "Storage", path: "/review/dashboard/storage", sections: "Home sections"},
] as const;

function summaryValue(page: Page, label: string) {
  return page.getByRole("region", {name: "Summary"}).locator(".as-home-summary__cell")
    .filter({has: page.locator("dt").getByText(label, {exact: true})}).locator("dd");
}

test.describe("UXR-019 Home", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<main>Home report</main>",
      idempotencyKey: "home-browser-report",
      name: "Home report",
    });
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-019-B: every Home and Files tab shares one head, scope, and summary", async () => {
    const {page} = fixture;
    const primary = page.getByRole("navigation", {name: "Primary"});
    // The areas themselves are UXR-022; Files opens the file list.
    await expect(primary.getByRole("link")).toHaveText(["Home", "Files", "Review", "Projects"]);
    await primary.getByRole("link", {name: "Files"}).click();
    await expect(page).toHaveURL(/\/review\/files/u);

    // Each area's tab row lists only its own views (UXR-024 owns the split itself).
    await expect(page.getByRole("navigation", {name: "Files sections"}).getByRole("link")).toHaveCount(2);
    // Neither the files toolbar nor the head repeats the top bar's project choice.
    await expect(page.getByRole("main").getByRole("combobox", {name: "Project"})).toHaveCount(0);

    // A window chosen on one tab follows every tab link of its area and
    // survives a refresh. The top bar's area links carry only the project
    // (UXR-022), so the window is chosen again after moving to Home.
    await page.getByRole("button", {name: "7 days"}).click();
    await expect(page).toHaveURL(/window=7d/u);
    for (const tab of tabs) {
      const sections = page.getByRole("navigation", {name: tab.sections});
      // Each tab is a separate page load; they are visited in order.
      // eslint-disable-next-line no-await-in-loop
      if (await sections.count() === 0) {
        // eslint-disable-next-line no-await-in-loop
        await primary.getByRole("link", {name: tab.area}).click();
        // eslint-disable-next-line no-await-in-loop
        await expect(primary.getByRole("link", {name: tab.area})).toHaveAttribute("aria-current", "page");
        // eslint-disable-next-line no-await-in-loop
        await page.getByRole("button", {name: "7 days"}).click();
      }
      // eslint-disable-next-line no-await-in-loop
      await sections.getByRole("link", {name: new RegExp(`^${tab.name}`, "u")}).click();
      // eslint-disable-next-line no-await-in-loop
      await expect(page).toHaveURL(new RegExp(`${tab.path}\\?(?:.*&)?window=7d`, "u"));
      // eslint-disable-next-line no-await-in-loop
      await expect(page.getByRole("heading", {level: 1, name: tab.area})).toBeVisible();
      // eslint-disable-next-line no-await-in-loop
      await expect(sections.getByRole("link", {name: new RegExp(`^${tab.name}`, "u")})).toHaveAttribute("aria-current", "page");
      // eslint-disable-next-line no-await-in-loop
      await expect(page.getByRole("button", {name: "7 days"})).toHaveAttribute("aria-pressed", "true");
      // eslint-disable-next-line no-await-in-loop
      await expect(summaryValue(page, "Artifacts")).toHaveText("1");
    }
    await page.reload();
    await expect(page.getByRole("button", {name: "7 days"})).toHaveAttribute("aria-pressed", "true");
    expect((await new AxeBuilder({page}).include("main").withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  });

  test("UXR-019-F: unreadable insights leave the file list working and never read as zeros", async ({browser}) => {
    const {page} = fixture;
    await page.route("**/api/v1/insights?*", (route) => route.fulfill({
      json: {error: {code: "INTERNAL_ERROR", message: "Insights failed."}},
      status: 500,
    }));
    await page.goto(`${fixture.server.baseUrl}/review/files`);
    await expect(page.getByRole("row").filter({hasText: "Home report"})).toHaveCount(1);
    await expect(summaryValue(page, "Artifacts")).toHaveText("Unavailable");
    await expect(summaryValue(page, "Stored")).toHaveText("Unavailable");

    // A 390-pixel phone keeps the head and summary inside the page width.
    const phone = await browser.newContext({viewport: {height: 844, width: 390}});
    try {
      const narrow = await phone.newPage();
      await narrow.goto(fixture.server.baseUrl);
      await narrow.goto(`${fixture.server.baseUrl}/review/dashboard`);
      await expect(narrow.getByRole("heading", {level: 1, name: "首頁"})).toBeVisible();
      await expect(narrow.getByRole("region", {name: "摘要"})).toBeVisible();
      expect(await narrow.evaluate(() => {
        const scroller = document.querySelector(".as-page__scroll");
        return document.documentElement.scrollWidth <= window.innerWidth &&
          (scroller === null || scroller.scrollWidth <= scroller.clientWidth);
      })).toBe(true);
    } finally {
      await phone.close();
    }
  });
});
