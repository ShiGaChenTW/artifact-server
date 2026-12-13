import {expect, test, type FrameLocator, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {createThreadOverApi} from "./comment-api.js";
import {
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
  type BrowserFixture,
} from "./browser-fixture.js";

/*
 * Impeccable critique, round 4, the review frame: a saved comment's card comes
 * into view and is announced (S1); the composer never covers the selected line
 * or its neighbours (S2); markers for one line sit side by side (S4); the dark
 * theme's wash is as plain on the white sheet as the light one (S6); a marker's
 * label never reaches over the line above (S13). Requirement ids follow UXR-061.
 */

const items = Array.from({length: 14}, (_, index) => `<li id="item-${index + 1}">Item number ${index + 1} of the list</li>`).join("");
const report = `<!doctype html><title>Long list</title><h1>Long list</h1>
<p id="shared">Alpha beta gamma delta epsilon on one line.</p><ul>${items}</ul>`;
/** A passage near the sheet's foot, so the composer has no room below it. */
const footReport = `<!doctype html><title>Foot</title><div style="height:560px"></div>
<p id="foot">Closing passage at the foot of the sheet.</p><div style="height:40px"></div>`;

async function seed(fixture: BrowserFixture, key: string, content: string): Promise<{artifactId: string; versionId: string}> {
  const published = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content,
    idempotencyKey: key,
    name: "Round 4 frame",
  });
  return {artifactId: published.body.artifact.id, versionId: published.body.version.id};
}

function reviewUrl(fixture: BrowserFixture, artifactId: string): string {
  return `${fixture.server.baseUrl}/review?${new URLSearchParams({artifact: artifactId, project: "prj_default"})}`;
}

interface Box {readonly x: number; readonly y: number; readonly width: number; readonly height: number}

/** Selects the first word of an element in the artifact by dragging over it. */
async function selectWord(page: Page, inner: FrameLocator, selector: string): Promise<Box> {
  const box = await inner.locator(selector).boundingBox();
  if (box === null) throw new Error(`${selector} is not visible`);
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + box.height / 2, {steps: 6});
  await page.mouse.up();
  return box;
}

/** The composer covers neither the selected line nor one line above or below it. */
function clearOfLines(composer: Box, line: Box): boolean {
  const bandTop = line.y - line.height;
  const bandBottom = line.y + 2 * line.height;
  const verticallyClear = composer.y >= bandBottom || composer.y + composer.height <= bandTop;
  const horizontallyClear = composer.x >= line.x + 20 || composer.x + composer.width <= line.x;
  return verticallyClear || horizontallyClear;
}

/** The wash's distance from white, as the share of light it takes away. */
async function washDepth(page: Page): Promise<number> {
  return page.frameLocator("iframe.as-artifact-frame").frameLocator("iframe").locator("body").evaluate(() => {
    const host = document.querySelector("[data-plannotator-overlay-host]");
    const wash = host?.shadowRoot?.querySelector(".pn-hl-comment");
    if (!(wash instanceof Element)) return -1;
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (context === null) return -1;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 1, 1);
    context.fillStyle = getComputedStyle(wash).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    const [r = 1, g = 1, b = 1] = Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3),
      (value) => value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    return 1 - (0.2126 * r + 0.7152 * g + 0.0722 * b);
  });
}

