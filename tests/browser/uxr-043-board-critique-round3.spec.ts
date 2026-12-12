import {expect, test, type Locator, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-043 browser proof (ARTSV-45): the third board critique. The status
 * card's rows are All plus four exclusive statuses, the chosen row is drawn
 * like a chosen segment, comment cards keep no hidden reply or send space and
 * open their reply field from a Reply button, a narrow board is shorter above
 * the sheet with an outline that scrolls rather than cuts a heading, and with
 * no agent the comments panel drops its second Connect agent and keeps its
 * footer on one line.
 */
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2><p>Body</p></section><section><h2>Decision</h2><p>Review</p></section><section><h2>Risks</h2><p>Some</p></section>`;

const titlebar = (page: Page) => page.locator(".as-titlebar");
// The narrow status rows fold into a trigger since UXR-046; reading a row's
// state or count does not need the list open.
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true, includeHidden: true});
const statusRow = (page: Page, label: string) => statusCard(page).getByRole("button", {name: new RegExp(`^${label} \\d+$`, "u"), includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const filterNote = (page: Page) => inspector(page).locator(".as-comments__filter-note");

/** Counts in All, Open, Awaiting, Dispatched, Resolved order; a status with none has no row (the status card draws only non-zero rows), so it reads 0. */
async function counts(page: Page): Promise<number[]> {
  const present = await statusCard(page).locator("button").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.getAttribute("data-status") ?? "", Number(row.querySelector(".as-board-status__count")?.textContent ?? "NaN")])));
  return ["all", "open", "awaiting", "sent", "resolved"].map((status) => present[status] ?? 0);
}

async function seed(fixture: BrowserFixture, key: string): Promise<void> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Third round report"), idempotencyKey: `uxr043-publish-${key}`, name: "Third round report",
  })).body;
  await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "First point", idempotencyKey: `uxr043-thread-first-${key}`});
  await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Second point", idempotencyKey: `uxr043-thread-second-${key}`});
}

async function openAnnotate(fixture: BrowserFixture): Promise<void> {
  const {page} = fixture;
  await page.setViewportSize({width: 1600, height: 1000});
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await page.getByRole("button", {name: "Annotate", exact: true}).click();
  await expect(cards(page)).toHaveCount(2);
}

/** The chosen row's fill, text colour and shadow, and the ink and paper tokens to compare with. */
async function chosenRowPaint(page: Page) {
  return statusCard(page).locator('[aria-pressed="true"]').evaluate((row) => {
    const probe = document.createElement("span");
    probe.style.setProperty("background-color", "var(--color-ink)");
    probe.style.setProperty("color", "var(--color-paper)");
    row.append(probe);
    const tokens = getComputedStyle(probe);
    const ink = tokens.backgroundColor;
    const paper = tokens.color;
    probe.remove();
    const style = getComputedStyle(row);
    return {background: style.backgroundColor, color: style.color, ink, paper, shadow: style.boxShadow};
  });
}

/** Words on the left and Resolve all on the right of one line, the button never wrapped. */
async function footerLayout(page: Page) {
  return inspector(page).locator(".as-comments__board-gate-row").evaluate((row) => {
    const words = row.querySelector("p")?.getBoundingClientRect();
    const button = row.querySelector("button");
    const box = button?.getBoundingClientRect();
    if (words === undefined || button === null || box === undefined) throw new Error("Footer is incomplete");
    const lineHeight = Number.parseFloat(getComputedStyle(button).lineHeight) || 16;
    return {
      buttonRightOfWords: box.left >= words.right,
      buttonOneLine: button.scrollHeight <= Math.ceil(box.height) && box.height < lineHeight * 2 + 12,
      sameRow: box.top < words.bottom && words.top < box.bottom,
    };
  });
}

async function expectReplyByKeyboard(card: Locator, page: Page): Promise<void> {
  await expect(card.getByRole("textbox", {name: "Reply", exact: true})).toHaveCount(0);
  await expect(card.locator(".as-comment-reply-composer")).toHaveCount(0);
  const resolve = card.getByRole("button", {name: "Resolve", exact: true});
  await resolve.focus();
  await page.keyboard.press("Tab");
  const reply = card.getByRole("button", {name: "Reply", exact: true});
  await expect(reply).toBeFocused();
  await expect(reply).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await expect(reply).toHaveAttribute("aria-expanded", "true");
  await expect(card.getByRole("textbox", {name: "Reply", exact: true})).toBeFocused();
  await card.getByRole("button", {name: "Cancel", exact: true}).click();
  await expect(card.getByRole("textbox", {name: "Reply", exact: true})).toHaveCount(0);
}

test.describe("UXR-043 board critique, third round", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-043-B: the status rows are All and the exclusive statuses that hold a comment, the chosen row is a filled segment, and comment cards open Reply without dead space", async ({browser}) => {
    test.setTimeout(120_000);
    const {page} = fixture;
    await seed(fixture, "b");
    const cookies = await signInAdministrator(fixture.server, fixture.installation);
    const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Third reviewer"));
    await worker.registerAgent({agentSessionId: "third-session", connectionKey: "third-key", displayName: "Third reviewer", workingDirectory: "/critique"});
    await openAnnotate(fixture);

    // All leads the card and is chosen when the board opens; no filter is named.
    // Only statuses that hold a comment get a row: two Open comments, so All and Open.
    await expect(statusCard(page).locator(".as-board-status__label")).toHaveText(["All", "Open"]);
    await expect(statusRow(page, "All")).toHaveAttribute("aria-pressed", "true");
    await expect(statusCard(page).locator('[aria-pressed="true"]')).toHaveCount(1);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await expect(filterNote(page)).toHaveCount(0);

    // The chosen row has no side stripe; All, chosen at rest, is quiet and
    // unfilled since UXR-044, which tests a chosen status's fill.
    const paint = await chosenRowPaint(page);
    expect(paint.shadow).toBe("none");
    expect(paint.background).not.toBe(paint.ink);

    // A resting card ends at its actions: no hidden reply field or send below them.
    const first = cards(page).filter({hasText: "First point"});
    await page.mouse.move(800, 990);
    const space = await first.evaluate((card) => {
      const box = card.getBoundingClientRect();
      const actions = card.querySelector(".as-comment-card__actions")?.getBoundingClientRect();
      return {below: Math.round(box.bottom - (actions?.bottom ?? 0)), height: Math.round(box.height)};
    });
    expect(space.height).toBeLessThan(160);
    expect(space.below).toBeLessThanOrEqual(16);
    expect((await footerLayout(page))).toEqual({buttonOneLine: true, buttonRightOfWords: true, sameRow: true});

    // Reply is reached with Tab and opened with Enter, focus moving into the field.
    await expectReplyByKeyboard(first, page);

    // Sending both makes them Dispatched only: 0, 0, 2, 0, adding up to All.
    await titlebar(page).getByRole("button", {name: "Send to Third reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    const [all = 0, ...statuses] = await counts(page);
    expect(statuses.reduce((sum, count) => sum + count, 0)).toBe(all);

    // A chosen status is named at the top of the panel even with the card in view.
    await statusRow(page, "Dispatched").click();
    await expect(statusRow(page, "Dispatched")).toHaveAttribute("aria-pressed", "true");
    await expect(statusRow(page, "All")).toHaveAttribute("aria-pressed", "false");
    await expect(statusCard(page)).toBeInViewport();
    await expect(filterNote(page)).toContainText("Showing: Dispatched");
    await expect(cards(page)).toHaveCount(2);
    expect((await chosenRowPaint(page)).shadow).toBe("none");
    await filterNote(page).getByRole("button", {name: "Clear the comment filter"}).click();
    await expect(filterNote(page)).toHaveCount(0);
    await expect(statusRow(page, "All")).toHaveAttribute("aria-pressed", "true");
    // Open is empty now, so it has no row; pressing the chosen row again returns to All.
    await expect(statusRow(page, "Open")).toHaveCount(0);
    await expect(statusCard(page).locator(".as-board-status__label")).toHaveText(["All", "Dispatched"]);
    await statusRow(page, "Dispatched").click();
    await expect(cards(page)).toHaveCount(2);
    await statusRow(page, "Dispatched").click();
    await expect(statusRow(page, "All")).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(2);

    // Traditional Chinese: 全部 and the statuses that hold a comment, and the filter note.
    const zhContext = await browser.newContext({viewport: {width: 1600, height: 1000}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    const zhCard = zh.getByRole("group", {name: "留言狀態", exact: true});
    await expect(zhCard.locator(".as-board-status__label")).toHaveText(["全部", "已派工"]);
    await zhCard.locator('[data-status="sent"]').click();
    const zhNote = zh.locator('.as-comments[data-board-mode="true"] .as-comments__filter-note');
    await expect(zhNote).toContainText("篩選：已派工");
    await expect(zhNote.getByRole("button", {name: "清除留言篩選"})).toHaveText("清除");
    await zhContext.close();
  });

  test("UXR-043-F: with no agent the panel has one Connect agent and a one-line footer, a narrow board is shorter with an outline that never cuts a heading, and Reading opens Reply the same way", async () => {
    test.setTimeout(120_000);
    const {page} = fixture;
    await seed(fixture, "f");
    await openAnnotate(fixture);

    // No agent: Connect agent is the title bar's alone, and the footer stays one line.
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toBeVisible();
    await expect(inspector(page).getByRole("link", {name: /^Connect/u})).toHaveCount(0);
    await expect(inspector(page).locator(".as-comments__agents a")).toHaveCount(0);
    expect((await footerLayout(page))).toEqual({buttonOneLine: true, buttonRightOfWords: true, sameRow: true});

    // Choose a status so the narrow card shows a pressed row too.
    await statusRow(page, "Open").click();

    // Narrow: the outline fits or scrolls under a fade, and the sheet starts at
    // most 278px down (318px before), still 24px below the cards.
    await page.setViewportSize({width: 700, height: 900});
    // Since UXR-046 the narrow outline drops from its trigger in the board controls.
    await page.locator(".as-board-outline__toggle").click();
    await expect(page.locator(".as-board-cards nav")).toBeVisible();
    const narrow = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>(".as-board-cards nav");
      const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
      const cardsRow = document.querySelector(".as-board-cards")?.getBoundingClientRect();
      if (nav === null || sheet === undefined || cardsRow === undefined) throw new Error("Narrow board is incomplete");
      const style = getComputedStyle(nav);
      const mask = style.maskImage || style.getPropertyValue("-webkit-mask-image");
      return {
        fits: nav.scrollHeight <= nav.clientHeight,
        scrollsUnderFade: ["auto", "scroll"].includes(style.overflowY) && mask.includes("gradient"),
        sheetTop: Math.round(sheet.top),
        gapBelowCards: Math.round(sheet.top - cardsRow.bottom),
        sideways: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(narrow.fits || narrow.scrollsUnderFade).toBe(true);
    expect(narrow.sheetTop).toBeLessThanOrEqual(278);
    expect(narrow.gapBelowCards).toBeGreaterThanOrEqual(24);
    expect(narrow.sideways).toBe(false);
    // The outline's last heading can be scrolled into its card.
    const last = page.getByRole("navigation", {name: "Outline", exact: true}).getByRole("button", {name: "Risks", exact: true});
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(statusRow(page, "Open")).toHaveAttribute("aria-pressed", "true");
    expect((await chosenRowPaint(page)).shadow).toBe("none");

    // Reading's comments use the same card: Reply opens the field the same way.
    await page.setViewportSize({width: 1600, height: 1000});
    await page.getByRole("button", {name: "Reading", exact: true}).click();
    await titlebar(page).getByRole("button", {name: /^Comments/u}).click();
    const readingCard = page.locator("#review-comments-drawer .as-comment-card").filter({hasText: "Second point"});
    await expect(readingCard).toBeVisible();
    await expectReplyByKeyboard(readingCard, page);
  });
});
