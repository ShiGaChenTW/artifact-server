import {expect, test, type Locator, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, openDrawer, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/*
 * UXR-030 browser proof (ARTSV-33): Reading sits on the same whiteboard board
 * as Annotate (grid, centred sheet, widths, zoom, pan, outline card) without
 * the review layer (context, status card, comment cards, connections).
 */
const sections = Array.from({length: 40}, (_, index) =>
  `<h2>Section ${index + 1}</h2><p>${"Report body text that wraps across the line to show the measure. ".repeat(10)}</p>`).join("");
const report = `<!doctype html><html lang="en"><title>Reading board</title><body>
<h1>Reading board</h1>
<a id="live-link" href="#section" onclick="document.body.dataset.link = this.id; return false">Live link</a>
${sections}
</body></html>`;
const notes = "# Board notes\n\nA markdown artifact on the reading board.\n\n## Second heading\n\nMore notes.\n";

const shots = "test-results/reading-board";
const modeButton = (page: Page, name: "Reading" | "Annotate") =>
  page.getByRole("group", {name: "Review mode"}).getByRole("button", {name, exact: true});
const zoomIn = (page: Page) => page.getByRole("button", {name: "Zoom +", exact: true});
const widthSelect = (page: Page) => page.getByRole("combobox", {name: "Original", exact: true});

/** The sheet's place on the board: its gap below the controls and its centring. */
async function sheetGeometry(page: Page) {
  return page.locator(".as-board__sheet").evaluate((sheet) => {
    const box = sheet.getBoundingClientRect();
    const viewport = sheet.parentElement?.getBoundingClientRect();
    const above = document.querySelector(".as-board__controls")?.getBoundingClientRect();
    if (viewport === undefined || above === undefined) throw new Error("Board is incomplete");
    return {
      width: box.width,
      gapBelowViewportTop: box.top - viewport.top,
      gapBelowControls: box.top - above.bottom,
      centreOffset: Math.abs((box.left + box.right) / 2 - (viewport.left + viewport.right) / 2),
      bottomGap: viewport.bottom - box.bottom,
    };
  });
}

/** Steps run one after another, in order. */
async function inOrder<T>(items: readonly T[], step: (item: T) => Promise<void>): Promise<void> {
  await items.reduce<Promise<void>>(async (previous, item) => {
    await previous;
    await step(item);
  }, Promise.resolve());
}

async function zoomToLimit(page: Page): Promise<void> {
  await inOrder(Array.from({length: 18}, (_, index) => index), async () => {await zoomIn(page).click();});
}

async function noSidewaysScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

async function publishReport(fixture: BrowserFixture): Promise<void> {
  await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content: report, idempotencyKey: "uxr-030-reading-report", name: "Reading board"});
}

async function openReview(page: Page, fixture: BrowserFixture): Promise<void> {
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await expect(page.getByRole("navigation", {name: "Document outline"}).getByRole("button", {name: "Section 2", exact: true})).toBeVisible();
}

async function expectTopGap(page: Page): Promise<void> {
  await expect.poll(async () => {
    const geometry = await sheetGeometry(page);
    return geometry.gapBelowControls >= 23.5 && geometry.gapBelowViewportTop >= 23.5;
  }).toBe(true);
}

async function backgroundImage(locator: Locator): Promise<string> {
  return locator.evaluate((node) => getComputedStyle(node).backgroundImage);
}