test.describe("UXR-061 impeccable critique round 4, review frame", () => {
  test("UXR-061-B: a saved comment is brought into view and announced, the composer clears its lines, one line's markers sit side by side, and labels stay off the line above", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top === window) localStorage.setItem("artifact-review-mode", "annotate");
      });
      await localLogin(fixture);
      const {artifactId, versionId} = await seed(fixture, "uxr-061-frame-publish", report);
      await Promise.all(Array.from({length: 12}, (_, index) => createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: `Item number ${index + 1} of`}, artifactId, body: `Note on item ${index + 1}`, idempotencyKey: `uxr-061-frame-item-thread-${index + 1}`, versionId})));
      // Two passages on one line (S4).
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Alpha beta"}, artifactId, body: "First on the line", idempotencyKey: "uxr-061-frame-alpha-thread", versionId});
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "delta epsilon"}, artifactId, body: "Second on the line", idempotencyKey: "uxr-061-frame-delta-thread", versionId});
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      const frame = page.frameLocator("iframe.as-artifact-frame");
      const inner = frame.frameLocator("iframe");
      await expect(page.locator('.as-comments[data-board-mode="true"]')).toBeVisible();
      await expect(frame.locator(".as-reader-marker")).toHaveCount(14);

      // S4: the two markers of the shared line share its row, 4px apart, and
      // no marker sits more than a marker's height below its own row.
      const markerBoxes = await Promise.all((await frame.locator(".as-reader-marker").all()).map((marker) => marker.boundingBox()));
      const lineMarkers = markerBoxes
        .filter((box) => box !== null)
        .map((box) => ({left: box.x, right: box.x + box.width, top: box.y}))
        .toSorted((a, b) => a.top - b.top || b.left - a.left)
        .slice(0, 2);
      const [outer, inside] = lineMarkers;
      if (outer === undefined || inside === undefined) throw new Error("Two markers expected");
      expect(inside.top).toBe(outer.top);
      expect(outer.left - inside.right).toBe(4);
      const shared = await inner.locator("#shared").boundingBox();
      if (shared === null) throw new Error("The shared line is not visible");
      expect(Math.abs(outer.top - shared.y)).toBeLessThan(shared.height);

      // S13: the label shown on hover starts no higher than its marker, which
      // is never above its passage's line.
      const first = frame.locator(".as-reader-marker").first();
      await first.hover();
      const tip = first.locator(".as-reader-marker__tip");
      await expect(tip).toBeVisible();
      const [tipBox, markerBox] = await Promise.all([tip.boundingBox(), first.boundingBox()]);
      if (tipBox === null || markerBox === null) throw new Error("The marker label is not visible");
      expect(tipBox.y).toBeGreaterThanOrEqual(markerBox.y - 0.5);
      expect(tipBox.y).toBeGreaterThanOrEqual(shared.y - 0.5);
      await page.mouse.move(0, 0);

      // S2: the composer covers neither the selected line nor its neighbours.
      const line = await selectWord(page, inner, "#item-14");
      const composer = frame.locator("[data-comment-popover]");
      await expect(composer).toBeVisible();
      await page.waitForTimeout(300);
      const composerBox = await composer.boundingBox();
      if (composerBox === null) throw new Error("The composer is not visible");
      expect(clearOfLines(composerBox, line)).toBe(true);

      // S1: the new card is brought into the panel's view, marked, and announced.
      await composer.locator("textarea").fill("A note saved last");
      await composer.getByRole("button", {name: "Save", exact: true}).click();
      const card = page.locator("#review-comments-drawer .as-comment-card", {hasText: "A note saved last"});
      await expect(card).toHaveAttribute("data-just-added", "true");
      await expect(card).toBeInViewport();
      await expect(page.locator("[data-comment-added-status]")).toHaveText("Comment 15 added");
      await expect(card).not.toHaveAttribute("data-just-added", "true", {timeout: 4000});
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-061-F: with no room below, the composer opens above the passage's lines; the dark theme's wash is no fainter than the light one's", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top === window) localStorage.setItem("artifact-review-mode", "annotate");
      });
      await localLogin(fixture);
      const {artifactId, versionId} = await seed(fixture, "uxr-061-foot-publish", footReport);
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Closing passage"}, artifactId, body: "Washed", idempotencyKey: "uxr-061-foot-thread", versionId});
      const {page} = fixture;
      const frame = page.frameLocator("iframe.as-artifact-frame");
      const inner = frame.frameLocator("iframe");

      const depthIn = async (theme: "dawn" | "moon"): Promise<number> => {
        await page.evaluate((value) => localStorage.setItem("artifact-review-theme", value), theme);
        await page.reload();
        await expect(frame.locator(".as-reader-marker")).toHaveCount(1);
        await expect.poll(() => washDepth(page)).toBeGreaterThan(0);
        return washDepth(page);
      };
      await page.goto(reviewUrl(fixture, artifactId));
      const light = await depthIn("dawn");
      const dark = await depthIn("moon");
      expect(dark).toBeGreaterThanOrEqual(light - 0.005);

      const foot = await inner.locator("#foot").boundingBox();
      if (foot === null) throw new Error("The foot passage is not visible");
      const sheet = await page.locator("iframe.as-artifact-frame").boundingBox();
      if (sheet === null) throw new Error("The sheet is not visible");
      // The passage sits low enough that a composer below would not fit.
      expect(sheet.y + sheet.height - (foot.y + 2 * foot.height)).toBeLessThan(280);
      const line = await selectWord(page, inner, "#foot");
      const composer = frame.locator("[data-comment-popover]");
      await expect(composer).toBeVisible();
      await page.waitForTimeout(300);
      const composerBox = await composer.boundingBox();
      if (composerBox === null) throw new Error("The composer is not visible");
      expect(clearOfLines(composerBox, line)).toBe(true);
      expect(composerBox.y + composerBox.height).toBeLessThanOrEqual(line.y - line.height + 0.5);

      // S5: on a phone in the dark theme the marker column is the sheet's
      // white, so the plain document's paper reads as one sheet.
      await page.setViewportSize({height: 844, width: 390});
      await page.reload();
      await expect(frame.locator(".as-reader-frame[data-gutter=\"true\"][data-sheet=\"theme\"]")).toBeVisible();
      expect(await frame.locator("html").evaluate((root) => root.classList.contains("light"))).toBe(false);
      expect(await page.locator("html").evaluate((root) => root.classList.contains("dark"))).toBe(true);
      const gutter = await frame.locator(".as-reader-frame").evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(gutter).toBe("rgb(255, 255, 255)");
      // The plain document paints no colour of its own and is not dark-capable,
      // so its paper is the browser's white canvas: the column matches it.
      const paper = await inner.locator("html").evaluate((root) => ({
        background: getComputedStyle(document.body).backgroundColor,
        scheme: getComputedStyle(root).colorScheme,
      }));
      expect(paper.background).toBe("rgba(0, 0, 0, 0)");
      expect(paper.scheme).not.toContain("dark");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
