import {expect, test, type Page} from "@playwright/test";
import {z} from "zod";

import {publishNew} from "../support/publishing.js";
import {createThreadOverApi, listThreadsOverApi} from "./comment-api.js";
import {
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
  type BrowserFixture,
} from "./browser-fixture.js";

/*
 * Impeccable critique, round 2: a selection's anchor is unambiguous (G1) and
 * the board's mode and drawer changes do not move the sheet (N2 to N5).
 * Requirement ids follow the ledger's UXR-058.
 */

const gap = "margin: 0 0 160px";
const report = `<!doctype html><title>Anchor report</title><h1>Anchor report</h1>
<h2>Summary</h2><p id="summary" style="${gap}">Summary paragraph one for review.</p>
<h2>Risk</h2><p id="risk" style="${gap}">Risk <span id="target">one</span></p>`;

async function seed(fixture: BrowserFixture, key: string): Promise<{artifactId: string; versionId: string}> {
  const published = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: report,
    idempotencyKey: key,
    name: "Anchor report",
  });
  return {artifactId: published.body.artifact.id, versionId: published.body.version.id};
}

function reviewUrl(fixture: BrowserFixture, artifactId: string): string {
  return `${fixture.server.baseUrl}/review?${new URLSearchParams({artifact: artifactId, project: "prj_default"})}`;
}

/** Which of the two paragraphs the page's margin marker sits beside, by distance. */
async function markedParagraph(page: Page): Promise<"risk" | "summary"> {
  const frame = page.frameLocator("iframe.as-artifact-frame");
  const marker = frame.locator(".as-reader-marker").first();
  await expect(marker).toBeVisible();
  const inner = frame.frameLocator("iframe");
  const markerBox = await marker.boundingBox();
  const summaryBox = await inner.locator("#summary").boundingBox();
  const riskBox = await inner.locator("#risk").boundingBox();
  if (markerBox === null || summaryBox === null || riskBox === null) throw new Error("The marker or a paragraph is not visible");
  const middle = markerBox.y + markerBox.height / 2;
  return Math.abs(middle - (summaryBox.y + summaryBox.height / 2)) < Math.abs(middle - (riskBox.y + riskBox.height / 2))
    ? "summary"
    : "risk";
}

test.describe("UXR-058 impeccable critique round 2", () => {
  test("UXR-058-B: a selected phrase that occurs twice reopens on the occurrence that was selected", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top === window) localStorage.setItem("artifact-review-mode", "annotate");
      });
      await localLogin(fixture);
      const {artifactId} = await seed(fixture, "uxr-058-anchor-publish");
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      const frame = page.frameLocator("iframe.as-artifact-frame");
      const inner = frame.frameLocator("iframe");
      // A drag over the word, as a reader selects text (a double click would pin the element).
      const word = await inner.locator("#target").boundingBox();
      if (word === null) throw new Error("The selected word is not visible");
      await page.mouse.move(word.x + 1, word.y + word.height / 2);
      await page.mouse.down();
      await page.mouse.move(word.x + word.width - 1, word.y + word.height / 2, {steps: 6});
      await page.mouse.up();
      await frame.getByPlaceholder("Add a comment...", {exact: true}).fill("Which risk is this one?");
      await frame.getByRole("button", {name: "Save", exact: true}).click();
      await expect(page.locator("#review-comments-drawer")).toContainText("Which risk is this one?");

      // The stored anchor names what surrounds the selection, next to the text.
      await expect.poll(async () => (await listThreadsOverApi(fixture, artifactId)).length).toBe(1);
      const [thread] = await listThreadsOverApi(fixture, artifactId);
      const anchor = z.object({originalText: z.string().optional(), textContext: z.object({prefix: z.string().optional()}).optional()}).parse(thread?.anchor);
      expect(anchor.originalText).toBe("one");
      expect(anchor.textContext?.prefix?.endsWith("Risk ")).toBe(true);

      // After a reload the passage and its marker resolve to the Risk paragraph, not the first "one".
      await page.reload();
      expect(await markedParagraph(page)).toBe("risk");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-058-F: an anchor saved before the context was kept still opens, on the first match", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await fixture.context.addInitScript(() => {
        if (window.top === window) localStorage.setItem("artifact-review-mode", "annotate");
      });
      await localLogin(fixture);
      const {artifactId, versionId} = await seed(fixture, "uxr-058-old-anchor-publish");
      await createThreadOverApi(fixture, {
        anchor: {htmlAnchor: null, originalText: "one"},
        artifactId,
        body: "Saved before the context was kept",
        idempotencyKey: "uxr-058-old-anchor-thread",
        versionId,
      });
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      await expect(page.locator("#review-comments-drawer")).toContainText("Saved before the context was kept");
      expect(await markedParagraph(page)).toBe("summary");
      await page.frameLocator("iframe.as-artifact-frame").getByRole("button", {name: "Select comment 1", exact: true}).click();
      await expect(page.locator("[data-board-thread]").first()).toHaveAttribute("aria-current", "true");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("N2: switching between Reading and Annotate leaves the board's view controls where they were", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await localLogin(fixture);
      const {artifactId} = await seed(fixture, "uxr-058-shift-publish");
      const {page} = fixture;
      await page.goto(reviewUrl(fixture, artifactId));
      const view = page.locator(".as-board__controls .as-board__view");
      await expect(view).toBeVisible();
      await page.waitForTimeout(600);
      const reading = await view.boundingBox();
      await page.getByRole("button", {name: "Annotate", exact: true}).click();
      await expect(page.locator('.as-comments[data-board-mode="true"]')).toBeVisible();
      await page.waitForTimeout(600);
      const annotate = await view.boundingBox();
      expect(reading).not.toBeNull();
      expect(annotate?.y).toBe(reading?.y);
      expect(annotate?.x).toBe(reading?.x);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
