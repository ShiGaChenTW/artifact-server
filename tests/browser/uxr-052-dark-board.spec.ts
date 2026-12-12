import path from "node:path";

import {expect, test, type Browser, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, stopBrowserFixture} from "./browser-fixture.js";

/*
 * UXR-052 browser proof (ARTSV-57): the dark board and the sheet's margin.
 * At night the board is one step above the panels instead of a near-black pit
 * (Reader #15212C, a lighter halo, softer grid dots); the paper ends the
 * board's 24px gutter above the board's bottom so all four rounded corners
 * show, at every zoom, in free view and at the widest custom width; HtmlViewer's
 * blue armed ring no longer draws a frame inside the paper, and keyboard focus
 * on the document is a ring outside it. The light scheme is unchanged. Real
 * server, real pages, no mocks.
 */
type Theme = "moon" | "dawn";
type Palette = "reader" | "borderloop";

const filler = "<p>Body text for the section, long enough to fill the sheet.</p>".repeat(24);
const content = (title: string) => `<!doctype html><title>${title}</title><style>body{background:#fff;color:#1d2433;margin:40px}</style><h1>${title}</h1><section><h2>Context</h2>${filler}</section>`;
const widthKey = "artifact-server.review.board-document-width";

const sheet = (page: Page) => page.locator(".as-board__content");

// Screenshots for the pull request, written only when a directory is named.
const shotDirectory = process.env["UXR052_SHOT_DIR"];
async function shot(page: Page, name: string): Promise<void> {
  if (shotDirectory === undefined || shotDirectory === "") return;
  await page.screenshot({path: path.join(shotDirectory, `${name}.png`)});
}

/** A signed-in Review page in the given scheme, palette, mode and window. */
async function reviewPage(browser: Browser, fixture: BrowserFixture, options: {readonly theme: Theme; readonly palette?: Palette; readonly mode?: "reading" | "annotate"; readonly width: number; readonly height: number; readonly documentWidth?: number}): Promise<{readonly close: () => Promise<void>; readonly page: Page}> {
  const context = await browser.newContext({viewport: {width: options.width, height: options.height}});
  await context.addCookies(await fixture.context.cookies());
  await context.addInitScript((value) => {
    if (window.top !== window) return;
    localStorage.setItem("artifact-review-locale", "en");
    localStorage.setItem("artifact-review-theme", value.theme);
    localStorage.setItem("artifact-review-mode", value.mode ?? "reading");
    localStorage.setItem("artifact-review-palette", value.palette ?? "reader");
    if (value.documentWidth !== undefined) localStorage.setItem(value.widthKey, String(value.documentWidth));
  }, {...options, widthKey});
  const page = await context.newPage();
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await expect(page.getByRole("heading", {level: 1})).toHaveText("Dark board report");
  return {close: () => context.close(), page};
}

/** Runs browser steps one after another, each waiting for the one before. */
async function inOrder(steps: readonly (() => Promise<void>)[]): Promise<void> {
  await steps.reduce<Promise<void>>((previous, step) => previous.then(step), Promise.resolve());
}

/** Presses a zoom menu button the given number of times and closes the menu. */
async function zoom(page: Page, direction: "in" | "out", times: number): Promise<void> {
  await page.getByRole("group", {name: "Board view"}).locator(".as-board__zoom-trigger, .as-board__view-trigger").click();
  await inOrder(Array.from({length: times}, () => () => page.locator(`[data-board-zoom='${direction}']`).click()));
  await page.keyboard.press("Escape");
}

/** A CSS colour as 0–255 sRGB channels, read back from a canvas. */
async function channels(page: Page, color: string): Promise<readonly [number, number, number]> {
  return page.evaluate((value) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (context === null) return [Number.NaN, Number.NaN, Number.NaN] as const;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
    return [red, green, blue] as const;
  }, color);
}

