import {createThreadOverApi} from "./comment-api.js";
import {expect, test} from "@playwright/test";
import {publishNew, publishVersion} from "../support/publishing.js";
import {boardZoom, chooseWidth, zoomReadout} from "./board-controls.js";
import {clickTopBarControl, localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

const longOutline = `<!doctype html><title>Long board report</title><h1>Long board report</h1>${Array.from({length: 24}, (_, index) => `<section><h2>Part ${index + 1}</h2><p>Body</p></section>`).join("")}`;
const content = '<!doctype html><title>Board report</title><style>section{min-height:900px}</style><h1>Board report</h1><section><h2>Context</h2><p>Long report context</p></section><section><h2>Decision</h2><p>Review decision</p></section>';

test.describe("Review board", () => {
  let fixture: BrowserFixture;
  let anchoredThread: string;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1600, height: 1000});
    await localLogin(fixture);
    const published = await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content, idempotencyKey: "board-report-00001", name: "Board report"});
    const revised = await publishVersion(fixture.server, fixture.installation, {artifactId: published.body.artifact.id, content, expectedCurrentVersionId: published.body.version.id, idempotencyKey: "board-report-00002"});
    anchoredThread = (await createThreadOverApi(fixture, {
      artifactId: published.body.artifact.id, versionId: revised.body.version.id,
      body: "Check the report heading", idempotencyKey: "board-anchor-0001",
      anchor: {htmlAnchor: {selector: "h1", tagName: "H1", text: "Board report"}, originalText: "Board report"},
    })).id;
    await fixture.page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(fixture.page.locator("iframe.as-artifact-frame")).toBeVisible();
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-012-B UXR-013-B UXR-014-B UXR-015-B: mode, context, widths, outline and cards form a continuous review", async () => {
    const {page} = fixture;
    const original = await page.locator("iframe.as-artifact-frame").elementHandle();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    expect(await page.locator("iframe.as-artifact-frame").evaluate((node, previous) => node === previous, original)).toBe(true);
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    // The context toggle is a board control; the details show once expanded (UXR-040).
    const context = page.getByRole("region", {name: "Document context"});
    await page.getByRole("group", {name: "Board view"}).getByRole("button", {name: "Expand context"}).click();
    await expect(page.getByRole("group", {name: "Board view"}).getByRole("button", {name: "Collapse context"})).toHaveAttribute("aria-expanded", "true");
    await expect(context).toContainText("v2");
    await page.locator(".as-version-trigger").click();
    const openCount = page.locator(".as-board-status button").filter({has: page.locator(".as-board-status__label", {hasText: /^Open$/u})}).locator(".as-board-status__count");
    await context.getByRole("button", {name: /^v1\b/u}).click();
    // With no comment yet the status card is not drawn at all.
    await expect(page.locator(".as-board-status")).toHaveCount(0);
    await context.getByRole("button", {name: /^v2\b/u}).click();
    await expect(openCount).toHaveText("1");
    await page.locator(".as-version-trigger").click();
    const outline = page.getByRole("navigation", {name: "Outline"});
    await expect(outline.getByRole("button", {name: "Decision", exact: true})).toBeVisible();
    await outline.getByRole("button", {name: "Decision", exact: true}).click();
    await expect(outline.getByRole("button", {name: "Decision", exact: true})).toHaveAttribute("aria-current", "location");
    await page.getByRole("button", {name: "Close Outline"}).click();
    await page.getByRole("button", {name: "Close Comment status"}).click();
    await expect(page.locator('.as-board[data-cards="false"]')).toBeVisible();
    await page.getByRole("button", {name: "Outline", exact: true}).click();
    await expect(outline).toBeVisible();
    const checkWidth = async (width: number) => {
      await page.setViewportSize({width, height: 1000});
      await chooseWidth(page, 1280);
      await expect.poll(() => page.locator(".as-board__sheet").evaluate((element) => {
        const sheet = element.getBoundingClientRect(); const viewport = element.parentElement?.getBoundingClientRect();
        return sheet.width <= 1281 && viewport !== undefined && sheet.top >= viewport.top + 23;
      })).toBe(true);
      await page.screenshot({animations: "disabled", path: `test-results/board/board-width-${width}.png`});
    };
    await checkWidth(1440); await checkWidth(1920); await checkWidth(2560);
    await page.getByRole("button", {name: "Free view", exact: true}).click();
    const blank = await page.locator(".as-board__viewport").boundingBox();
    if (blank === null) throw new Error("Board viewport is missing");
    await page.mouse.move(blank.x + 8, blank.y + 8);
    await page.mouse.down();
    await page.mouse.move(blank.x + 28, blank.y + 8, {steps: 5});
    await page.mouse.up();
    await expect(page.locator(".as-board__sheet")).toHaveAttribute("style", /translate\(20px/u);
    await boardZoom(page, "reset");
    const handle = page.getByRole("button", {name: "Move document (arrow keys)", exact: true});
    await handle.focus(); await handle.press("ArrowRight");
    await expect(page.locator(".as-board__sheet")).toHaveAttribute("style", /translate\(10px/u);
    await boardZoom(page, "reset");
    await expect(page.locator(".as-board__sheet")).toHaveAttribute("style", /translate\(0px/u);
    await page.reload();
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
  });

  test("UXR-017-B UXR-017-F: markers connect to selected cards after transforms and ignore spoofed messages", async () => {
    const {page} = fixture;
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const frame = page.frameLocator("iframe.as-artifact-frame");
    await frame.getByRole("button", {name: "Select comment 1", exact: true}).click();
    const card = page.locator(`[data-board-thread="${anchoredThread}"]`);
    await expect(card).toHaveAttribute("aria-current", "true");
    const line = page.locator(".as-board-connections path");
    await expect(line).toHaveAttribute("d", /^M.+C/u);
    await boardZoom(page, "out");
    const beforeWheel = await zoomReadout(page).textContent();
    const inner = frame.frameLocator("iframe").locator("h1");
    await inner.hover({force: true});
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 80);
    await page.keyboard.up("Control");
    await expect(zoomReadout(page)).not.toHaveText(beforeWheel ?? "");
    await expect(line).toHaveAttribute("d", /^M.+C/u);
    const headingBounds = await inner.boundingBox();
    if (headingBounds === null) throw new Error("Heading is not visible after zoom");
    await page.mouse.move(headingBounds.x + 2, headingBounds.y + headingBounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(headingBounds.x + Math.min(150, headingBounds.width - 2), headingBounds.y + headingBounds.height / 2, {steps: 10});
    await page.mouse.up();
    await frame.getByPlaceholder("Add a comment...", {exact: true}).fill("Feedback created after zoom");
    await frame.getByRole("button", {name: "Save", exact: true}).click();
    await expect(page.locator("#review-comments-drawer")).toContainText("Feedback created after zoom");
    await card.press("Enter");
    await page.getByRole("button", {name: "Expand context", exact: true}).click();
    await expect(line).toHaveAttribute("d", /^M.+C/u);
    await page.evaluate(() => {
      window.postMessage({type: "as-review-outline", v: 1, entries: [{id: "bad", title: "Spoofed heading", level: 1, active: true}]}, location.origin);
      window.postMessage({type: "as-review-anchor-rects", v: 1, rects: [{threadId: "bad", x: Infinity}]}, location.origin);
    });
    await expect(page.getByRole("button", {name: "Spoofed heading", exact: true})).toHaveCount(0);
    await page.screenshot({animations: "disabled", path: "test-results/board/board-desktop.png"});
    const hostColor = await page.locator("html").evaluate((node) => getComputedStyle(node).getPropertyValue("--as-action").trim());
    await expect.poll(() => frame.locator("html").evaluate((node) => getComputedStyle(node).getPropertyValue("--primary").trim())).toBe(hostColor);
    await page.getByRole("button", {name: "Use light theme", exact: true}).click();
    await page.screenshot({animations: "disabled", path: "test-results/board/board-light-desktop.png"});
    await page.getByRole("button", {name: "Use dark theme", exact: true}).click();
    await page.screenshot({animations: "disabled", path: "test-results/board/board-dark-desktop.png"});
    await page.setViewportSize({width: 700, height: 844});
    await page.locator("#review-comments-drawer").getByRole("button", {name: "Close comments", exact: true}).click();
    await page.getByRole("button", {name: "Collapse context", exact: true}).click();
    await page.screenshot({animations: "disabled", path: "test-results/board/board-dark-narrow.png"});
    await clickTopBarControl(page, "button", "Use light theme");
    await page.keyboard.press("Escape");
    await page.screenshot({animations: "disabled", path: "test-results/board/board-light-narrow.png"});
  });

  test("UXR-015-B UXR-017-B: selecting a comment card keeps the outline and its connection", async () => {
    // UAT F2 reduced: zoom, a new comment and a reply are not needed. Selecting
    // a thread from its card names the thread's file, which used to clear the
    // board geometry while the unchanged document never re-sent it.
    const {page} = fixture;
    // A comment made by selecting text in Review records the file it was made on.
    const artifactId = new URL(page.url()).searchParams.get("artifact") ?? "";
    const versionId = new URL(page.url()).searchParams.get("version") ?? "";
    const fileThread = (await createThreadOverApi(fixture, {
      artifactId, versionId, path: "index.html", body: "Decision needs a source", idempotencyKey: "board-file-anchor-01",
      anchor: {htmlAnchor: {selector: "h2", tagName: "H2", text: "Context"}, originalText: "Context"},
    })).id;
    await page.reload();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const outline = page.getByRole("navigation", {name: "Outline"});
    await expect(outline.getByRole("button", {name: "Decision", exact: true})).toBeVisible();
    const card = page.locator(`[data-board-thread="${fileThread}"]`);
    await card.click({position: {x: 8, y: 8}});
    await expect(card).toHaveAttribute("aria-current", "true");
    await expect(page).toHaveURL(/[?&]path=index\.html/u);
    await expect(outline.getByRole("button", {name: "Decision", exact: true})).toBeVisible();
    await expect(outline).not.toContainText("No headings in this preview");
    await expect(page.locator(".as-board-connections path")).toHaveAttribute("d", /^M.+C/u);
  });

  test("UXR-017-B: text-only anchors connect to their selected cards", async () => {
    const {page} = fixture;
    const artifactId = new URL(page.url()).searchParams.get("artifact") ?? "";
    const versionId = new URL(page.url()).searchParams.get("version") ?? "";
    const thread = (await createThreadOverApi(fixture, {
      artifactId, versionId, path: "index.html", body: "Text selection without a selector", idempotencyKey: "board-text-anchor-01",
      anchor: {htmlAnchor: null, originalText: "Long report context"},
    })).id;
    await page.reload();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const card = page.locator(`[data-board-thread="${thread}"]`);
    await card.click({position: {x: 8, y: 8}});
    await page.locator(".as-version-trigger").hover();
    await expect(card).toHaveAttribute("aria-current", "true");
    await expect(page.locator(".as-board-connections path")).toHaveAttribute("d", /^M.+C/u);
  });

  test("UXR-017-F: comparison clears single-document outline and geometry", async () => {
    const {page} = fixture;
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const outline = page.getByRole("navigation", {name: "Outline"});
    await expect(outline.getByRole("button", {name: "Decision", exact: true})).toBeVisible();
    await page.locator(".as-version-trigger").click();
    await page.getByRole("tab", {name: "Versions"}).click();
    // The title bar's mode group also offers Compare in Annotate (UXR-040); this is the drawer's.
    await page.locator("#review-version-drawer").getByRole("button", {name: "Compare", exact: true}).click();
    await page.getByRole("button", {name: "Side by side", exact: true}).click();
    await expect(page.locator(".as-comparison-preview")).toBeVisible();
    await expect(outline.getByRole("button", {name: "Decision", exact: true})).toHaveCount(0);
    await expect(page.locator(".as-board-connections")).toHaveCount(0);
    const before = await zoomReadout(page).textContent();
    await page.getByTitle("Version 1 preview").contentFrame().frameLocator("iframe").locator("h1").hover({force: true});
    await page.keyboard.down("Control"); await page.mouse.wheel(0, 80); await page.keyboard.up("Control");
    await expect(zoomReadout(page)).not.toHaveText(before ?? "");
  });

  test("UXR-012-F: version drawer keeps one selected tab after a comparison and artifact switch", async () => {
    const {page} = fixture;
    await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content: "<!doctype html><title>Other report</title><h1>Other report</h1>", idempotencyKey: "board-other-00001", name: "Other report"});
    await page.reload();
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    // In Annotate ‹ n/N › counts the catalog, so its button has no number (UXR-042).
    const catalog = page.getByRole("button", {name: /^Catalog/u});
    await catalog.click();
    await page.getByRole("button", {name: /Board report/u}).first().click();
    // Annotate has no bottom bar (UXR-040); the title bar names the opened artifact.
    await expect(page.locator(".as-titlebar h1")).toHaveText("Board report");
    const drawer = page.locator("#review-version-drawer");
    await page.locator(".as-version-trigger").click();
    await drawer.getByRole("tab", {name: /^Versions/u}).click();
    await drawer.getByRole("button", {name: "Compare", exact: true}).click();
    await drawer.getByRole("button", {name: "Side by side", exact: true}).click();
    await expect(page.locator(".as-comparison-preview")).toBeVisible();
    // UAT F1 also visited a Files tab; the defect only needs the Compare tab to stay active.
    await drawer.getByRole("button", {name: "Close version info", exact: true}).click();
    // Annotate has no bottom bar (UXR-040): step away and back with ← and →.
    const title = page.locator(".as-titlebar h1");
    const start = await title.textContent();
    await page.locator(".as-preview-panel").focus();
    await page.keyboard.press("ArrowRight");
    const moved = await expect(title).not.toHaveText(start ?? "", {timeout: 2_000}).then(() => true, () => false);
    if (moved) await page.keyboard.press("ArrowLeft");
    else {await page.keyboard.press("ArrowLeft"); await expect(title).not.toHaveText(start ?? ""); await page.keyboard.press("ArrowRight");}
    await expect(title).toHaveText(start ?? "");
    await page.locator(".as-version-trigger").click();
    const tabs = drawer.getByRole("tab");
    await expect(tabs.first()).toBeVisible();
    await expect(drawer.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
    const selected = drawer.locator('[role="tab"][aria-selected="true"]');
    await expect(drawer.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", (await selected.getAttribute("id")) ?? "missing");
    await expect(drawer.getByRole("tabpanel")).not.toContainText("No comparison");
  });

  test("UXR-009-B UXR-016-B: desktop board comments close and reopen from their trigger, key and close button", async () => {
    const {page} = fixture;
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const drawer = page.locator("#review-comments-drawer");
    const comments = page.getByRole("button", {name: /^Comments(?: \d+)?$/u});
    await expect(drawer).toBeVisible();
    await expect(comments).toHaveAttribute("aria-expanded", "true");
    await drawer.getByRole("button", {name: "Close comments", exact: true}).click();
    await expect(drawer).toBeHidden();
    await expect(comments).toHaveAttribute("aria-expanded", "false");
    await expect(comments).toBeFocused();
    await page.keyboard.press("c");
    await expect(drawer).toBeVisible();
    await expect(page.locator("#review-comments-drawer-title")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(comments).toBeFocused();
    await comments.click();
    await expect(drawer).toBeVisible();
    await expect(comments).toHaveAttribute("aria-expanded", "true");
  });

  test("UXR-011-F UXR-014-F: arrow keys scroll a focused board panel instead of switching artifacts", async () => {
    const {page} = fixture;
    // Since UXR-046 the narrow outline is a list dropped from the board
    // controls, so it scrolls once it holds more sections than fit; this
    // second report has enough of them.
    const second = await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content: longOutline, idempotencyKey: "board-report-second1", name: "Second board report"});
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default&artifact=${second.body.artifact.id}`);
    await page.setViewportSize({width: 700, height: 844});
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const artifact = new URL(page.url()).searchParams.get("artifact");
    const outline = page.getByRole("navigation", {name: "Outline"});
    // Opened by keyboard, as the panel is then driven by keyboard.
    await page.locator(".as-board-outline__toggle").focus();
    await page.keyboard.press("Enter");
    // The list keeps the current section in view (UXR-044), and the reading
    // position can still settle after the list opens, so the test starts
    // from wherever the list rests once it stops moving.
    const scrollTop = () => outline.evaluate((node) => node.scrollTop);
    let rest = -1;
    await expect.poll(async () => {
      const before = await scrollTop();
      await page.waitForTimeout(250);
      const after = await scrollTop();
      rest = after;
      return before === after;
    }).toBe(true);
    await outline.focus();
    await outline.press("ArrowDown");
    await expect.poll(scrollTop).toBeGreaterThan(rest);
    // The step scrolls smoothly: let it land before the key that undoes it.
    let landed = -1;
    await expect.poll(async () => {
      const before = await scrollTop();
      await page.waitForTimeout(250);
      landed = await scrollTop();
      return before === landed;
    }).toBe(true);
    expect(landed).toBeGreaterThan(rest);
    await outline.press("ArrowUp");
    await expect.poll(scrollTop).toBe(rest);
    expect(new URL(page.url()).searchParams.get("artifact")).toBe(artifact);
  });

  test("UXR-017-F: the artifact pane receives thread anchors but never comment bodies or states", async () => {
    const {page} = fixture;
    const probe = await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", idempotencyKey: "board-bridge-probe1", name: "Bridge probe",
      content: '<!doctype html><title>Bridge probe</title><h1>Probe heading</h1><script>addEventListener("message",(event)=>{if(event.data&&event.data.type==="as-review-board-annotations")document.body.dataset.received=JSON.stringify(event.data.annotations)})</script>',
    });
    const thread = (await createThreadOverApi(fixture, {
      artifactId: probe.body.artifact.id, versionId: probe.body.version.id,
      body: "Private reviewer note", idempotencyKey: "board-bridge-probe-t1",
      anchor: {htmlAnchor: {selector: "h1", tagName: "H1", text: "Probe heading"}, originalText: "Probe heading"},
    })).id;
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default&artifact=${probe.body.artifact.id}`);
    const received = page.frameLocator("iframe.as-artifact-frame").frameLocator("iframe").locator("body");
    await expect(received).toHaveAttribute("data-received", new RegExp(thread, "u"));
    const payload = await received.getAttribute("data-received") ?? "";
    expect(payload).not.toContain("Private reviewer note");
    expect(payload).toContain('"anchor":');
    expect(payload).not.toMatch(/"(?:body|state)":/u);
  });

  test("UXR-012-F UXR-013-F UXR-014-F UXR-015-F UXR-016-F: narrow board and storage failure recover", async () => {
    const {page} = fixture;
    await page.emulateMedia({reducedMotion: "reduce"});
    await page.setViewportSize({width: 700, height: 844});
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    await page.getByRole("button", {name: "Expand context", exact: true}).click();
    await expect.poll(() => page.locator("iframe.as-artifact-frame").evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(100);
    await page.getByRole("button", {name: "Collapse context", exact: true}).click();
    // Narrow cards retain independently scrollable, keyboard-accessible
    // content; the status card's counts fit without scrolling (UXR-041).
    // Since UXR-046 both drop from triggers in the board controls, and the
    // outline scrolls once it lists more sections than fit, as this long
    // report does.
    await page.locator(".as-board-status__trigger").click();
    const counts = page.locator(".as-board-status");
    await expect(counts).toBeVisible();
    expect(await counts.evaluate((node) => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
    await page.keyboard.press("Escape");
    const long = await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content: longOutline, idempotencyKey: "board-report-long-01", name: "Long board report"});
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default&artifact=${long.body.artifact.id}`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.locator(".as-board-outline__toggle").click();
    const outlineNavigation = page.getByRole("navigation", {name: "Outline"});
    await outlineNavigation.focus();
    await outlineNavigation.press("End");
    await expect.poll(() => outlineNavigation.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    // The longer list scrolls for a moment; let End reach the bottom first.
    await expect.poll(() => outlineNavigation.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop)).toBeLessThanOrEqual(1);
    await outlineNavigation.getByRole("button", {name: "Part 2", exact: true}).focus();
    expect(await outlineNavigation.evaluate((node) => {
      const selected = document.activeElement?.getBoundingClientRect();
      const bounds = node.getBoundingClientRect();
      return selected !== undefined && selected.top >= bounds.top && selected.bottom <= bounds.bottom + 1;
    })).toBe(true);
    await page.keyboard.press("Escape");
    const comments = page.getByRole("button", {name: /^Comments(?: \d+)?$/u});
    await comments.click();
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    await expect(comments).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => {Storage.prototype.setItem = () => {throw new Error("storage unavailable");};});
    await page.getByRole("button", {name: "Reading", exact: true}).click();
    await expect(page.getByRole("button", {name: "Reading", exact: true})).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
  });
});

// A phone (600 pixels and below) offers Reading only (UXR-031); the narrow
// Annotate layout is proved on a narrow touch screen above that width.
test.describe("Review board on a narrow touch screen", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser, {hasTouch: true, isMobile: true, viewport: {width: 700, height: 844}});
    await localLogin(fixture);
    const published = await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content, idempotencyKey: "board-touch-00001", name: "Board report"});
    // The status card is drawn once a comment exists, so its trigger needs one.
    await createThreadOverApi(fixture, {artifactId: published.body.artifact.id, versionId: published.body.version.id, body: "Touch point", idempotencyKey: "board-touch-thread-1"});
    await fixture.page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(fixture.page.locator("iframe.as-artifact-frame")).toBeVisible();
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-013-F UXR-015-F: expanded context on a narrow coarse-pointer screen keeps a readable preview", async () => {
    const {page} = fixture;
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    // Since UXR-046 the narrow outline and status are triggers in the board controls.
    await expect(page.locator(".as-board-outline__toggle")).toBeVisible();
    await expect(page.locator(".as-board-status__trigger")).toBeVisible();
    const previewHeight = () => page.locator("iframe.as-artifact-frame").evaluate((node) => node.getBoundingClientRect().height);
    const collapsed = await previewHeight();
    await page.getByRole("button", {name: "Expand context", exact: true}).click();
    await expect(page.getByRole("button", {name: "Collapse context", exact: true})).toHaveAttribute("aria-expanded", "true");
    // The board owns the space between the title bar and the bottom bar.
    // Expanded context takes the cards' place, so the document keeps at least
    // half of that space and never less than it had while context was collapsed.
    const board = await page.locator(".as-board").evaluate((node) => node.getBoundingClientRect().height);
    const expanded = await previewHeight();
    expect(expanded).toBeGreaterThanOrEqual(board / 2);
    expect(expanded).toBeGreaterThanOrEqual(collapsed);
    await expect(page.locator(".as-board-cards")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await boardZoom(page, "reset");
    await page.getByRole("button", {name: "Collapse context", exact: true}).click();
    await expect(page.locator(".as-board-outline__toggle")).toBeVisible();
    await expect(page.locator(".as-board-status__trigger")).toBeVisible();
    await page.locator(".as-board-outline__toggle").click();
    await expect(page.getByRole("navigation", {name: "Outline"})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator(".as-board-status__trigger").click();
    await expect(page.locator(".as-board-status")).toBeVisible();
    await page.keyboard.press("Escape");
    expect(await previewHeight()).toBe(collapsed);
  });
});
