import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {createThreadOverApi} from "./comment-api.js";
import {
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
  type BrowserFixture,
} from "./browser-fixture.js";

/*
 * Impeccable critique, round 4: the review page's frame. The open catalog
 * takes the board rail it covers out of the tab order (T1/T2); Annotate counts
 * the catalog and comments as Reading does and leaves no empty strip under the
 * board, while the sheet stays put (S3); the catalog's filter row is one 44px
 * touch row at phone width (S14); its badge reads "N unresolved" (S7); the
 * filter trigger names an applied filter (Q16); and inspector tabs count only
 * what they hold (Q35). Requirement ids follow the ledger's UXR-062.
 */

const report = `<!doctype html><title>Risk report</title><h1>Risk report</h1>
<p>Summary paragraph for review.</p><ul><li>Risk one</li><li>Risk two</li></ul>`;

async function seed(fixture: BrowserFixture, key: string, name: string): Promise<{artifactId: string; versionId: string}> {
  const published = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: report.replace("Risk report</h1>", `${name}</h1>`),
    idempotencyKey: key,
    name,
  });
  return {artifactId: published.body.artifact.id, versionId: published.body.version.id};
}

function reviewUrl(fixture: BrowserFixture, artifactId: string): string {
  return `${fixture.server.baseUrl}/review?${new URLSearchParams({artifact: artifactId, project: "prj_default"})}`;
}

const titlebar = (page: Page) => page.locator(".as-titlebar");
const catalogCount = (page: Page) => titlebar(page).locator(".as-catalog-trigger .as-bar-button__count");
const commentsCount = (page: Page) => titlebar(page).getByRole("button", {name: /^Comments/u}).locator(".as-bar-button__count");