const luma = ([red, green, blue]: readonly [number, number, number]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

/** The board's colour: the review panel the board viewport lies on. */
const boardColor = (page: Page) => page.locator(".as-preview-panel").evaluate((node) => getComputedStyle(node).backgroundColor);

/** Pixels of a real screenshot at page coordinates, decoded in the page. */
async function pixels(page: Page, points: readonly {readonly x: number; readonly y: number}[]): Promise<readonly (readonly [number, number, number])[]> {
  const image = (await page.screenshot()).toString("base64");
  return page.evaluate(async ({source, at}) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${source}`;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext("2d");
    if (context === null) return [];
    context.drawImage(picture, 0, 0);
    const {data, width} = context.getImageData(0, 0, picture.width, picture.height);
    return at.map((point) => {
      const offset = (Math.floor(point.y) * width + Math.floor(point.x)) * 4;
      return [data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0] as const;
    });
  }, {source: image, at: points});
}

/**
 * The paper's margin on the board: the gap from the sheet's lower edge to
 * the bottom of the board's visible area (inside any scrollbar), the four
 * corners' on-screen radii, and whether the page scrolls sideways.
 */
async function margins(page: Page) {
  return page.evaluate(() => {
    const board = document.querySelector<HTMLElement>(".as-board__viewport");
    const paper = document.querySelector<HTMLElement>(".as-board__content");
    if (board === null || paper === null) throw new Error("No board.");
    const boardBox = board.getBoundingClientRect();
    const box = paper.getBoundingClientRect();
    const style = getComputedStyle(paper);
    const scale = Number(paper.parentElement?.style.getPropertyValue("--as-board-scale") ?? "NaN");
    const visibleBottom = boardBox.top + board.clientTop + board.clientHeight;
    return {
      bottomGap: visibleBottom - box.bottom,
      topGap: box.top - boardBox.top,
      box: {x: box.x, y: box.y, right: box.right, bottom: box.bottom},
      board: {x: boardBox.x, right: boardBox.x + board.clientLeft + board.clientWidth, bottom: visibleBottom},
      radii: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius].map((radius) => Number.parseFloat(radius) * scale),
      overflow: style.overflow,
      scale,
      pageScrollsSideways: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

/**
 * Asserts the paper keeps at least 24 pixels of board below it, its corners
 * at the palette's radius on screen, its overflow clipped to them, and no
 * sideways page scroll. In the dark scheme, the outermost pixel of every
 * corner that lies on screen (all four when the paper fits the board) is the
 * board, not the paper: the corner is round
 * and nothing of the document, its scrollbar included, sticks out past it.
 */
async function expectMargins(page: Page, label: string, radius: number, dark: boolean): Promise<Awaited<ReturnType<typeof margins>>> {
  const measured = await margins(page);
  expect(measured.bottomGap, `${label}: gap below the paper`).toBeGreaterThanOrEqual(23.5);
  for (const corner of measured.radii) expect(corner, `${label}: corner`).toBeCloseTo(radius, 1);
  expect(measured.overflow, label).toBe("clip");
  expect(measured.pageScrollsSideways, `${label}: page scrolls sideways`).toBe(false);
  if (dark) {
    const corners = [
      {x: measured.box.x + 0.5, y: measured.box.y + 0.5},
      {x: measured.box.right - 1.5, y: measured.box.y + 0.5},
      {x: measured.box.right - 1.5, y: measured.box.bottom - 1.5},
      {x: measured.box.x + 0.5, y: measured.box.bottom - 1.5},
    ].filter((point) => point.x >= measured.board.x && point.x < measured.board.right && point.y < measured.board.bottom);
    // A paper narrower than the board shows all four; one magnified past it
    // shows the ones the board's scroll has in view.
    if (measured.box.x >= measured.board.x && measured.box.right <= measured.board.right) expect(corners.length, `${label}: corners on screen`).toBe(4);
    const values = await pixels(page, corners);
    for (const value of values) expect(luma(value), `${label}: corner pixel ${value.join(",")}`).toBeLessThan(160);
  }
  return measured;
}

/** True when no element of the review frame draws an accent ring, frame or border inside the paper. */
async function innerAccentFrames(page: Page): Promise<readonly string[]> {
  const accent = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-accent)";
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  const [red, green, blue] = await channels(page, accent);
  const host = await sheet(page).evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.boxShadow, `${style.outlineStyle} ${style.outlineColor}`, `${style.borderTopWidth} ${style.borderTopColor}`];
  });
  const hostHits = host.filter((value) => value.includes(accent));
  const frameHits = await page.frameLocator("iframe.as-artifact-frame").locator("body").evaluate((_, accentChannels) => {
    const probe = document.createElement("canvas");
    probe.width = 1;
    probe.height = 1;
    const context = probe.getContext("2d");
    // Any accent-coloured paint, whatever its alpha or colour syntax.
    const isAccent = (color: string) => {
      if (context === null) return false;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "rgba(0,0,0,0)";
      context.fillStyle = color.replace(/\/\s*[\d.]+\s*\)/u, ")").replace(/,\s*[\d.]+\s*\)$/u, ")");
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
      return Math.abs(r - accentChannels[0]) + Math.abs(g - accentChannels[1]) + Math.abs(b - accentChannels[2]) < 24;
    };
    return [...document.querySelectorAll("*")].flatMap((node) => {
      const rectangle = node.getBoundingClientRect();
      if (rectangle.width < 400 || rectangle.height < 200) return [];
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") return [];
      const painted = [
        ...(style.boxShadow.match(/(?:rgba?|color|oklab|oklch)\([^)]*\)/gu) ?? []),
        ...(style.outlineStyle === "none" ? [] : [style.outlineColor]),
        ...(style.borderTopWidth === "0px" ? [] : [style.borderTopColor]),
      ];
      return painted.some(isAccent) ? [`${node.tagName}.${(node.getAttribute("class") ?? "").slice(0, 60)}`] : [];
    });
  }, [red, green, blue] as const);
  return [...hostHits, ...frameHits];
}

/** The light boards as they were before UXR-052 (UXR-050's day palettes). */
const lightBoards = {reader: "rgb(225, 233, 239)", borderloop: "rgb(227, 229, 236)"} as const satisfies Record<Palette, string>;

test.describe("UXR-052 dark board and sheet margin", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    const installation = await createTestInstallation();
    const server = await startTestServer(installation);
    const context = await englishContext(browser);
    fixture = {context, installation, page: await context.newPage(), server};
    await localLogin(fixture);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Dark board report"), idempotencyKey: "uxr052-publish-report", name: "Dark board report",
    });
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-052-B: at night the Reader board is #15212C above the panels with softer dots, the paper keeps 24 pixels of board below it and four 8-pixel corners, no blue frame is drawn inside it, and the light boards are unchanged", async ({browser}) => {
    test.setTimeout(180_000);
    const {close, page} = await reviewPage(browser, fixture, {theme: "moon", width: 1440, height: 900});

    // The board: about #15212C, a step above the title bar's paper and the
    // drawers' panel, and the paper's own ground a soft white.
    const board = await channels(page, await boardColor(page));
    const target = [0x15, 0x21, 0x2C] as const;
    board.forEach((channel, index) => expect(Math.abs(channel - (target[index] ?? 0)), `board ${board.join(",")}`).toBeLessThanOrEqual(3));
    const titlebar = await channels(page, await page.locator(".as-titlebar").evaluate((node) => getComputedStyle(node).backgroundColor));
    expect(luma(board), `board ${board.join(",")} over title bar ${titlebar.join(",")}`).toBeGreaterThan(luma(titlebar));
    await page.locator(".as-titlebar .as-catalog-trigger").click();
    const drawer = page.locator("#review-catalog-drawer");
    await expect(drawer).toBeVisible();
    const panel = await channels(page, await drawer.evaluate((node) => getComputedStyle(node).backgroundColor));
    expect(luma(board), `board ${board.join(",")} over the catalog panel ${panel.join(",")}`).toBeGreaterThan(luma(panel));
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    const sheetGround = await channels(page, await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--color-sheet")));
    expect(sheetGround).toEqual([0xF5, 0xF7, 0xF9]);

    // The grid's dots are only a little lighter than the board: read from the
    // screen, a dot row far from the paper rises above the board by at least
    // one level and at most 14 (before UXR-052 a dot rose about 30 levels).
    const measured = await expectMargins(page, "reader night", 8, true);
    expect(measured.topGap).toBeGreaterThanOrEqual(23.5);
    // Sampled to the right of the paper: the left of the board carries the
    // controls and the outline, and from 1400px the right keeps the comments
    // drawer's width free (round 3, R4), so 48 pixels there are bare board.
    const farLeft = Math.ceil((measured.box.right + 40 - measured.board.x) / 24) * 24;
    const dotRow = Array.from({length: 48}, (_, index) => ({x: measured.board.x + 2 + farLeft + index, y: measured.box.y + 240 + 11 - ((measured.box.y + 240) % 24)}));
    const dotColumn = Array.from({length: 48}, (_, index) => ({x: measured.board.x + 11 + farLeft + 24 * Math.floor(index / 24), y: measured.box.y + 200 + index}));
    const grid = (await pixels(page, [...dotRow, ...dotColumn])).map(luma);
    const rise = Math.max(...grid) - Math.min(...grid);
    expect(rise, `dots rise ${rise}`).toBeGreaterThanOrEqual(1);
    expect(rise, `dots rise ${rise}`).toBeLessThanOrEqual(14);
    await shot(page, "reader-dark-1440");

    // Annotate arms HtmlViewer, which drew a 2px accent ring inside the
    // document: no accent ring, frame or border is drawn inside the paper,
    // and the pixel just inside its left edge is the document's white.
    await page.getByRole("group", {name: "Review mode"}).getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(page.frameLocator("iframe.as-artifact-frame").locator("[data-annotate-armed-ring]")).toBeHidden();
    expect(await innerAccentFrames(page)).toEqual([]);
    const annotated = await expectMargins(page, "reader night annotate", 8, true);
    const [edge] = await pixels(page, [{x: annotated.box.x + 1.5, y: (annotated.box.y + annotated.box.bottom) / 2}]);
    expect(edge === undefined ? 0 : Math.max(...edge) - Math.min(...edge), `inner edge ${edge?.join(",")}`).toBeLessThanOrEqual(6);
    expect(luma(edge ?? [0, 0, 0])).toBeGreaterThan(230);
    await shot(page, "reader-dark-annotate-1440");
    await close();

    // Borderloop's night board makes the same step, with 6-pixel corners.
    const {close: closeLoop, page: loop} = await reviewPage(browser, fixture, {theme: "moon", palette: "borderloop", width: 1440, height: 900});
    const loopBoard = await channels(loop, await boardColor(loop));
    const loopBar = await channels(loop, await loop.locator(".as-titlebar").evaluate((node) => getComputedStyle(node).backgroundColor));
    expect(luma(loopBoard), `borderloop board ${loopBoard.join(",")} over bar ${loopBar.join(",")}`).toBeGreaterThan(luma(loopBar));
    expect(luma(loopBoard)).toBeGreaterThan(luma([0x0D, 0x0F, 0x15]));
    await expectMargins(loop, "borderloop night", 6, true);
    await shot(loop, "borderloop-dark-1440");
    await closeLoop();

    // The light boards keep their colours.
    await inOrder((["reader", "borderloop"] as const).map((palette) => async () => {
      const {close: closeDay, page: day} = await reviewPage(browser, fixture, {theme: "dawn", palette, width: 1440, height: 900});
      expect(await boardColor(day)).toBe(lightBoards[palette]);
      await expectMargins(day, `${palette} day`, palette === "reader" ? 8 : 6, false);
      if (palette === "reader") await shot(day, "reader-light-1440");
      await closeDay();
    }));
  });

  test("UXR-052-F: at 40% and 200% zoom, after a free-view drag and at a 1600-pixel width the paper still keeps 24 pixels of board below it and its corners with no sideways page scroll, and Tab to the document draws a focus ring outside the paper that a pointer click does not", async ({browser}) => {
    test.setTimeout(180_000);
    const {close, page} = await reviewPage(browser, fixture, {theme: "moon", width: 1440, height: 900});
    const zoomValue = page.locator(".as-board__zoom-value");

    // 40%: the floor.
    await zoom(page, "out", 8);
    await expect(zoomValue).toHaveText("40%");
    await expectMargins(page, "40%", 8, true);
    await shot(page, "reader-dark-zoom-40");

    // Free view: dragging the board's background by (+40, +80) moves the
    // paper and shortens it, so its lower corners stay on the board.
    await zoom(page, "in", 6);
    await expect(zoomValue).toHaveText("100%");
    await page.getByRole("group", {name: "Board view"}).getByRole("button", {name: "Free view", exact: true}).click();
    const before = await margins(page);
    const start = {x: before.board.x + 12, y: before.box.y + 100};
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 20, start.y + 40);
    await page.mouse.move(start.x + 40, start.y + 80);
    await page.mouse.up();
    const dragged = await expectMargins(page, "free view drag", 8, true);
    expect(Math.round(dragged.box.y - before.box.y)).toBe(80);
    expect(Math.round(dragged.box.x - before.box.x)).toBe(40);
    // The keyboard handle moves it the same way.
    await page.getByRole("button", {name: "Move document (arrow keys)"}).focus();
    await page.keyboard.press("Shift+ArrowDown");
    const nudged = await expectMargins(page, "free view keys", 8, true);
    expect(Math.round(nudged.box.y - dragged.box.y)).toBe(50);
    await page.getByRole("group", {name: "Board view"}).getByRole("button", {name: "Centered", exact: true}).click();

    // Keyboard focus: Tab into the document draws a 2px ring in the focus
    // colour outside the paper; a pointer click into it does not.
    await page.locator("iframe.as-artifact-frame").click({position: {x: 200, y: 200}});
    await expect(sheet(page)).not.toHaveAttribute("data-keyboard-focus", "true");
    await page.locator("body").click({position: {x: 5, y: 400}});
    await expect(sheet(page)).not.toHaveAttribute("data-keyboard-focus", "true");
    await inOrder(Array.from({length: 30}, () => async () => {
      if (await sheet(page).getAttribute("data-keyboard-focus") === "true") return;
      await page.keyboard.press("Tab");
    }));
    await expect(sheet(page)).toHaveAttribute("data-keyboard-focus", "true");
    expect(await page.evaluate(() => document.activeElement?.matches("iframe.as-artifact-frame") ?? false)).toBe(true);
    const focusColor = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-focus)";
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    const ring = await sheet(page).evaluate((node) => {
      const style = getComputedStyle(node);
      return {color: style.outlineColor, offset: Number.parseFloat(style.outlineOffset), style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth)};
    });
    expect(ring.style).toBe("solid");
    expect(ring.color).toBe(focusColor);
    expect(ring.width).toBeCloseTo(2, 1);
    expect(ring.offset).toBeGreaterThan(0);
    const focused = await margins(page);
    const [ringPixel] = await pixels(page, [{x: focused.box.x - 4, y: (focused.box.y + focused.box.bottom) / 2}]);
    const focusChannels = await channels(page, focusColor);
    expect(ringPixel === undefined ? 999 : ringPixel.reduce((sum, value, index) => sum + Math.abs(value - (focusChannels[index] ?? 0)), 0), `ring pixel ${ringPixel?.join(",")}`).toBeLessThan(40);
    await shot(page, "reader-dark-keyboard-focus");
    await page.locator("body").click({position: {x: 5, y: 400}});
    await expect(sheet(page)).not.toHaveAttribute("data-keyboard-focus", "true");
    await close();

    // 200%: a window narrow enough for Original to magnify that far.
    const {close: closeNarrow, page: narrow} = await reviewPage(browser, fixture, {theme: "moon", width: 520, height: 900});
    await zoom(narrow, "in", 12);
    await expect(narrow.locator(".as-board__zoom-value")).toHaveText("200%");
    const magnified = await expectMargins(narrow, "200%", 8, true);
    expect(magnified.scale).toBeCloseTo(2, 2);
    await closeNarrow();

    // The widest custom width, 1600 pixels, on a window that shows it whole (2400 wide: the board keeps the comments drawer's width free, round 3).
    const {close: closeWide, page: wide} = await reviewPage(browser, fixture, {theme: "moon", width: 2400, height: 1080, documentWidth: 1600});
    await expect(wide.locator("#as-board-width-current")).toHaveText("Custom width 1600px");
    const widest = await expectMargins(wide, "1600px", 8, true);
    expect(Math.round(widest.box.right - widest.box.x)).toBeGreaterThanOrEqual(1500);
    await closeWide();
  });
});
