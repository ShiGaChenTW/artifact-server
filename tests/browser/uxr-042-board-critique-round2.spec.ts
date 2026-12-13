import {expect, test, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew, publishVersion} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-042 browser proof (ARTSV-44): the second board critique. Comment cards
 * keep their own height, the outline card is the Outline and the catalog
 * button drops the count ‹ n/N › already gives, the status card's counts are
 * the comments' filters, zoom and width are popover menus, the board controls
 * lead the cards column so the sheet starts higher, and a narrow title bar
 * keeps the version, Compare and Info in More.
 */
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2><p>Body</p></section><section><h2>Decision</h2><p>Review</p></section>`;

const titlebar = (page: Page) => page.locator(".as-titlebar");
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true});
const statusFilter = (page: Page, label: string) => statusCard(page).getByRole("button", {name: new RegExp(`^${label} \\d+$`, "u")});
const statusCount = (page: Page, label: string) => statusFilter(page, label).locator(".as-board-status__count");
const cards = (page: Page) => page.locator('.as-comments[data-board-mode="true"] .as-comment-card');
const zoomMenu = (page: Page) => page.getByRole("group", {name: "Board view"}).getByRole("button", {name: /^Zoom \d+%$/u});

async function connectAgent(fixture: BrowserFixture, name: string): Promise<void> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], name));
  await worker.registerAgent({agentSessionId: `${name}-session`, connectionKey: `${name}-key`, displayName: name, workingDirectory: "/critique"});
}

/** Where the sheet sits under the title bar, and what lies between them. */
async function sheetTop(page: Page) {
  return page.evaluate(() => {
    const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
    const bar = document.querySelector(".as-titlebar")?.getBoundingClientRect();
    const controls = document.querySelector(".as-board__controls")?.getBoundingClientRect();
    if (sheet === undefined || bar === undefined || controls === undefined) throw new Error("Board is incomplete");
    // A control row above the sheet would overlap it horizontally.
    const controlsAbove = controls.bottom <= sheet.top && controls.right > sheet.left && controls.left < sheet.right;
    return {belowTitleBar: Math.round(sheet.top - bar.bottom), controlsAbove};
  });
}

test.describe("UXR-042 board critique, second round", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-042-B: cards keep their height, Outline is named once, the status card filters the comments, zoom and width are menus, and the sheet starts higher", async ({browser}) => {
    test.setTimeout(120_000);
    const {page} = fixture;
    await page.setViewportSize({width: 1600, height: 1000});
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Earlier report"), idempotencyKey: "uxr042-publish-earlier", name: "Earlier report",
    });
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Round two report"), idempotencyKey: "uxr042-publish-b", name: "Round two report",
    })).body;
    await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Only point", idempotencyKey: "uxr042-only-point"});
    await connectAgent(fixture, "Round reviewer");
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();

    // Reading still counts the catalog on its button; it has no ‹ n/N ›.
    const catalogCount = titlebar(page).locator(".as-catalog-trigger .as-bar-button__count");
    await expect(catalogCount).toHaveText("2");
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const inspector = page.locator('.as-comments[data-board-mode="true"]');
    await expect(cards(page)).toHaveCount(1);

    // One comment: its card is its own height, far shorter than the column.
    const heights = await inspector.locator(".as-comment-list").evaluate((list) => ({
      card: list.querySelector(".as-comment-card")?.getBoundingClientRect().height ?? 0,
      list: list.getBoundingClientRect().height,
    }));
    expect(heights.card).toBeGreaterThan(0);
    expect(heights.card).toBeLessThan(heights.list / 2);

    // The headings card is the Outline; the catalog keeps its name, and with
    // ‹ 1/2 › beside it the catalog button shows no number.
    await expect(page.locator(".as-board-cards section").first().locator("header strong")).toHaveText("Outline");
    await expect(page.getByRole("navigation", {name: "Outline", exact: true}).getByRole("button", {name: "Decision", exact: true})).toBeVisible();
    await expect(page.getByText("Document outline", {exact: true})).toHaveCount(0);
    await expect(titlebar(page).getByRole("group", {name: "Step through the catalog"}).getByRole("status")).toHaveText("1/2");
    // Annotate counts the catalog as Reading does (round 4, S3).
    await expect(catalogCount).toHaveText("2");

    // The card's close is a borderless 24px icon button.
    const close = page.getByRole("button", {name: "Close Comment status", exact: true});
    expect(await close.evaluate((button) => {
      const box = button.getBoundingClientRect();
      return [Math.round(box.width), Math.round(box.height), getComputedStyle(button).borderTopWidth];
    })).toEqual([24, 24, "0px"]);

    // The status card is the filter: the panel has no filter row of its own,
    // and pressing the chosen status again shows all. All leads the card and
    // starts pressed (UXR-043, which replaced the Open default).
    await expect(inspector.locator(".as-comments__filters")).toHaveCount(0);
    // Only statuses that hold a comment get a row: one Open comment, so All and Open.
    await expect(statusCard(page).getByRole("button")).toHaveCount(2);
    await expect(statusFilter(page, "All")).toHaveAttribute("aria-pressed", "true");
    await expect(statusCount(page, "Open")).toHaveText("1");

    // Send the one comment, then add another: Dispatched filters to the sent one.
    await titlebar(page).getByRole("button", {name: "Send to Round reviewer", exact: true}).click();
    await expect(statusCount(page, "Dispatched")).toHaveText("1");
    await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Second point", idempotencyKey: "uxr042-second-point"});
    await page.getByRole("button", {name: "More actions"}).click();
    await page.getByRole("menuitem", {name: "Reload view", exact: true}).click();
    // The statuses are exclusive (UXR-043): the sent thread is Dispatched only.
    await expect(statusCount(page, "Open")).toHaveText("1");
    await expect(cards(page)).toHaveCount(2);
    await statusFilter(page, "Dispatched").click();
    await expect(statusFilter(page, "Dispatched")).toHaveAttribute("aria-pressed", "true");
    await expect(statusFilter(page, "Open")).toHaveAttribute("aria-pressed", "false");
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Only point");

    // Resolve the undispatched one; Resolved filters to it.
    await statusFilter(page, "Open").click();
    await cards(page).filter({hasText: "Second point"}).getByRole("button", {name: "Resolve", exact: true}).click();
    await expect(statusCount(page, "Resolved")).toHaveText("1");
    await statusFilter(page, "Resolved").click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Second point");
    // Pressing the chosen status again returns to All: every thread shows.
    await statusFilter(page, "Resolved").click();
    await expect(statusCard(page).locator('[aria-pressed="true"]')).toHaveCount(1);
    await expect(statusFilter(page, "All")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(2);
    // All needs no filter note.
    await expect(inspector.locator(".as-comments__filter-note")).toHaveCount(0);

    // Zoom is one menu: −, the percentage and +, Fit width and Reset position.
    const sheet = page.locator(".as-board__sheet");
    await zoomMenu(page).click();
    const zoom = page.getByRole("dialog", {name: "Zoom", exact: true});
    const readout = zoom.getByRole("status", {name: "Zoom", exact: true});
    await expect(readout).toHaveText("100%");
    await zoom.getByRole("button", {name: "Zoom +", exact: true}).click();
    await expect(readout).toHaveText("110%");
    await expect(zoomMenu(page)).toHaveAccessibleName("Zoom 110%");
    await zoom.getByRole("button", {name: "Fit width", exact: true}).click();
    await expect(readout).toHaveText("100%");
    await expect(zoom.getByRole("button", {name: "Reset position", exact: true})).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(zoom).toBeHidden();

    // Width is a menu named Document width, not a native select.
    await expect(page.getByRole("group", {name: "Board view"}).getByRole("combobox")).toHaveCount(0);
    const width = page.getByRole("button", {name: "Document width", exact: true});
    await expect(width).toHaveAccessibleDescription("Original 780px");
    await width.click();
    const widths = page.getByRole("dialog", {name: "Document width", exact: true}).getByRole("button");
    // A width wider than the sheet's room adds a note under its label; the labels read the same.
    await expect(page.getByRole("dialog", {name: "Document width", exact: true}).locator(".as-board-menu__label")).toHaveText(["Narrow 560px", "Original 780px", "Wide 1280px"]);
    await expect(widths.nth(1)).toHaveAttribute("aria-pressed", "true");
    await widths.nth(2).click();
    await expect(width).toHaveAccessibleDescription(/^Wide 1280px/u);
    // Wide lays out at 1280px or the board's width less 48px, whichever is less.
    const wideWidth = await page.locator(".as-board__viewport").evaluate((viewport) => Math.min(1280, viewport.clientWidth - 48));
    expect(wideWidth).toBeGreaterThan(780);
    await expect.poll(async () => Math.round((await sheet.boundingBox())?.width ?? 0)).toBe(wideWidth);

    // The controls lead the cards column, so no row of them sits above the
    // sheet: it starts less than 52px under the title bar (84px before) and
    // still keeps the 24px board rule, before and after zooming.
    const top = await sheetTop(page);
    expect(top.controlsAbove).toBe(false);
    expect(top.belowTitleBar).toBeGreaterThanOrEqual(24);
    expect(top.belowTitleBar).toBeLessThanOrEqual(52);
    await zoomMenu(page).click();
    await zoom.getByRole("button", {name: "Zoom −", exact: true}).click();
    await page.keyboard.press("Escape");
    expect((await sheetTop(page)).belowTitleBar).toBeGreaterThanOrEqual(24);

    // Traditional Chinese names: 文件大綱, 文件寬度, the four statuses and 縮放.
    const zhContext = await browser.newContext({viewport: {width: 1600, height: 1000}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(zh.getByRole("navigation", {name: "文件大綱", exact: true})).toBeVisible();
    await expect(zh.getByText("文件目錄", {exact: true})).toHaveCount(0);
    await expect(zh.getByRole("button", {name: "文件寬度", exact: true})).toHaveAccessibleDescription("原始寬度 780px");
    // Statuses with no comment have no row: one thread is dispatched, one resolved.
    await expect(zh.getByRole("group", {name: "留言狀態", exact: true}).locator(".as-board-status__label")).toHaveText(["全部", "已派工", "已解決"]);
    await expect(zh.getByRole("button", {name: /^縮放 \d+%$/u})).toBeVisible();
    await zhContext.close();
  });

  test("UXR-042-F: where the status card cannot be seen the comments name the filter with Clear, narrow More holds the version, Compare and Info, and Reading keeps its filter row", async () => {
    test.setTimeout(120_000);
    const {page} = fixture;
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Narrow round report"), idempotencyKey: "uxr042-publish-f", name: "Narrow round report",
    })).body;
    const revised = (await publishVersion(fixture.server, fixture.installation, {artifactId: published.artifact.id, content: content("Narrow round report").replace("Body", "Revised"), expectedCurrentVersionId: published.version.id, idempotencyKey: "uxr042-version-2"})).body;
    await Promise.all(["First narrow point", "Second narrow point"].map((body) =>
      createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: revised.version.id, body, idempotencyKey: `uxr042-f-${body}`})));
    await page.setViewportSize({width: 1600, height: 1000});
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const inspector = page.locator('.as-comments[data-board-mode="true"]');
    await expect(statusCount(page, "Open")).toHaveText("2");

    // Wide, card closed: the comments say what they are filtered to, and Clear shows all.
    await statusFilter(page, "Open").click();
    await page.getByRole("button", {name: "Close Comment status", exact: true}).click();
    const note = inspector.locator(".as-comments__filter-note");
    await expect(note).toContainText("Showing: Open");
    await note.getByRole("button", {name: "Clear the comment filter"}).click();
    await expect(note).toHaveCount(0);
    await page.locator(".as-board-cards").getByRole("button", {name: "Comment status", exact: true}).click();
    await expect(statusFilter(page, "All")).toHaveAttribute("aria-pressed", "true");

    // Narrow: pressing a status opens the comments over the board with the filter named.
    await page.setViewportSize({width: 700, height: 900});
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    // Since UXR-046 the narrow status rows drop from a trigger in the board controls.
    await page.locator(".as-board-status__trigger").click();
    await statusFilter(page, "Open").click();
    const drawer = page.locator("#review-comments-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.locator(".as-comments__filter-note")).toContainText("Showing: Open");
    await expect(drawer.locator(".as-comment-card")).toHaveCount(2);
    await drawer.getByRole("button", {name: "Clear the comment filter"}).click();
    await expect(drawer.locator(".as-comments__filter-note")).toHaveCount(0);
    await page.locator("[data-drawer-scrim]").click({position: {x: 10, y: 400}});
    await expect(drawer).toBeHidden();

    // An expanded context replaces the cards; the filter is still named in the comments.
    await page.locator(".as-board-status__trigger").click();
    await statusFilter(page, "Open").click();
    await page.locator("[data-drawer-scrim]").click({position: {x: 10, y: 400}});
    await page.getByRole("group", {name: "Board view"}).getByRole("button", {name: "Expand context", exact: true}).click();
    await expect(page.locator(".as-board-cards")).toBeHidden();
    await titlebar(page).getByRole("button", {name: /^Comments/u}).click();
    await expect(drawer.locator(".as-comments__filter-note")).toContainText("Showing: Open");
    await page.locator("[data-drawer-scrim]").click({position: {x: 10, y: 400}});
    await page.getByRole("group", {name: "Board view"}).getByRole("button", {name: "Collapse context", exact: true}).click();

    // Narrow title bar: the version, Compare and Info live in More.
    await Promise.all([".as-version-trigger", ".as-compare-trigger", ".as-info-trigger"].map((selector) => expect(titlebar(page).locator(selector)).toBeHidden()));
    await titlebar(page).getByRole("button", {name: "More actions"}).click();
    const more = page.getByRole("menu", {name: "More actions"});
    await expect(more.getByRole("menuitem", {name: /^Version \d+ \(Current version\)$/u})).toBeVisible();
    await expect(more.getByRole("menuitem", {name: "Info", exact: true})).toBeVisible();
    await more.getByRole("menuitem", {name: "Compare", exact: true}).click();
    await expect(page.locator("#review-version-drawer")).toBeVisible();
    await page.locator("[data-drawer-scrim]").click({position: {x: 10, y: 400}});
    await expect(page.locator("#review-version-drawer")).toBeHidden();

    // The zoom and width menus fit a narrow screen and the page never scrolls sideways.
    await zoomMenu(page).click();
    await expect(page.getByRole("dialog", {name: "Zoom", exact: true}).getByRole("button", {name: "Zoom +", exact: true})).toBeInViewport();
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Wide again, More drops the narrow entries and the title bar shows them.
    await page.setViewportSize({width: 1600, height: 1000});
    await expect(titlebar(page).locator(".as-version-trigger")).toBeVisible();
    await titlebar(page).getByRole("button", {name: "More actions"}).click();
    await expect(page.getByRole("menu", {name: "More actions"}).getByRole("menuitem", {name: "Compare", exact: true})).toBeHidden();
    await page.keyboard.press("Escape");

    // Reading keeps the comments panel's own filter row, with its counts.
    await page.getByRole("button", {name: "Reading", exact: true}).click();
    await titlebar(page).getByRole("button", {name: /^Comments/u}).click();
    const readingFilters = page.locator("#review-comments-drawer .as-comments__filters");
    await expect(readingFilters).toBeVisible();
    await expect(readingFilters.getByRole("button", {name: "Open", exact: true})).toBeVisible();
    await expect(page.locator(".as-board-status")).toHaveCount(0);
  });
});