test.describe("UXR-062 impeccable critique round 4, the review frame", () => {
  test("UXR-062-B: the open catalog takes the board rail out of reach, Annotate counts like Reading with no strip under the board, the sheet stays put, and the catalog and inspector name their counts and filter", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top === window) localStorage.setItem("artifact-review-mode", "reading");
      });
      await localLogin(fixture);
      await seed(fixture, "uxr-061-chrome-plain", "Plain report");
      const {artifactId, versionId} = await seed(fixture, "uxr-061-chrome-commented", "Commented report");
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Risk one"}, artifactId, body: "First point", idempotencyKey: "uxr-061-chrome-thread-1", versionId});
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Risk two"}, artifactId, body: "Second point", idempotencyKey: "uxr-061-chrome-thread-2", versionId});
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Commented report");

      // S3: the same counts in Reading and Annotate, and the sheet keeps its box.
      await expect(catalogCount(page)).toHaveText("2");
      await expect(commentsCount(page)).toHaveText("2");
      const sheet = page.locator("iframe.as-artifact-frame");
      await page.waitForTimeout(400);
      const reading = await sheet.boundingBox();
      await page.getByRole("button", {name: "Annotate", exact: true}).click();
      await expect(page.locator('.as-comments[data-board-mode="true"]')).toBeVisible();
      await expect(catalogCount(page)).toHaveText("2");
      await expect(commentsCount(page)).toHaveText("2");
      await expect(titlebar(page).locator(".as-bar-button__count-held")).toHaveCount(0);
      await page.waitForTimeout(400);
      expect(await sheet.boundingBox()).toEqual(reading);
      // No strip of empty paper under the board: the board reaches the window's bottom.
      const boardBottom = await page.locator(".as-preview-panel").evaluate((node) => node.getBoundingClientRect().bottom);
      expect(Math.round(boardBottom)).toBe(900);
      await page.getByRole("button", {name: "Reading", exact: true}).click();
      await page.waitForTimeout(400);
      expect(await sheet.boundingBox()).toEqual(reading);

      // T1/T2: the catalog covers the rail, so the rail leaves the tab order and fades.
      await page.getByRole("button", {name: "Annotate", exact: true}).click();
      const rail = page.locator(".as-board__rail");
      await expect(rail).not.toHaveAttribute("inert", /.*/u);
      await titlebar(page).locator(".as-catalog-trigger").click();
      const catalog = page.locator("#review-catalog-drawer");
      await expect(catalog).toBeVisible();
      await expect(rail).toHaveAttribute("inert", "");
      await expect(rail).toHaveAttribute("aria-hidden", "true");
      await expect.poll(() => rail.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeCloseTo(0.4, 2);
      // Tabbing from the catalog's last control never lands inside the rail.
      const landedInRail: boolean[] = [];
      await catalog.locator("button, input, select").last().focus();
      for (let step = 0; step < 12; step += 1) {
        // eslint-disable-next-line no-await-in-loop
        await page.keyboard.press("Tab");
        // eslint-disable-next-line no-await-in-loop
        landedInRail.push(await page.evaluate(() => document.activeElement?.closest(".as-board__rail") !== null));
      }
      expect(landedInRail).not.toContain(true);

      // S7: the catalog badge counts what is unresolved.
      await expect(catalog.locator("[data-open-count]")).toHaveText("2 unresolved");

      // Q16: an applied filter is named on the trigger; none keeps the plain label.
      const trigger = catalog.locator(".as-catalog-filter-trigger");
      await expect(trigger).toHaveText("All artifacts");
      await trigger.click();
      const popover = page.getByRole("dialog", {name: "Filter artifacts"});
      await popover.getByRole("radio", {name: "With comments"}).check();
      await expect(trigger).toHaveText("Filter: With comments");
      await page.keyboard.press("Escape");

      // Closing the catalog gives the rail back.
      await titlebar(page).locator(".as-catalog-trigger").click();
      await expect(catalog).toBeHidden();
      await expect(rail).not.toHaveAttribute("inert", /.*/u);
      await expect(rail).not.toHaveAttribute("aria-hidden", /.*/u);
      await expect.poll(() => rail.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(1);

      // Q35: the inspector's tabs count what they hold.
      await page.getByRole("button", {name: "Reading", exact: true}).click();
      await titlebar(page).locator(".as-version-trigger").click();
      await expect(page.getByRole("tab", {name: /^Versions/u})).toHaveText("Versions1");
      await expect(page.getByRole("tab", {name: /^Files/u})).toHaveText("Files1");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-062-F: in Traditional Chinese at 390 pixels the filter row is one 44px row, the badge reads 則未解決, a filter is named, and an empty count shows no number", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 844, width: 390}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top !== window) return;
        localStorage.setItem("artifact-review-locale", "zh-TW");
        localStorage.setItem("artifact-review-theme", "moon");
      });
      await localLogin(fixture);
      const {artifactId, versionId} = await seed(fixture, "uxr-061-chrome-phone", "Phone report");
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Risk one"}, artifactId, body: "Only point", idempotencyKey: "uxr-061-chrome-phone-thread", versionId});
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Phone report");
      await titlebar(page).locator(".as-catalog-trigger").click();
      const catalog = page.locator("#review-catalog-drawer");
      await expect(catalog).toBeVisible();
      const trigger = catalog.locator(".as-catalog-filter-trigger");
      const heights = await catalog.locator(".as-catalog-query-controls").evaluate((row) =>
        [...row.querySelectorAll(".as-catalog-filter-trigger, select")].map((node) => Math.round(node.getBoundingClientRect().height)));
      expect(heights).toEqual([44, 44]);
      await expect(catalog.locator("[data-open-count]")).toHaveText("1 則未解決");
      await expect(trigger).toHaveText("全部 Artifact");
      await trigger.click();
      await page.getByRole("dialog", {name: "篩選 Artifact"}).getByRole("radio", {name: "沒有留言"}).check();
      await expect(trigger).toHaveText("篩選：沒有留言");
      // With every artifact filtered out the catalog count holds no number.
      await expect(catalogCount(page)).toHaveCount(0);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
