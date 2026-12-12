import {expect, test, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-044 browser proof (ARTSV-46): the fourth board critique. After a send
 * the title bar's send position reports what the agent holds instead of a
 * dimmed send; Resolve all takes only the Open row and counts it; the chosen
 * status row follows the palette's chosen segment while All stays quiet; a
 * narrow outline card is a menu naming the current section; and the status
 * rows, Reply, the author and the agent row read consistently.
 */
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2><p>Body</p></section><section><h2>Decision</h2><p>Review</p></section><section><h2>Risks</h2><p>Some</p></section>`;

const titlebar = (page: Page) => page.locator(".as-titlebar");
// The narrow status rows fold into a trigger since UXR-046; reading a row's
// state or count does not need the list open.
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true, includeHidden: true});
const statusRow = (page: Page, label: string) => statusCard(page).getByRole("button", {name: new RegExp(`^${label} \\d+$`, "u"), includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const footer = (page: Page) => inspector(page).locator(".as-comments__board-gate");
const resolveAll = (page: Page) => inspector(page).locator(".as-comments__board-gate-row button");

/** Counts in All, Open, Awaiting, Dispatched, Resolved order; a status with none has no row (the status card draws only non-zero rows), so it reads 0. */
async function counts(page: Page): Promise<number[]> {
  const present = await statusCard(page).locator("button").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.getAttribute("data-status") ?? "", Number(row.querySelector(".as-board-status__count")?.textContent ?? "NaN")])));
  return ["all", "open", "awaiting", "sent", "resolved"].map((status) => present[status] ?? 0);
}

async function seed(fixture: BrowserFixture, key: string): Promise<void> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Fourth round report"), idempotencyKey: `uxr044-publish-${key}`, name: "Fourth round report",
  })).body;
  await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "First point", idempotencyKey: `uxr044-thread-first-${key}`});
  await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Second point", idempotencyKey: `uxr044-thread-second-${key}`});
}

async function connectAgent(fixture: BrowserFixture, key: string): Promise<void> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Fourth reviewer"));
  await worker.registerAgent({agentSessionId: `fourth-session-${key}`, connectionKey: `fourth-key-${key}`, displayName: "Fourth reviewer", workingDirectory: "/critique"});
}

async function openAnnotate(fixture: BrowserFixture, width = 1600, height = 1000): Promise<void> {
  const {page} = fixture;
  await page.setViewportSize({width, height});
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await page.getByRole("button", {name: "Annotate", exact: true}).click();
}

/** A CSS colour's alpha: 0 for a transparent fill, 1 for an opaque one. */
function alpha(color: string): number {
  const parts = /rgba?\(([^)]+)\)/u.exec(color)?.[1]?.split(/[ ,/]+/u).filter(Boolean) ?? [];
  return parts.length === 4 ? Number(parts[3]) : 1;
}

/** A pressed row's paint beside the palette's chosen segment. */
async function pressedPaint(page: Page, status: string) {
  const paint = await statusCard(page).locator(`[data-status="${status}"]`).evaluate((row) => {
    const track = document.createElement("div");
    track.className = "as-segmented";
    const segment = document.createElement("button");
    segment.className = "as-bar-button";
    segment.setAttribute("aria-pressed", "true");
    track.append(segment);
    document.body.append(track);
    const chosen = getComputedStyle(segment);
    const segmentPaint = {background: chosen.backgroundColor, color: chosen.color};
    track.remove();
    const style = getComputedStyle(row);
    return {background: style.backgroundColor, color: style.color, segment: segmentPaint, shadow: style.boxShadow};
  });
  return {...paint, backgroundAlpha: alpha(paint.background)};
}

test.describe("UXR-044 board critique, fourth round", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-044-B: after a send the title bar shows Dispatched N and opens it, Resolve all takes only Open with its count, and the chosen rows, Reply, author and agent row read consistently", async ({browser}) => {
    test.setTimeout(150_000);
    const {page} = fixture;
    await seed(fixture, "b");
    await connectAgent(fixture, "b");
    await page.emulateMedia({colorScheme: "dark"});
    await openAnnotate(fixture);
    await expect(cards(page)).toHaveCount(2);

    // Every status row explains itself; the agent row names what is connected.
    const titles = await statusCard(page).locator("button").evaluateAll((rows) => rows.map((row) => [row.getAttribute("data-status"), (row.getAttribute("title") ?? "").length > 12]));
    // Only the statuses that hold a comment have a row: two Open comments, so All and Open.
    expect(titles).toEqual([["all", true], ["open", true]]);
    await expect(inspector(page).locator(".as-comments__agents")).toContainText("1 agent connected");

    // All, chosen at rest, is quiet: no fill, unlike the title bar's send.
    const allPaint = await pressedPaint(page, "all");
    expect(allPaint.backgroundAlpha).toBe(0);
    expect(allPaint.shadow).toBe("none");

    // Resolve all names how many open threads it takes.
    await expect(resolveAll(page)).toHaveText("Resolve all open comments (2)");
    await expect(resolveAll(page)).toBeEnabled();

    // Reply is a quiet button, not a link.
    const reply = cards(page).first().getByRole("button", {name: "Reply", exact: true});
    expect(await reply.evaluate((button) => getComputedStyle(button).textDecorationLine)).toBe("none");

    // Send both: the send position becomes the waiting control, drawn secondary; UXR-045 dropped its count.
    await titlebar(page).getByRole("button", {name: "Send to Fourth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    const waiting = titlebar(page).getByRole("button", {name: "Queued · Waiting for agent", exact: true});
    await expect(waiting).toBeVisible();
    await expect(waiting).toBeEnabled();
    await expect(waiting).not.toHaveClass(/as-bar-button--accent/u);
    await expect(titlebar(page).locator(".as-titlebar__send button:disabled")).toHaveCount(0);

    // Nothing open is left, so Resolve all is disabled and says why.
    await expect(resolveAll(page)).toHaveText("Resolve all open comments (0)");
    await expect(resolveAll(page)).toBeDisabled();
    await expect(resolveAll(page)).toHaveAttribute("title", /No open comments to resolve/u);
    await expect(resolveAll(page)).toHaveAccessibleDescription(/No open comments to resolve/u);

    // With the comments closed, the status control opens them on Dispatched.
    await titlebar(page).getByRole("button", {name: /^Comments/u}).click();
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    await waiting.click();
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await expect(statusRow(page, "Dispatched")).toHaveAttribute("aria-pressed", "true");
    await expect(inspector(page).locator(".as-comments__filter-note")).toContainText("Showing: Dispatched");
    await expect(cards(page)).toHaveCount(2);

    // A chosen status takes the palette's chosen segment.
    const sentPaint = await pressedPaint(page, "sent");
    expect(sentPaint.background).toBe(sentPaint.segment.background);
    expect(sentPaint.color).toBe(sentPaint.segment.color);
    expect(sentPaint.shadow).toBe("none");

    // A dispatched card takes replies too.
    const held = cards(page).filter({hasText: "First point"});
    await held.getByRole("button", {name: "Reply", exact: true}).click();
    await held.getByRole("textbox", {name: "Reply", exact: true}).fill("Also check the summary");
    await held.getByRole("button", {name: "Post reply", exact: true}).click();
    await expect(held).toContainText("Also check the summary");
    await expect(held.locator(".as-comment-replies header strong")).toHaveText("You");

    // A new comment of the reader's own reads You and can be sent again.
    await inspector(page).locator(".as-comments__filter-note").getByRole("button", {name: "Clear the comment filter"}).click();
    await inspector(page).getByRole("button", {name: "Add a page comment", exact: true}).click();
    await inspector(page).getByRole("textbox", {name: "Add a comment"}).fill("Third point");
    await inspector(page).getByRole("button", {name: "Post comment", exact: true}).click();
    const own = cards(page).filter({hasText: "Third point"});
    await expect(own.locator("header strong")).toHaveText("You");
    await expect(titlebar(page).getByRole("button", {name: "Send to Fourth reviewer", exact: true})).toBeVisible();

    // Resolve all takes only that open thread; the two dispatched stay held.
    await expect.poll(() => counts(page)).toEqual([3, 1, 0, 2, 0]);
    // Every row that is drawn explains itself, Dispatched included.
    expect(await statusCard(page).locator("button").evaluateAll((rows) => rows.map((row) => [row.getAttribute("data-status"), (row.getAttribute("title") ?? "").length > 12])))
      .toEqual([["all", true], ["open", true], ["sent", true]]);
    await expect(statusCard(page).locator('[data-status="sent"]')).toHaveAttribute("title", /dispatched to an agent/u);
    await expect(resolveAll(page)).toHaveText("Resolve all open comments (1)");
    await resolveAll(page).click();
    await expect(page.getByText("Resolved 1 comment.")).toBeVisible();
    await expect.poll(() => counts(page)).toEqual([3, 0, 0, 2, 1]);
    await expect(waiting).toBeVisible();

    // Traditional Chinese: the waiting state, the counted Resolve all, 你 and the agent row.
    const zhContext = await browser.newContext({colorScheme: "dark", viewport: {width: 1600, height: 1000}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(zh.locator(".as-titlebar").getByRole("button", {name: "排隊中 · 等待 Agent", exact: true})).toBeVisible();
    const zhInspector = zh.locator('.as-comments[data-board-mode="true"]');
    await expect(zhInspector.locator(".as-comments__board-gate-row button")).toHaveText("全部標為已解決（0）");
    await expect(zhInspector.locator(".as-comments__agents")).toContainText("1 個 Agent 已連線");
    await expect(zhInspector.locator(".as-comment-card").filter({hasText: "Also check the summary"}).locator(".as-comment-replies header strong")).toHaveText("你");
    await expect(zh.getByRole("group", {name: "留言狀態", exact: true}).locator('[data-status="sent"]')).toHaveAttribute("title", /已交給 Agent/u);
    await zhContext.close();
  });

  test("UXR-044-F: at 700 by 900 the outline card shows a section instead of the repeated title, status labels lead their counts, All stays quiet, and the waiting control opens the drawer", async () => {
    test.setTimeout(150_000);
    const {page} = fixture;
    await seed(fixture, "f");
    await connectAgent(fixture, "f");
    await page.emulateMedia({colorScheme: "dark"});
    await openAnnotate(fixture, 700, 900);

    // The outline's rows are sections, never the title the bar already shows.
    // Since UXR-046 the narrow outline opens from its ▾ n/N trigger in the
    // board controls, so the list's first row is Context.
    const outline = page.getByRole("navigation", {name: "Outline", exact: true});
    await page.locator(".as-board-outline__toggle").click();
    await expect(outline).toBeVisible();
    await expect(outline.getByRole("button", {name: "Fourth round report", exact: true})).toBeHidden();
    const inView = () => outline.evaluate((nav) => {
      const bounds = nav.getBoundingClientRect();
      return [...nav.querySelectorAll("button")].filter((entry) => {
        const box = entry.getBoundingClientRect();
        return box.height > 0 && box.top >= bounds.top - 1 && box.top < bounds.bottom - 8;
      }).map((entry) => entry.textContent);
    });
    expect((await inView())[0]).toBe("Context");
    // Every other section stays reachable, and choosing one keeps it in view.
    await outline.getByRole("button", {name: "Risks", exact: true}).scrollIntoViewIfNeeded();
    await expect(outline.getByRole("button", {name: "Risks", exact: true})).toBeInViewport();
    await page.keyboard.press("Escape");

    // The narrow status rows drop from their trigger since UXR-046.
    await page.locator(".as-board-status__trigger").click();

    // Labels lead their counts at narrow width too, and each row explains itself.
    const order = await statusCard(page).locator("button").evaluateAll((rows) => rows.map((row) => {
      const label = row.querySelector(".as-board-status__label")?.getBoundingClientRect();
      const count = row.querySelector(".as-board-status__count")?.getBoundingClientRect();
      return label !== undefined && count !== undefined && label.left < count.left && row.getAttribute("title") !== null;
    }));
    // All and Open: the rows drawn are the statuses that hold a comment.
    expect(order).toEqual([true, true]);
    const allPaint = await pressedPaint(page, "all");
    expect(allPaint.backgroundAlpha).toBe(0);
    await page.keyboard.press("Escape");

    // The sheet starts no lower than before (274px at 700 by 900), 24px below the cards.
    const frame = await page.evaluate(() => {
      const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
      const cardsRow = document.querySelector(".as-board-cards")?.getBoundingClientRect();
      if (sheet === undefined || cardsRow === undefined) throw new Error("Narrow board is incomplete");
      return {gap: Math.round(sheet.top - cardsRow.bottom), sideways: document.documentElement.scrollWidth > window.innerWidth, top: Math.round(sheet.top)};
    });
    expect(frame.top).toBeLessThanOrEqual(274);
    expect(frame.gap).toBeGreaterThanOrEqual(24);
    expect(frame.sideways).toBe(false);

    // Send from the title bar, then the waiting control opens the drawer on Dispatched.
    await titlebar(page).getByRole("button", {name: "Send to Fourth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    const waiting = titlebar(page).getByRole("button", {name: "Queued · Waiting for agent", exact: true});
    await expect(waiting).toBeVisible();
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    await waiting.click();
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await expect(statusRow(page, "Dispatched")).toHaveAttribute("aria-pressed", "true");
    await expect(inspector(page).locator(".as-comments__filter-note")).toContainText("Showing: Dispatched");
    await expect(footer(page).locator(".as-comments__board-gate-row button")).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  });
});
