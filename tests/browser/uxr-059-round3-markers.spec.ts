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
 * Impeccable critique, round 3: one marker per comment, in the margin;
 * numbers and cards follow the page in every mode; a repeated phrase names
 * its place; the document card does not move when the mode, the comments
 * drawer or the catalog changes. Requirement ids follow the ledger's UXR-059.
 */

const report = `<!doctype html><title>Risk report</title><h1>Risk report</h1>
<p>Summary paragraph for review.</p>
<h2>Risks</h2><ul><li id="first">Risk one</li><li id="second">Risk two</li></ul>`;

async function seed(fixture: BrowserFixture, key: string): Promise<{artifactId: string; versionId: string}> {
  const published = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: report,
    idempotencyKey: key,
    name: "Risk report",
  });
  return {artifactId: published.body.artifact.id, versionId: published.body.version.id};
}

function reviewUrl(fixture: BrowserFixture, artifactId: string): string {
  return `${fixture.server.baseUrl}/review?${new URLSearchParams({artifact: artifactId, project: "prj_default"})}`;
}

/** The comment cards' numbers and bodies, top to bottom. */
async function cards(page: Page): Promise<string[]> {
  return page.locator("#review-comments-drawer .as-comment-card").evaluateAll((nodes) => nodes.map((node) =>
    `${node.querySelector(".as-comment-card__number")?.textContent ?? "-"} ${node.querySelector(".as-comment-card__body p")?.textContent ?? ""}`));
}

/** The page's margin markers, top to bottom, as their numbers. */
async function markerNumbers(page: Page): Promise<string[]> {
  const markers = page.frameLocator("iframe.as-artifact-frame").locator(".as-reader-marker");
  await expect(markers).toHaveCount(2);
  const placed = await markers.evaluateAll((nodes) => nodes.map((node) => ({n: node.firstChild?.textContent ?? "", y: node.getBoundingClientRect().y})));
  return placed.toSorted((a, b) => a.y - b.y).map((marker) => marker.n);
}

test.describe("UXR-059 impeccable critique round 3", () => {
  test("UXR-059-B: one margin marker per comment, numbered down the page in every mode, a repeated phrase names its place, and the sheet stays put", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top !== window) return;
        localStorage.setItem("artifact-review-mode", "reading");
        // Every violation is written onto the root element, where the test reads it.
        document.addEventListener("securitypolicyviolation", (event) => {
          const root = document.documentElement;
          root.dataset["cspViolations"] = `${root.dataset["cspViolations"] ?? ""}${event.violatedDirective} ${event.sourceFile};`;
        });
      });
      await localLogin(fixture);
      const {artifactId, versionId} = await seed(fixture, "uxr-059-markers-publish");
      // The later passage is commented first, so creation order and page order disagree.
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Risk two"}, artifactId, body: "Second on the page", idempotencyKey: "uxr-059-second-thread", versionId});
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Risk one"}, artifactId, body: "First on the page", idempotencyKey: "uxr-059-first-thread", versionId});
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      const frame = page.frameLocator("iframe.as-artifact-frame");

      // Reading: the margin markers read 1, 2 down the page, the cards follow them,
      // and the marker's label names the comment by its first words.
      await page.getByRole("button", {name: /^Comments/u}).first().click();
      await expect.poll(() => cards(page)).toEqual(["1 First on the page", "2 Second on the page"]);
      expect(await markerNumbers(page)).toEqual(["1", "2"]);
      // The tooltip is drawn on hover and focus; at rest it still describes its marker.
      const tip = frame.locator('.as-reader-marker__tip[role="tooltip"]', {hasText: "Comment 1: First on the page"});
      await expect(tip).toHaveCount(1);
      const tipId = await tip.getAttribute("id");
      await expect(frame.locator(`.as-reader-marker[aria-describedby="${tipId ?? ""}"]`)).toHaveCount(1);
      // The page's own numbered bubble is never drawn on the words.
      const bubbles = await frame.frameLocator("iframe").locator("body").evaluate(() => {
        const host = document.querySelector("[data-plannotator-overlay-host]");
        return [...host?.shadowRoot?.querySelectorAll(".pn-marker") ?? []].filter((node) => getComputedStyle(node).display !== "none").length;
      });
      expect(bubbles).toBe(0);

      // Annotate keeps the order and the numbers, and the sheet keeps its place and height.
      const sheet = page.locator("iframe.as-artifact-frame");
      const reading = await sheet.boundingBox();
      await page.getByRole("button", {name: "Annotate", exact: true}).click();
      await expect(page.locator('.as-comments[data-board-mode="true"]')).toBeVisible();
      await expect.poll(() => cards(page)).toEqual(["1 First on the page", "2 Second on the page"]);
      await page.waitForTimeout(400);
      expect(await sheet.boundingBox()).toEqual(reading);
      await page.getByRole("button", {name: /^Comments/u}).first().click();
      await page.waitForTimeout(400);
      expect(await sheet.boundingBox()).toEqual(reading);
      await page.getByRole("button", {name: /^Comments/u}).first().click();

      // A selection stopping inside a word grows to it, and the composer names
      // which "Risk" it is and the section it sits under. The heading "Risk
      // report" is the first whole-word "Risk", so the second item is the third;
      // "Risks" is a different word and is not counted.
      const second = await frame.frameLocator("iframe").locator("#second").boundingBox();
      if (second === null) throw new Error("The second item is not visible");
      await page.mouse.move(second.x + 1, second.y + second.height / 2);
      await page.mouse.down();
      await page.mouse.move(second.x + 16, second.y + second.height / 2, {steps: 6});
      await page.mouse.up();
      const composer = frame.locator("[data-comment-popover]");
      await expect(composer).toContainText("“Risk” occurrence 3 of 3, under “Risks”");
      await expect(composer.getByRole("button", {name: "Attachments"})).toHaveCount(0);

      // Zod never compiles with eval under the page's policy (round 3, R1).
      expect(await page.locator("html").getAttribute("data-csp-violations")).toBeNull();
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-059-F: a passage the page no longer has keeps its card after the placed ones and gets no marker", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top === window) localStorage.setItem("artifact-review-mode", "annotate");
      });
      await localLogin(fixture);
      const {artifactId, versionId} = await seed(fixture, "uxr-059-lost-publish");
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "A sentence this page never had"}, artifactId, body: "Lost passage", idempotencyKey: "uxr-059-lost-thread", versionId});
      await createThreadOverApi(fixture, {anchor: {htmlAnchor: null, originalText: "Risk two"}, artifactId, body: "Placed passage", idempotencyKey: "uxr-059-placed-thread", versionId});
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      await expect(page.locator("#review-comments-drawer")).toContainText("Lost passage");
      await expect(page.frameLocator("iframe.as-artifact-frame").locator(".as-reader-marker")).toHaveCount(1);
      const bodies = await page.locator("#review-comments-drawer .as-comment-card .as-comment-card__body p").allTextContents();
      expect(bodies.indexOf("Placed passage")).toBeLessThan(bodies.indexOf("Lost passage"));
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
