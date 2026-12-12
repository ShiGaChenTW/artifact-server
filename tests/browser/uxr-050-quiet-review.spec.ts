import path from "node:path";

import {expect, test, type Browser, type Locator, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-050 browser proof (ARTSV-54): a quiet Review. The board's sheet is
 * paper with a hairline edge, layered shadows and rounded corners that keep
 * their on-screen size at every zoom, inside a halo a step lighter than the
 * board that also fades the grid toward the paper; the title bar and the
 * bottom bar print no shortcut hints (each control's tooltip and
 * aria-keyshortcuts name its keys, and every shortcut still works); a count
 * of none is not shown; Send to agent is a line in the accent, not a fill;
 * the title bar's buttons lose their own hairlines and the left panel its
 * cards. Everything runs against a real server and real pages, no mocks.
 */
type Theme = "moon" | "dawn";
type Locale = "en" | "zh-TW";

const filler = "<p>Body text for the section, long enough to fill the sheet.</p>".repeat(24);
const content = (title: string) => `<!doctype html><title>${title}</title><style>body{background:#fff;color:#1d2433;margin:40px}</style><h1>${title}</h1><section><h2>Context</h2>${filler}</section><section><h2>Decision</h2>${filler}</section>`;

const titlebar = (page: Page) => page.locator(".as-titlebar");
const sheet = (page: Page) => page.locator(".as-board__content");
const catalogTrigger = (page: Page) => titlebar(page).locator(".as-catalog-trigger");
const commentsTrigger = (page: Page) => titlebar(page).locator("button[aria-controls='review-comments-drawer']");

// Screenshots for the pull request, written only when a directory is named.
const shotDirectory = process.env["UXR050_SHOT_DIR"];
async function shot(page: Page, name: string): Promise<void> {
  if (shotDirectory === undefined || shotDirectory === "") return;
  await page.screenshot({path: path.join(shotDirectory, `test-${name}.png`)});
}

async function seed(fixture: BrowserFixture): Promise<void> {
  await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Plain report"), idempotencyKey: "uxr050-publish-plain", name: "Plain report",
  });
  const commented = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Commented report"), idempotencyKey: "uxr050-publish-commented", name: "Commented report",
  })).body;
  await createThreadOverApi(fixture, {artifactId: commented.artifact.id, versionId: commented.version.id, body: "One open point", idempotencyKey: "uxr050-thread-one"});
}

async function connectAgent(fixture: BrowserFixture): Promise<void> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Quiet reviewer"));
  await worker.registerAgent({agentSessionId: "quiet-session", connectionKey: "quiet-key", displayName: "Quiet Agent", workingDirectory: "/quiet"});
}

/** A signed-in page in the given language, scheme, palette and mode. */
async function reviewPage(browser: Browser, fixture: BrowserFixture, options: {readonly locale: Locale; readonly theme: Theme; readonly mode: "reading" | "annotate"; readonly width: number; readonly height: number; readonly palette?: "reader" | "borderloop"}): Promise<{readonly close: () => Promise<void>; readonly page: Page}> {
  const context = await browser.newContext({viewport: {width: options.width, height: options.height}});
  await context.addCookies(await fixture.context.cookies());
  await context.addInitScript((value) => {
    if (window.top !== window) return;
    localStorage.setItem("artifact-review-locale", value.locale);
    localStorage.setItem("artifact-review-theme", value.theme);
    localStorage.setItem("artifact-review-mode", value.mode);
    localStorage.setItem("artifact-review-palette", value.palette ?? "reader");
  }, options);
  const page = await context.newPage();
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  return {close: () => context.close(), page};
}

/** Runs browser steps one after another, each waiting for the one before. */
async function inOrder(steps: readonly (() => Promise<void>)[]): Promise<void> {
  await steps.reduce<Promise<void>>((previous, step) => previous.then(step), Promise.resolve());
}

/** Presses the zoom menu's − the given number of times. */
async function zoomOut(page: Page, times: number): Promise<void> {
  await inOrder(Array.from({length: times}, () => () => page.locator("[data-board-zoom='out']").click()));
}