test.describe("UXR-030 Reading on the whiteboard board", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 900});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-030-B: Reading shows the grid, a centred sheet, widths with per-mode caps, zoom, pan and the outline card without the review layer", async () => {
    const {page} = fixture;
    await publishReport(fixture);
    await openReview(page, fixture);
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");

    // The same board as Annotate: grid surface, controls, outline card.
    await expect(page.locator(".as-board")).toHaveAttribute("data-enabled", "true");
    expect(await backgroundImage(page.locator(".as-board__viewport"))).toContain("radial-gradient");
    await expect(page.getByRole("group", {name: "Board view"})).toBeVisible();
    const outline = page.getByRole("navigation", {name: "Document outline"});
    await expect(outline.getByRole("button", {name: "Reading board", exact: true})).toHaveAttribute("aria-current", "location");

    // Not the review layer: no context, status card, comment cards or connections.
    await expect(page.getByRole("region", {name: "Document context"})).toHaveCount(0);
    await expect(page.getByText("Comment status", {exact: true})).toHaveCount(0);
    await expect(page.locator(".as-board-connections")).toHaveCount(0);
    await expect(page.locator("[data-board-thread]")).toHaveCount(0);
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    await expectTopGap(page);
    await page.screenshot({animations: "disabled", path: `${shots}/reading-dark-1440.png`});

    // The artifact stays live in Reading on the board.
    const artifact = page.frameLocator(".as-artifact-frame").frameLocator("iframe");
    await artifact.locator("#live-link").click();
    await expect(artifact.locator("body")).toHaveAttribute("data-link", "live-link");

    // The outline card scrolls the document and tracks the section.
    await outline.getByRole("button", {name: "Section 12", exact: true}).click();
    await expect(outline.getByRole("button", {name: "Section 12", exact: true})).toHaveAttribute("aria-current", "location");

    // Every width mode, zoomed as far as it goes, stays within its display cap,
    // centred, 24 pixels below the controls, at 1440, 1920 and 2560.
    const caps = [[560, 840], [780, 1040], [1040, 1040]] as const;
    await inOrder([1440, 1920, 2560], async (viewportWidth) => {
      await page.setViewportSize({width: viewportWidth, height: 1000});
      await inOrder(caps, async ([mode, cap]) => {
        await widthSelect(page).selectOption(String(mode));
        await zoomToLimit(page);
        await expect.poll(async () => {
          const geometry = await sheetGeometry(page);
          return geometry.width <= cap + 1 && geometry.width >= cap - 1 && geometry.centreOffset <= 2;
        }).toBe(true);
        await expectTopGap(page);
        await page.getByRole("button", {name: "Fit width", exact: true}).click();
        await expect(page.getByRole("status", {name: "Zoom", exact: true})).toHaveText("100%");
        await expect.poll(async () => (await sheetGeometry(page)).width).toBeCloseTo(mode, 0);
        await expectTopGap(page);
      });
      await widthSelect(page).selectOption("780");
      await zoomToLimit(page);
      await page.screenshot({animations: "disabled", path: `${shots}/reading-dark-${viewportWidth}.png`});
      await page.getByRole("button", {name: "Fit width", exact: true}).click();
    });

    // Zoom out keeps the top gap; free view pans and Centered returns.
    await page.setViewportSize({width: 1440, height: 900});
    await page.getByRole("button", {name: "Zoom −", exact: true}).click();
    await page.getByRole("button", {name: "Zoom −", exact: true}).click();
    await expect(page.getByRole("status", {name: "Zoom", exact: true})).toHaveText("80%");
    await expectTopGap(page);
    await page.getByRole("button", {name: "Free view", exact: true}).click();
    const handle = page.getByRole("button", {name: "Move document (arrow keys)", exact: true});
    await handle.focus();
    await handle.press("ArrowRight");
    await handle.press("ArrowUp");
    await expect(page.locator(".as-board__sheet")).toHaveAttribute("style", /translate\(10px, 0px\)/u);
    await page.getByRole("button", {name: "Centered", exact: true}).click();
    await expect(page.locator(".as-board__sheet")).toHaveAttribute("style", /translate\(0px, 0px\)/u);
    await expectTopGap(page);

    // Control and the wheel over the artifact zoom the board in Reading too.
    const before = await page.getByRole("status", {name: "Zoom", exact: true}).textContent();
    await artifact.locator("h1").hover({force: true});
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -80);
    await page.keyboard.up("Control");
    await expect(page.getByRole("status", {name: "Zoom", exact: true})).not.toHaveText(before ?? "");

    // The board keeps its width and zoom across modes; Annotate adds the review layer.
    await widthSelect(page).selectOption("560");
    const zoomBefore = await page.getByRole("status", {name: "Zoom", exact: true}).textContent();
    const frame = await page.locator("iframe.as-artifact-frame").elementHandle();
    await modeButton(page, "Annotate").click();
    expect(await page.locator("iframe.as-artifact-frame").evaluate((node, previous) => node === previous, frame)).toBe(true);
    await expect(widthSelect(page)).toHaveValue("560");
    await expect(page.getByRole("status", {name: "Zoom", exact: true})).toHaveText(zoomBefore ?? "");
    await expect(page.getByText("Comment status", {exact: true})).toBeVisible();
    // Annotate adds the context toggle to the board controls (UXR-040).
    await expect(page.getByRole("button", {name: "Expand context", exact: true})).toBeVisible();
    await page.getByRole("button", {name: "Expand context", exact: true}).click();
    await expect(page.getByRole("region", {name: "Document context"})).toBeVisible();
    await expectTopGap(page);
    await modeButton(page, "Reading").click();
    await expect(page.getByRole("region", {name: "Document context"})).toHaveCount(0);
    await expect(page.getByRole("button", {name: /^(?:Expand|Collapse) context$/u})).toHaveCount(0);
    await expect(page.getByText("Comment status", {exact: true})).toHaveCount(0);
    await expect(outline).toBeVisible();
    await expectTopGap(page);

    // Light theme and another palette keep the same board.
    await page.getByRole("button", {name: "Fit width", exact: true}).click();
    await widthSelect(page).selectOption("780");
    await page.getByRole("button", {name: "Use light theme", exact: true}).click();
    await expectTopGap(page);
    await page.screenshot({animations: "disabled", path: `${shots}/reading-light-1440.png`});
    await page.screenshot({animations: "disabled", clip: {x: 0, y: 40, width: 900, height: 220}, path: `${shots}/reading-light-top-gap.png`});
    await page.getByRole("combobox", {name: "Color palette", exact: true}).selectOption("borderloop");
    expect(await backgroundImage(page.locator(".as-board__viewport"))).toContain("radial-gradient");
    await page.screenshot({animations: "disabled", path: `${shots}/reading-light-borderloop-1440.png`});
    await page.getByRole("button", {name: "Use dark theme", exact: true}).click();
    await page.screenshot({animations: "disabled", path: `${shots}/reading-dark-borderloop-1440.png`});
    await page.getByRole("combobox", {name: "Color palette", exact: true}).selectOption("reader");
    await page.screenshot({animations: "disabled", clip: {x: 0, y: 40, width: 900, height: 220}, path: `${shots}/reading-dark-top-gap.png`});
  });

  test("UXR-030-F: narrow screens, a very long document, the markdown source view, shortcuts and full screen keep Reading usable", async () => {
    const {page} = fixture;
    await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content: notes, idempotencyKey: "uxr-030-reading-notes", mediaType: "text/markdown", name: "Board notes", path: "notes.md"});
    await publishReport(fixture);
    await openReview(page, fixture);

    // A very long document scrolls inside its sheet; the sheet stays inside the board.
    const geometry = await sheetGeometry(page);
    expect(geometry.bottomGap).toBeGreaterThanOrEqual(23);
    await expect(page.getByRole("navigation", {name: "Document outline"}).getByRole("button", {name: "Section 40", exact: true})).toBeAttached();

    // Shortcuts are unchanged: T opens the catalog, C the comments drawer, V the version drawer.
    await page.locator(".as-preview-panel").focus();
    await page.keyboard.press("t");
    await expect(page.getByRole("complementary", {name: "Artifact catalog"})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator(".as-preview-panel").focus();
    await page.keyboard.press("c");
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await expect(page.locator("#review-comments-drawer").getByText("Comments can't be started while reading.", {exact: false})).toBeVisible();
    await expectTopGap(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#review-comments-drawer")).toBeHidden();

    // The markdown artifact keeps its Rendered / Source switch on the sheet.
    await openDrawer(page, "catalog");
    await page.getByRole("button", {name: /Board notes/u}).first().click();
    await page.keyboard.press("Escape");
    const markdownBar = page.getByRole("group", {name: "Markdown view"});
    await expect(markdownBar).toBeVisible();
    await expect(page.locator(".as-board__sheet .as-markdown-preview__bar")).toHaveCount(1);
    await markdownBar.getByRole("button", {name: "Source", exact: true}).click();
    await expect(page.locator(".as-board__sheet")).toContainText("A markdown artifact on the reading board.");
    await expect(page.locator(".as-board")).toHaveAttribute("data-enabled", "true");
    await expectTopGap(page);
    await page.screenshot({animations: "disabled", path: `${shots}/reading-markdown-source-1440.png`});
    await markdownBar.getByRole("button", {name: "Rendered", exact: true}).click();
    await expect(page.getByRole("navigation", {name: "Document outline"}).getByRole("button", {name: "Second heading", exact: true})).toBeVisible();

    // Full screen gives the whole stage to the artifact, as before, and returns to the board.
    await page.locator(".as-preview-panel").focus();
    await page.keyboard.press("f");
    await expect(page.locator(".as-app")).toHaveAttribute("data-focus-mode", "true");
    await expect(page.locator(".as-board")).toHaveAttribute("data-enabled", "false");
    await page.keyboard.press("Escape");
    await expect(page.locator(".as-app")).toHaveAttribute("data-focus-mode", "false");
    await expect(page.locator(".as-board")).toHaveAttribute("data-enabled", "true");

    // Narrow: no sideways scroll, the sheet keeps its gap, and the outline is a row.
    await page.setViewportSize({width: 390, height: 844});
    await expect.poll(() => noSidewaysScroll(page)).toBe(true);
    await expect.poll(async () => (await sheetGeometry(page)).gapBelowViewportTop).toBeGreaterThanOrEqual(23.5);
    await expect(page.getByRole("navigation", {name: "Document outline"})).toBeVisible();
    await zoomToLimit(page);
    await expect.poll(async () => (await sheetGeometry(page)).gapBelowViewportTop).toBeGreaterThanOrEqual(23.5);
    await page.getByRole("button", {name: "Fit width", exact: true}).click();
    await page.locator(".as-board__controls").evaluate((node) => {node.scrollLeft = 0;});
    await page.screenshot({animations: "disabled", path: `${shots}/reading-dark-390.png`});
    // On a phone the theme switch sits in the top bar's More menu (ARTSV-34).
    await page.locator(".as-topbar").getByRole("button", {name: "More actions", exact: true}).click();
    await page.getByRole("dialog", {name: "More actions"}).getByRole("button", {name: "Use light theme", exact: true}).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/u);
    // The artifact frame repaints for the new theme before the evidence capture.
    await page.waitForTimeout(600);
    await page.screenshot({animations: "disabled", path: `${shots}/reading-light-390.png`});

    // A phone offers Reading only (UXR-031); on a narrow window above phone
    // width, switching to Annotate and back restores the reading board.
    await expect(page.getByRole("note").filter({hasText: "Annotate on a desktop"})).toBeVisible();
    await expect(page.getByRole("group", {name: "Review mode"})).toHaveCount(0);
    await page.setViewportSize({width: 700, height: 844});
    await modeButton(page, "Annotate").click();
    await expect(page.getByRole("button", {name: "Expand context", exact: true})).toBeVisible();
    await modeButton(page, "Reading").click();
    await expect(page.getByRole("button", {name: "Expand context", exact: true})).toHaveCount(0);
    await expect.poll(() => noSidewaysScroll(page)).toBe(true);
    await expect.poll(async () => (await sheetGeometry(page)).gapBelowViewportTop).toBeGreaterThanOrEqual(23.5);
  });
});
