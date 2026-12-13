import {expect, test, type Locator, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
  type BrowserFixture,
} from "./browser-fixture.js";

async function seed(fixture: BrowserFixture): Promise<string> {
  const published = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: "<!doctype html><title>Review report</title><h1>Review report</h1><p>Evidence and next steps for the readable width.</p><h2>Findings</h2><p>One paragraph.</p>",
    idempotencyKey: "uxr-054-report-publish",
    name: "Review report with a long enough name to need two lines on a phone",
  });
  return published.body.artifact.id;
}

/** The visible controls' heights, all read in one pass so a re-render cannot detach one between the listing and its measure. */
async function heights(controls: Locator): Promise<readonly number[]> {
  return controls.evaluateAll((elements) => elements.flatMap((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden" ? [box.height] : [];
  }));
}

async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.describe("UXR-054 impeccable critique rounds", () => {
  test("UXR-054-B: a medium window keeps the sheet readable, and a touch phone keeps every area, filter entry and Review control in reach", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 768, width: 1024}});
    try {
      await localLogin(fixture);
      const artifactId = await seed(fixture);
      const reviewPath = `/review?${new URLSearchParams({artifact: artifactId, project: "prj_default"})}`;
      const {page, server} = fixture;
      await page.goto(`${server.baseUrl}${reviewPath}`);
      await page.getByRole("button", {name: "Annotate", exact: true}).click();
      await expect(page.locator('.as-comments[data-board-mode="true"]')).toBeVisible();
      await expect.poll(async () => (await page.locator("iframe").first().boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(560);

      // The phone keeps the default language, Traditional Chinese.
      const phone = await browser.newContext({hasTouch: true, isMobile: true, viewport: {height: 844, width: 390}});
      try {
        await phone.addCookies(await fixture.context.cookies());
        const touch = await phone.newPage();
        await touch.goto(`${server.baseUrl}${reviewPath}`);
        await expect(touch.locator(".as-bottombar")).toBeVisible();
        const controls = await heights(touch.locator(".as-titlebar .as-bar-button, .as-bottombar .as-bar-button"));
        expect(controls.length).toBeGreaterThan(5);
        expect(Math.min(...controls)).toBeGreaterThanOrEqual(44);
        const areas = touch.locator(".as-topbar__nav a");
        await expect(areas).toHaveCount(4);
        // Sideways only: the link may sit under the bar's one-pixel rule.
        const lastArea = await areas.last().boundingBox();
        const navigation = await touch.locator(".as-topbar__nav").boundingBox();
        expect((lastArea?.x ?? 0) + (lastArea?.width ?? 0)).toBeLessThanOrEqual((navigation?.x ?? 0) + (navigation?.width ?? 0) + 0.5);

        await touch.goto(`${server.baseUrl}/review/files`);
        await expect(touch.getByRole("searchbox")).toBeVisible();
        await expect(touch.getByRole("combobox", {name: "排序"})).toBeVisible();
        await expect(touch.getByRole("button", {name: "資料夾", exact: true})).toBeVisible();
        const kind = touch.getByRole("combobox", {name: "類型"});
        await expect(kind).toBeHidden();
        await touch.getByRole("button", {name: /^篩選/u}).click();
        await expect(kind).toBeVisible();
      } finally {
        await phone.close();
      }
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-054-F: a phone table keeps the name readable, an empty filter result offers a reset, selecting never moves rows, and keyboard focus is drawn", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 844, width: 390}});
    try {
      await localLogin(fixture);
      await seed(fixture);
      const {page, server} = fixture;
      await page.goto(`${server.baseUrl}/review/dashboard/overview`);
      const name = page.locator(".as-project-files .as-files-name").first();
      await expect(name).toBeVisible();
      expect((await name.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(150);
      expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);

      await page.goto(`${server.baseUrl}/review/files?search=nothing-matches-this`);
      await page.getByRole("button", {name: "Reset these filters"}).click();
      const row = page.locator("tbody tr").first();
      await expect(row).toBeVisible();

      await page.setViewportSize({height: 900, width: 1280});
      const before = (await row.boundingBox())?.y ?? 0;
      const checkbox = row.getByRole("checkbox");
      await checkbox.check();
      await expect(page.getByRole("toolbar", {name: "Selection actions"})).toBeVisible();
      expect((await row.boundingBox())?.y ?? 0).toBe(before);

      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await checkbox.focus();
      expect(await checkbox.evaluate((node) => getComputedStyle(node).outlineStyle)).toBe("solid");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