/** The sheet's paper: its shadow layers, corner and the zoom it is shown at. */
async function paper(page: Page) {
  return sheet(page).evaluate((node) => {
    const style = getComputedStyle(node);
    const layers: string[] = [];
    let depth = 0;
    let current = "";
    for (const character of style.boxShadow) {
      if (character === "(") depth += 1;
      if (character === ")") depth -= 1;
      if (character === "," && depth === 0) {
        layers.push(current.trim());
        current = "";
      } else {
        current += character;
      }
    }
    if (current.trim() !== "") layers.push(current.trim());
    const scale = Number(node.parentElement?.style.getPropertyValue("--as-board-scale") ?? "NaN");
    return {
      layers,
      overflow: style.overflow,
      radius: Number.parseFloat(style.borderTopLeftRadius),
      scale,
      screenRadius: Number.parseFloat(style.borderTopLeftRadius) * scale,
      style: node.getAttribute("style"),
    };
  });
}

/** The relative luminance of any CSS colour, read back from a canvas. */
async function luminance(page: Page, color: string): Promise<number> {
  return page.evaluate((value) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (context === null) return Number.NaN;
    context.fillStyle = "#808080";
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
    const [r, g, b] = [red, green, blue].map((channel) => {
      const unit = channel / 255;
      return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  }, color);
}

/** The colour at the start of a shadow layer (Chromium prints it first). */
const layerColor = (layer: string) => layer.slice(0, layer.indexOf(")") + 1);

/**
 * The board to the left of the paper, read from a real screenshot: per pixel
 * column, the spread of luminance down a 48-pixel strip (two rows of grid
 * dots) and the column's median luminance. Decoding happens in the page.
 */
async function boardStrip(page: Page): Promise<{readonly near: number; readonly far: number; readonly haloLuminance: number; readonly boardLuminance: number}> {
  const box = await sheet(page).boundingBox();
  const viewport = await page.locator(".as-board__viewport").boundingBox();
  if (box === null || viewport === null) throw new Error("The board had no geometry.");
  const width = Math.floor(box.x - viewport.x - 4);
  expect(width).toBeGreaterThanOrEqual(220);
  const clip = {x: box.x - width, y: box.y + 240, width, height: 48};
  const image = (await page.screenshot({clip})).toString("base64");
  const columns = await page.evaluate(async (source) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${source}`;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext("2d");
    if (context === null) return [];
    context.drawImage(picture, 0, 0);
    const {data} = context.getImageData(0, 0, picture.width, picture.height);
    const result: {spread: number; median: number}[] = [];
    for (let column = 0; column < picture.width; column += 1) {
      const values: number[] = [];
      for (let row = 0; row < picture.height; row += 1) {
        const offset = (row * picture.width + column) * 4;
        values.push(0.2126 * (data[offset] ?? 0) + 0.7152 * (data[offset + 1] ?? 0) + 0.0722 * (data[offset + 2] ?? 0));
      }
      values.sort((left, right) => left - right);
      result.push({spread: (values.at(-1) ?? 0) - (values[0] ?? 0), median: values[Math.floor(values.length / 2)] ?? 0});
    }
    return result;
  }, image);
  // Column 0 is the far left; the paper's edge is at the right end.
  const fromPaper = (distance: number) => columns[columns.length - 1 - distance];
  const band = (from: number, to: number) => Array.from({length: to - from}, (_, index) => fromPaper(from + index)).filter((column) => column !== undefined);
  const near = band(2, 14);
  const far = band(width - 60, width - 2);
  return {
    near: Math.max(...near.map((column) => column.spread)),
    far: Math.max(...far.map((column) => column.spread)),
    haloLuminance: Math.max(...band(4, 12).map((column) => column.median)),
    boardLuminance: Math.min(...far.map((column) => column.median)),
  };
}

/** The paper, the halo and the faded grid in one scheme, in Reading at 1600 by 1000. */
async function expectPaper(page: Page, theme: Theme): Promise<void> {
  const centred = await paper(page);
  expect(centred.layers.length, centred.layers.join(" | ")).toBeGreaterThanOrEqual(5);
  expect(centred.layers[0]).toMatch(/ 0px 0px 0px 1px$/u);
  expect(centred.radius).toBeGreaterThanOrEqual(6);
  expect(centred.radius).toBeLessThanOrEqual(8);
  expect(centred.overflow).toBe("clip");
  // Nothing measured or injected: the paper carries no style of its own.
  expect(centred.style).toBeNull();

  // The halo is the layer before last: opaque, a step lighter than the board
  // and darker than white, and spent inside the 24px gutter (its spread plus
  // its blur reach at most 16 pixels), so a board edge 24 pixels away shows
  // no step. The last layer is the board's own colour, opaque, spread and
  // blurred at least 64 pixels: it fades the grid toward the paper and,
  // matching the board, leaves no seam where the viewport clips it.
  const halo = centred.layers.at(-2) ?? "";
  expect(halo).not.toMatch(/\/ 0\.\d+\)/u);
  const [, haloBlur = "99", haloSpread = "99"] = /(\d+)px (\d+)px$/u.exec(halo) ?? [];
  expect(Number(haloBlur) + Number(haloSpread), `${theme}: halo ${halo}`).toBeLessThanOrEqual(16);
  const ground = centred.layers.at(-1) ?? "";
  expect(ground).not.toMatch(/\/ 0\.\d+\)/u);
  const [, blur = "0", spread = "0"] = /(\d+)px (\d+)px$/u.exec(ground) ?? [];
  expect(Number(blur)).toBeGreaterThanOrEqual(64);
  expect(Number(spread)).toBeGreaterThan(0);
  const board = await page.locator(".as-preview-panel").evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(layerColor(ground), `${theme}: ground over board`).toBe(board);
  const haloValue = await luminance(page, layerColor(halo));
  const boardValue = await luminance(page, board);
  expect(haloValue, `${theme}: halo ${layerColor(halo)} over board ${board}`).toBeGreaterThan(boardValue);
  expect(haloValue).toBeLessThan(await luminance(page, "white"));

  // Read from the screen: the grid's dots are there far from the paper and
  // gone next to it, and the board just beside the paper (4 to 12 pixels out,
  // inside the halo's 16) is lighter than far away.
  const strip = await boardStrip(page);
  expect(strip.far, `${theme}: far dots ${strip.far}`).toBeGreaterThan(4);
  expect(strip.near, `${theme}: near ${strip.near} far ${strip.far}`).toBeLessThan(strip.far / 2);
  expect(strip.haloLuminance, `${theme}: halo ${strip.haloLuminance} board ${strip.boardLuminance}`).toBeGreaterThan(strip.boardLuminance);
}

/**
 * The board's edges, read from a real screenshot: the median luminance (0 to
 * 255) of a band of pixels just inside the board viewport against a band just
 * outside it, on the left edge (beside the left panel) and the bottom edge.
 * Each pixel column (or row) takes its median first, so the sparse grid dots
 * never set the value, and then the band takes the median of those.
 */
async function edgeSeams(page: Page): Promise<{readonly left: {readonly inside: number; readonly outside: number}; readonly bottom: {readonly inside: number; readonly outside: number}}> {
  const viewport = await page.locator(".as-board__viewport").boundingBox();
  const box = await sheet(page).boundingBox();
  const size = page.viewportSize();
  if (viewport === null || box === null || size === null) throw new Error("The board had no geometry.");
  const top = Math.ceil(Math.max(box.y, viewport.y) + 40);
  const bottom = Math.floor(viewport.y + viewport.height);
  const left = Math.floor(viewport.x);
  const right = Math.floor(Math.min(box.x + box.width, viewport.x + viewport.width - 24));
  // Each band: a column of pixels (vertical: true) or a row, and its span.
  const bands = [
    ...[2, 3, 4, 5, 6, 7].map((offset) => ({vertical: true, at: left + offset, from: top, to: bottom - 40, side: "leftInside"})),
    ...[2, 3, 4, 5, 6, 7].map((offset) => ({vertical: true, at: left - 1 - offset, from: top, to: bottom - 40, side: "leftOutside"})),
    ...[2, 3, 4, 5, 6, 7].map((offset) => ({vertical: false, at: bottom - 1 - offset, from: left + 40, to: right, side: "bottomInside"})),
    ...[2, 3, 4, 5, 6, 7].map((offset) => ({vertical: false, at: bottom + offset, from: left + 40, to: right, side: "bottomOutside"})),
  ].filter((band) => band.at >= 0 && band.at < (band.vertical ? size.width : size.height));
  const image = (await page.screenshot()).toString("base64");
  const medians = await page.evaluate(async ({source, lines}) => {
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
    return lines.map((line) => {
      const values: number[] = [];
      for (let step = line.from; step < line.to; step += 1) {
        const offset = ((line.vertical ? step : line.at) * width + (line.vertical ? line.at : step)) * 4;
        values.push(0.2126 * (data[offset] ?? 0) + 0.7152 * (data[offset + 1] ?? 0) + 0.0722 * (data[offset + 2] ?? 0));
      }
      return {side: line.side, median: values.toSorted((first, second) => first - second)[Math.floor(values.length / 2)] ?? Number.NaN};
    });
  }, {source: image, lines: bands});
  const side = (name: string) => middle(medians.filter((entry) => entry.side === name).map((entry) => entry.median));
  return {
    left: {inside: side("leftInside"), outside: side("leftOutside")},
    bottom: {inside: side("bottomInside"), outside: side("bottomOutside")},
  };
}

/** The median of a list of numbers. */
function middle(values: readonly number[]): number {
  return values.toSorted((first, second) => first - second)[Math.floor(values.length / 2)] ?? Number.NaN;
}

/** The title bar's controls: no printed keys, each key in the tooltip and aria-keyshortcuts. */
async function expectKeysInTooltips(page: Page, or: string): Promise<void> {
  await expect(titlebar(page).locator("kbd")).toHaveCount(0);
  await expect(page.locator(".as-bottombar kbd")).toHaveCount(0);
  await expect(page.locator(".as-bottombar__hints")).toHaveCount(0);
  const expectations: readonly [Locator, string, RegExp][] = [
    [catalogTrigger(page), "T [", new RegExp(`[（(]T ${or} \\[[）)]$`, "u")],
    [titlebar(page).locator(".as-version-trigger"), "V", /[（(]V[）)]$/u],
    [titlebar(page).locator(".as-info-trigger"), "I", /[（(]I[）)]$/u],
    [commentsTrigger(page), "C ]", new RegExp(`[（(]C ${or} \\][）)]$`, "u")],
    [page.locator(".as-bottombar button[aria-keyshortcuts='ArrowLeft K']"), "ArrowLeft K", /[（(]← .+ K[）)]$/u],
    [page.locator(".as-bottombar button[aria-keyshortcuts='ArrowRight J']"), "ArrowRight J", /[（(]→ .+ J[）)]$/u],
  ];
  await Promise.all(expectations.map(async ([control, keys, title]) => {
    await expect(control).toHaveAttribute("aria-keyshortcuts", keys);
    await expect(control).toHaveAttribute("title", title);
    // A key letter never reads as a word of the control's own.
    expect(await control.innerText()).not.toMatch(/(?:^|\s)[TVIC](?:\s|$)/u);
  }));
}

/** Send to agent is a line in the accent: no fill, the accent's hairline and words. */
async function expectLineAccent(page: Page, control: Locator): Promise<void> {
  const accent = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-accent)";
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  const paint = await control.evaluate((node) => {
    const style = getComputedStyle(node);
    return {background: style.backgroundColor, border: style.borderTopColor, borderWidth: style.borderTopWidth, color: style.color, height: node.getBoundingClientRect().height};
  });
  expect(paint.background).toBe("rgba(0, 0, 0, 0)");
  expect(paint.border).toBe(accent);
  expect(paint.borderWidth).toBe("1px");
  expect(paint.color).toBe(accent);
  expect(paint.height).toBe(32);
  // No other control in the title bar is filled with the accent.
  const filled = await titlebar(page).evaluate((bar, value) => [...bar.querySelectorAll("*")]
    .filter((node) => getComputedStyle(node).backgroundColor === value)
    .map((node) => node.outerHTML.slice(0, 80)), accent);
  expect(filled).toEqual([]);
}

/** The title bar's line buttons drop their own hairline, keep 32 pixels and a clear focus ring. */
async function expectQuietButtons(page: Page): Promise<void> {
  const catalog = catalogTrigger(page);
  const quiet = await catalog.evaluate((node) => ({border: getComputedStyle(node).borderTopColor, height: node.getBoundingClientRect().height}));
  expect(quiet.border).toBe("rgba(0, 0, 0, 0)");
  expect(quiet.height).toBe(32);
  await commentsTrigger(page).evaluate((node) => getComputedStyle(node).borderTopColor).then((color) => expect(color).toBe("rgba(0, 0, 0, 0)"));
  // A keyboard focus draws the 2px ring.
  await catalog.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(catalog).toBeFocused();
  const ring = await catalog.evaluate((node) => ({matches: node.matches(":focus-visible"), style: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth}));
  expect(ring).toEqual({matches: true, style: "solid", width: "2px"});
}

/** The left panel is flat: no card frame, fill or glass around its groups. */
async function expectFlatRail(page: Page): Promise<void> {
  const groups = await page.locator(".as-board__rail").evaluate((rail) => [rail.querySelector(".as-board__controls"), ...rail.querySelectorAll(".as-board-cards section")]
    .filter((node) => node !== null)
    .map((node) => {
      const style = getComputedStyle(node);
      return {background: style.backgroundColor, blur: style.backdropFilter, border: style.borderTopWidth};
    }));
  expect(groups.length).toBeGreaterThanOrEqual(2);
  for (const group of groups) expect(group).toEqual({background: "rgba(0, 0, 0, 0)", blur: "none", border: "0px"});
}

test.describe("UXR-050 quiet review", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    const installation = await createTestInstallation();
    const server = await startTestServer(installation);
    const context = await englishContext(browser);
    fixture = {context, installation, page: await context.newPage(), server};
    await localLogin(fixture);
    await seed(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-050-B: in dark and light the sheet is paper in a halo that fades the grid and keeps its edge at every zoom, the bars print no keys while every shortcut still works from its tooltip and aria-keyshortcuts, a count of none is hidden, Send to agent is a line in the accent, and the title bar and left panel lose their frames", async ({browser}) => {
    test.setTimeout(240_000);
    await connectAgent(fixture);
    const proveScheme = async (theme: Theme) => {
      const {close, page} = await reviewPage(browser, fixture, {locale: "en", theme, mode: "reading", width: 1600, height: 1000});
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Commented report");
      await expectPaper(page, theme);
      await expectKeysInTooltips(page, "or");
      await expectQuietButtons(page);
      await expectFlatRail(page);

      // Counts: the catalog's two and the one open comment show; a version
      // with no open comment shows no count at all.
      await expect(catalogTrigger(page).locator(".as-bar-button__count")).toHaveText("2");
      await expect(commentsTrigger(page).locator(".as-bar-button__count")).toHaveText("1");
      await expectLineAccent(page, titlebar(page).getByRole("button", {name: "Send to agent", exact: true}));
      await shot(page, `reading-${theme}`);

      // Every shortcut still works with the hints gone.
      await page.locator("body").click({position: {x: 5, y: 300}});
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Plain report");
      await expect(commentsTrigger(page).locator(".as-bar-button__count")).toHaveCount(0);
      await expect(commentsTrigger(page)).toHaveAccessibleName("Comments");
      await page.keyboard.press("k");
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Commented report");
      await page.keyboard.press("j");
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Plain report");
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Commented report");
      const drawerKeys = [["t", catalogTrigger(page)], ["[", catalogTrigger(page)], ["c", commentsTrigger(page)], ["]", commentsTrigger(page)], ["v", titlebar(page).locator(".as-version-trigger")], ["i", titlebar(page).locator(".as-info-trigger")]] as const;
      await inOrder(drawerKeys.map(([key, control]) => async () => {
        await page.locator("body").click({position: {x: 5, y: 300}});
        await expect(control).toHaveAttribute("aria-expanded", "false");
        await page.keyboard.press(key);
        await expect(control, `${key} opens its drawer`).toHaveAttribute("aria-expanded", "true");
        await page.keyboard.press("Escape");
        await expect(control).toHaveAttribute("aria-expanded", "false");
      }));
      // A switches the mode and Escape with nothing open does nothing; ? lists every key.
      const mode = page.getByRole("group", {name: "Review mode"});
      await page.keyboard.press("Escape");
      await expect(mode.getByRole("button", {name: "Reading", exact: true})).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("a");
      await expect(mode.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("a");
      await expect(mode.getByRole("button", {name: "Reading", exact: true})).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("?");
      const shortcuts = page.getByRole("dialog", {name: "Keyboard shortcuts"});
      await expect(shortcuts).toBeVisible();
      // ARTSV-59.1: a combination is one cap per key, so ⌘K / Ctrl+K reads ⌘, K, Ctrl, K.
      expect(await shortcuts.locator("kbd").allTextContents()).toEqual(expect.arrayContaining(["←", "K", "↑", "→", "J", "↓", "T", "[", "C", "]", "V", "I", "F", "A", "U", "Esc", "N", "\\", "⌘", "Ctrl", "?"]));
      await page.keyboard.press("Escape");
      await expect(shortcuts).toHaveCount(0);
      await page.keyboard.press("f");
      await expect(titlebar(page)).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(titlebar(page)).toBeVisible();

      // Annotate: the board's lent split send is the same line, and the
      // paper keeps its on-screen corner and shadows when zoomed and moved.
      await mode.getByRole("button", {name: "Annotate", exact: true}).click();
      const send = page.locator(".as-titlebar__send .as-send-to-agent__primary");
      await expect(send).toBeVisible();
      await expectLineAccent(page, send);
      await expect(commentsTrigger(page).locator(".as-bar-button__count")).toHaveCount(0);
      await expectFlatRail(page);
      const controls = page.getByRole("group", {name: "Board view"});
      await controls.getByRole("button", {name: "Free view", exact: true}).click();
      await controls.locator(".as-board__zoom-trigger").click();
      await zoomOut(page, 3);
      await page.keyboard.press("Escape");
      const handle = page.getByRole("button", {name: "Move document (arrow keys)"});
      await handle.focus();
      const start = await sheet(page).boundingBox();
      await page.keyboard.press("Shift+ArrowRight");
      await page.keyboard.press("Shift+ArrowDown");
      const moved = await sheet(page).boundingBox();
      expect(Math.round((moved?.x ?? 0) - (start?.x ?? 0))).toBe(50);
      const zoomed = await paper(page);
      expect(zoomed.scale).toBeCloseTo(0.7, 2);
      expect(zoomed.screenRadius).toBeCloseTo(8, 1);
      expect(zoomed.layers.length).toBeGreaterThanOrEqual(5);
      // The edge stays one screen pixel: 1px divided by the zoom.
      expect(Number.parseFloat(/ 0px 0px 0px ([\d.]+)px$/u.exec(zoomed.layers[0] ?? "")?.[1] ?? "0") * zoomed.scale).toBeCloseTo(1, 1);
      await shot(page, `annotate-free-${theme}`);
      await close();
    };
    await proveScheme("moon");
    await proveScheme("dawn");
  });

  test("UXR-050-F: in Traditional Chinese with no agent Connect agent is a line, a project of uncommented versions shows no 留言 count, typing T in a comment does not open the catalog, Borderloop keeps a tighter corner and its own halo at 40% zoom, and at 700 pixels the bars still print no keys", async ({browser}) => {
    test.setTimeout(240_000);
    const proveScheme = async (theme: Theme) => {
      const {close, page} = await reviewPage(browser, fixture, {locale: "zh-TW", theme, mode: "reading", width: 1600, height: 1000});
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Commented report");
      await expectPaper(page, theme);
      await expectKeysInTooltips(page, "或");
      await expect(catalogTrigger(page)).toHaveAttribute("title", "目錄（T 或 [）");
      await expect(commentsTrigger(page).locator(".as-bar-button__count")).toHaveText("1");
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("heading", {level: 1})).toHaveText("Plain report");
      await expect(commentsTrigger(page).locator(".as-bar-button__count")).toHaveCount(0);
      await expect(commentsTrigger(page)).toHaveAccessibleName("留言");
      // Reading with no agent: Connect agent takes the send's place as a line.
      await expectLineAccent(page, titlebar(page).getByRole("link", {name: "連接 Agent", exact: true}));

      // Annotate with no agent: the same Connect agent line.
      await page.getByRole("group", {name: "審閱模式"}).getByRole("button", {name: "標註", exact: true}).click();
      const connect = titlebar(page).getByRole("link", {name: "連接 Agent"});
      await expect(connect).toBeVisible();
      await expectLineAccent(page, connect);
      await expectFlatRail(page);
      await shot(page, `zh-annotate-${theme}`);

      // A shortcut letter typed into a field stays in the field.
      // The page composer is folded behind 新增整頁留言 until it is asked for.
      await page.getByRole("button", {name: "新增整頁留言", exact: true}).click();
      const field = page.getByRole("textbox").first();
      await field.click();
      await page.keyboard.type("T");
      await expect(field).toHaveValue("T");
      await expect(catalogTrigger(page)).toHaveAttribute("aria-expanded", "false");
      await field.fill("");
      await close();
    };
    await proveScheme("moon");
    await proveScheme("dawn");

    // A tight board: at 1440 by 900 in Annotate with the comments drawer
    // open, the centred paper sits 24 pixels from the board's left edge. The
    // halo must have faded out by then, or the board viewport reads as one
    // lighter slab with a straight seam beside the left panel and along its
    // bottom. The threshold is 1.5 of 255 luminance levels: a straight edge
    // hundreds of pixels long is the easiest step for the eye to find, and on
    // a near-black board a 2-level step already shows as a line, while 1 level
    // is under what an 8-bit panel shows evenly (Chromium's blur itself rounds
    // a near-black board down by about 1 level). Before this rule the step was
    // 4.5 to 6.7 levels. expectPaper still proves the halo lifts the board
    // beside the paper and the grid fades, so the check cannot pass by
    // dropping them.
    const proveSeams = async (theme: Theme, palette: "reader" | "borderloop") => {
      const {close, page} = await reviewPage(browser, fixture, {locale: "zh-TW", theme, mode: "annotate", width: 1440, height: 900, palette});
      if (await commentsTrigger(page).getAttribute("aria-expanded") !== "true") await commentsTrigger(page).click();
      await expect(commentsTrigger(page)).toHaveAttribute("aria-expanded", "true");
      const box = await sheet(page).boundingBox();
      const viewport = await page.locator(".as-board__viewport").boundingBox();
      expect(Math.round((box?.x ?? 0) - (viewport?.x ?? 0))).toBeLessThanOrEqual(32);
      const seams = await edgeSeams(page);
      expect(Math.abs(seams.left.inside - seams.left.outside), `${palette} ${theme}: left edge ${JSON.stringify(seams.left)}`).toBeLessThan(1.5);
      expect(Math.abs(seams.bottom.inside - seams.bottom.outside), `${palette} ${theme}: bottom edge ${JSON.stringify(seams.bottom)}`).toBeLessThan(1.5);
      await close();
    };
    await inOrder([() => proveSeams("moon", "reader"), () => proveSeams("dawn", "reader"), () => proveSeams("moon", "borderloop"), () => proveSeams("dawn", "borderloop")]);

    // Borderloop: a 6px corner, its own halo, held at the 40% floor.
    const {close: closeLoop, page: loop} = await reviewPage(browser, fixture, {locale: "zh-TW", theme: "moon", mode: "annotate", width: 1600, height: 1000, palette: "borderloop"});
    const controls = loop.getByRole("group", {name: "白板檢視"});
    await controls.locator(".as-board__zoom-trigger").click();
    await zoomOut(loop, 8);
    await loop.keyboard.press("Escape");
    const floor = await paper(loop);
    expect(floor.scale).toBeCloseTo(0.4, 2);
    expect(floor.screenRadius).toBeCloseTo(6, 1);
    const halo = floor.layers.at(-2) ?? "";
    const board = await loop.locator(".as-preview-panel").evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(await luminance(loop, layerColor(halo))).toBeGreaterThan(await luminance(loop, board));
    await closeLoop();

    // Narrow: still no printed keys, no zero count, the send a line.
    const {close: closeNarrow, page: narrow} = await reviewPage(browser, fixture, {locale: "en", theme: "moon", mode: "annotate", width: 700, height: 900});
    await expect(titlebar(narrow).locator("kbd")).toHaveCount(0);
    await expectLineAccent(narrow, titlebar(narrow).getByRole("link", {name: "Connect agent"}));
    expect((await paper(narrow)).layers.length).toBeGreaterThanOrEqual(5);
    expect(await narrow.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(narrow, "en-narrow");
    await closeNarrow();
  });
});
