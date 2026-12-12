import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {boardZoom, zoomReadout} from "./board-controls.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/*
 * UXR-035 browser proof (ARTSV-40): on a phone every board control is in view
 * without a sideways scroll, and the component standard no longer depends on
 * the Reader palette — Borderloop draws the same standard sizes while its
 * board keeps exactly the Reader board's geometry.
 */
const report = `<!doctype html><html lang="en"><title>Board controls</title><body>
<h1>Board controls</h1>
${Array.from({length: 6}, (_, index) => `<h2>Part ${index + 1}</h2><p>${"Body text for the board. ".repeat(20)}</p>`).join("")}
</body></html>`;

type Palette = "borderloop" | "reader";

async function openReview(page: Page, fixture: BrowserFixture, palette: Palette): Promise<void> {
  await page.evaluate((value) => localStorage.setItem("artifact-review-palette", value), palette);
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await expect(page.locator(".as-board")).toHaveAttribute("data-enabled", "true");
  await expect(page.locator("html")).toHaveClass(new RegExp(`\\btheme-${palette}\\b`, "u"));
}

/** Each board control's box, and whether it lies wholly inside the controls row and the window. */
async function controlBoxes(page: Page) {
  return page.locator(".as-board__controls").evaluate((row) => {
    const outer = row.getBoundingClientRect();
    return {
      controls: Array.from(row.children, (control) => {
        const box = control.getBoundingClientRect();
        return {
          name: control.getAttribute("aria-label") ?? (control.textContent ?? "").trim(),
          tag: control.tagName.toLowerCase(),
          inside: box.left >= outer.left - 0.5 && box.right <= outer.right + 0.5 && box.top >= outer.top - 0.5
            && box.bottom <= outer.bottom + 0.5 && box.left >= 0 && box.right <= window.innerWidth,
          box: {height: Math.round(box.height), width: Math.round(box.width)},
        };
      }),
      scrollsSideways: row.scrollWidth > row.clientWidth + 0.5,
      pageScrollsSideways: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

/**
 * The board as a reader sees it, apart from text widths (each palette has its
 * own face): control heights, rows, corners and type, the sheet's geometry and
 * the grid.
 */
async function boardGeometry(page: Page) {
  return page.locator(".as-board").evaluate((board) => {
    const controls = board.querySelector(".as-board__controls");
    const sheet = board.querySelector(".as-board__sheet");
    const viewport = board.querySelector(".as-board__viewport");
    if (controls === null || sheet === null || viewport === null) throw new Error("Board is incomplete");
    return {
      board: [board.getBoundingClientRect()].flatMap(({left, top, width, height}) => [left, top, width, height].map(Math.round)),
      // The zoom readout's line box follows the face's metrics, so only the controls are compared.
      controls: Array.from(controls.querySelectorAll(":scope > button, :scope > select"), (control) => {
        const style = getComputedStyle(control);
        const {top, height} = control.getBoundingClientRect();
        return [Math.round(top), Math.round(height), style.borderTopLeftRadius, style.fontSize, style.fontWeight];
      }),
      grid: getComputedStyle(viewport).backgroundImage,
      sheet: [sheet.getBoundingClientRect()].flatMap(({left, top, width, height}) => [left, top, width, height].map(Math.round)),
    };
  });
}

/** Buttons, fields and checkboxes of the Files page outside the top bar and page head, as `height radius`. */
async function filesControlSignatures(page: Page, origin: string): Promise<readonly string[]> {
  await page.goto(`${origin}/review/files?project=prj_default`);
  await expect(page.getByRole("row").filter({hasText: "Board controls"})).toBeVisible();
  return page.evaluate(() => Array.from(document.querySelectorAll("main button, main select, main input[type=checkbox]:not([aria-hidden=true]), main [data-slot=checkbox]"))
    // The folder tree's rows belong to the tree, as in the UXR-029 audit.
    .filter((element) => element.closest(".as-topbar, .as-page-head, [data-slot=input-group], .as-files-tree") === null)
    .filter((element) => element.getBoundingClientRect().height > 0)
    .map((element) => {
      const style = getComputedStyle(element);
      const height = Math.round(element.getBoundingClientRect().height);
      return element instanceof HTMLInputElement || element.matches("[data-slot=checkbox]") ? `checkbox h${height}` : `h${height} r${style.borderTopLeftRadius}`;
    }));
}

test.describe("UXR-035 UI consistency cleanup", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: report, idempotencyKey: "uxr-035-board-controls", name: "Board controls",
    });
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-035-B: at 390 pixels every board control is in view and + zooms; Borderloop keeps the Reader board and draws the component standard", async () => {
    test.setTimeout(120_000);
    const {page} = fixture;

    // A phone: every control, the last + and the buttons after it included, lies inside the row and the window.
    await page.setViewportSize({height: 844, width: 390});
    await openReview(page, fixture, "reader");
    const phone = await controlBoxes(page);
    // Zoom and width are menus since UXR-042; on a phone they share one View menu so the row is one line.
    expect(phone.controls.map(({name}) => name)).toEqual(expect.arrayContaining(["View"]));
    expect(phone.controls.filter(({inside}) => !inside)).toEqual([]);
    expect(phone.scrollsSideways).toBe(false);
    expect(phone.pageScrollsSideways).toBe(false);
    const zoom = zoomReadout(page);
    await expect(zoom).toHaveText("100%");
    await boardZoom(page, "in");
    await expect(zoom).not.toHaveText("100%");
    await boardZoom(page, "fit");
    await expect(zoom).toHaveText("100%");
    await page.screenshot({animations: "disabled", path: "test-results/uxr-035/board-controls-reader-390.png"});

    // Borderloop's board is the Reader board, control for control, at a phone and a desktop width.
    const reader390 = await boardGeometry(page);
    await openReview(page, fixture, "borderloop");
    expect(await boardGeometry(page)).toEqual(reader390);
    expect((await controlBoxes(page)).controls.filter(({inside}) => !inside)).toEqual([]);
    // A platform whose fonts measure wider (Linux in CI) must not add a head row: with every
    // title-bar letter 1.5 pixels wider the note gives way and the board stays the Reader board.
    await page.locator(".as-titlebar").evaluate((bar) => {
      for (const element of bar.querySelectorAll<HTMLElement>("*")) element.style.setProperty("letter-spacing", "1.5px", "important");
    });
    await expect.poll(() => boardGeometry(page)).toEqual(reader390);
    await page.screenshot({animations: "disabled", path: "test-results/uxr-035/board-controls-borderloop-390.png"});
    await page.setViewportSize({height: 900, width: 1440});
    await openReview(page, fixture, "reader");
    const reader1440 = await boardGeometry(page);
    await openReview(page, fixture, "borderloop");
    expect(await boardGeometry(page)).toEqual(reader1440);

    // The component standard is not the Reader palette's: Borderloop's Files draws the same sizes.
    const borderloopFiles = await filesControlSignatures(page, fixture.server.baseUrl);
    await page.evaluate(() => localStorage.setItem("artifact-review-palette", "reader"));
    const readerFiles = await filesControlSignatures(page, fixture.server.baseUrl);
    expect(borderloopFiles.length).toBeGreaterThan(0);
    expect(borderloopFiles).toEqual(readerFiles);
    expect(borderloopFiles.filter((signature) => !["h28 r6px", "h32 r6px", "checkbox h16", "checkbox h24"].includes(signature))).toEqual([]);
  });

  test("UXR-035-F: a 360-pixel touch screen in Chinese folds the board controls into one View menu instead of hiding them, keeps half the board for the document and never scrolls sideways", async ({browser}) => {
    test.setTimeout(120_000);
    await stopBrowserFixture(fixture);
    fixture = await startBrowserFixture(browser, {hasTouch: true, isMobile: true, viewport: {height: 780, width: 360}});
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: report, idempotencyKey: "uxr-035-board-controls-touch", name: "Board controls",
    });
    // Chinese is the default language; this context stored English, so store Chinese after it.
    await fixture.context.addInitScript(() => {
      if (window.top !== window) return;
      try {
        window.localStorage.setItem("artifact-review-locale", "zh-TW");
      } catch {
        // Without storage the default language, Chinese, applies anyway.
      }
    });
    const {page} = fixture;
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await expect(page.getByRole("group", {name: "白板檢視"})).toBeVisible();

    // The board's cards join the row once the document's outline has loaded;
    // measure the row after that, not while the cards are still empty.
    await expect.poll(async () => (await controlBoxes(page)).controls
      .filter(({tag, box}) => tag !== "output" && box.height < 44).map(({name}) => name)).toEqual([]);
    const touch = await controlBoxes(page);
    // At 600 pixels and below, the position, width and zoom choices fold into one 檢視 menu (they are not hidden, they are one tap away).
    expect(touch.controls.map(({name}) => name)).toEqual(expect.arrayContaining(["檢視"]));
    // Touch targets are 44 pixels; nothing is cut off or hidden behind a scroll.
    expect(touch.controls.filter(({tag}) => tag !== "output").every(({box}) => box.height >= 44)).toBe(true);
    expect(touch.controls.filter(({inside}) => !inside)).toEqual([]);
    expect(touch.scrollsSideways).toBe(false);
    expect(touch.pageScrollsSideways).toBe(false);

    // The document keeps at least half of the board's height.
    const share = await page.locator(".as-board").evaluate((board) => {
      const viewport = board.querySelector(".as-board__viewport")?.getBoundingClientRect();
      if (viewport === undefined) throw new Error("Board is incomplete");
      return viewport.height / board.getBoundingClientRect().height;
    });
    expect(share).toBeGreaterThanOrEqual(0.5);

    // The view menu holds the width and zoom choices, and they are touch targets too.
    await page.getByRole("button", {name: "檢視", exact: true}).tap();
    const menu = page.getByRole("dialog", {name: "檢視", exact: true});
    await expect(menu.getByRole("button", {name: "符合寬度", exact: true})).toBeVisible();
    await expect(menu.getByRole("button", {name: /^窄版寬度/u})).toBeVisible();
    expect(await menu.getByRole("button").evaluateAll((buttons) => buttons.every((button) => button.getBoundingClientRect().height >= 44))).toBe(true);
    await menu.getByRole("button", {name: "縮放 +", exact: true}).tap();
    await expect(menu.getByRole("status", {name: "縮放", exact: true})).not.toHaveText("100%");
    await page.keyboard.press("Escape");
    await expect(zoomReadout(page)).not.toHaveText("100%");
    await page.screenshot({animations: "disabled", path: "test-results/uxr-035/board-controls-touch-zh-360.png"});
  });
});
