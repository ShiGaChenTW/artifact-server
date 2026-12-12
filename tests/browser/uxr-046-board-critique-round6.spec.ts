import {expect, test, type Browser, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, MutableClock, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-046 browser proof (ARTSV-50): the sixth board critique. Cancel send
 * says how many comments it calls back, can be undone, and asks first once an
 * agent has claimed the dispatch; an offline queue says so and the Dispatched
 * view offers Connect agent; the board names claimed and delivered Working;
 * at 760 pixels and below the outline and status fold into the board
 * controls; and the footer says once that nothing is left.
 */
const filler = "<p>Body text for the section.</p>".repeat(20);
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2>${filler}</section><section><h2>Decision</h2>${filler}</section><section><h2>Risks</h2>${filler}</section>`;

const titlebar = (page: Page) => page.locator(".as-titlebar");
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true, includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const card = (page: Page, body: string) => cards(page).filter({hasText: body});
const footerWords = (page: Page) => inspector(page).locator(".as-comments__board-gate-words");
const waiting = (page: Page) => titlebar(page).locator(".as-comments__waiting");
const toast = (page: Page) => page.locator("section[role='status']").filter({hasText: /dispatch|派工/u});

/** Counts in All, Open, Awaiting, Dispatched, Resolved order; a status with none has no row (the status card draws only non-zero rows), so it reads 0. */
async function counts(page: Page): Promise<number[]> {
  const present = await statusCard(page).locator("button").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.getAttribute("data-status") ?? "", Number(row.querySelector(".as-board-status__count")?.textContent ?? "NaN")])));
  return ["all", "open", "awaiting", "sent", "resolved"].map((status) => present[status] ?? 0);
}

async function seed(fixture: BrowserFixture, key: string): Promise<void> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Sixth round report"), idempotencyKey: `uxr046-publish-${key}`, name: "Sixth round report",
  })).body;
  await Promise.all(["First point", "Second point"].map((body) =>
    createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr046-thread-${body}-${key}`})));
}

async function connectAgent(fixture: BrowserFixture, key: string): Promise<{readonly agentId: string; readonly worker: ApiClient}> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Sixth reviewer"));
  const agent = await worker.registerAgent({agentSessionId: `sixth-session-${key}`, connectionKey: `sixth-key-${key}`, displayName: "Sixth reviewer", workingDirectory: "/critique"});
  return {agentId: agent.id, worker};
}

async function openAnnotate(fixture: BrowserFixture, width = 1600, height = 1000): Promise<void> {
  const {page} = fixture;
  await page.setViewportSize({width, height});
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await page.getByRole("button", {name: "Annotate", exact: true}).click();
}

async function chinesePage(browser: Browser, fixture: BrowserFixture, width: number, height: number): Promise<{readonly close: () => Promise<void>; readonly page: Page}> {
  const context = await browser.newContext({viewport: {width, height}});
  await context.addCookies(await fixture.context.cookies());
  await context.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.setItem("artifact-review-locale", "zh-TW");
    localStorage.setItem("artifact-review-mode", "annotate");
  });
  const page = await context.newPage();
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  return {close: () => context.close(), page};
}

test.describe("UXR-046 board critique, sixth round", () => {
  // The server runs on a clock the test owns, so the agent can go offline by
  // aging its heartbeat while its dispatch still holds the threads.
  let fixture: BrowserFixture;
  let clock: MutableClock;
  test.beforeEach(async ({browser}) => {
    clock = new MutableClock();
    const installation = await createTestInstallation();
    const server = await startTestServer(installation, {clock});
    const context = await englishContext(browser);
    fixture = {context, installation, page: await context.newPage(), server};
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-046-B: Cancel send names its count, is announced with an Undo that sends the same threads again, asks first once claimed, the board reads Working, and the footer says it once", async ({browser}) => {
    test.setTimeout(180_000);
    const {page} = fixture;
    await seed(fixture, "b");
    const {agentId, worker} = await connectAgent(fixture, "b");
    await openAnnotate(fixture);
    await expect(cards(page)).toHaveCount(2);

    // One send carries both threads: each card's cancel says it calls back two.
    await titlebar(page).getByRole("button", {name: "Send to Sixth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await expect(card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true})).toBeVisible();
    await expect(card(page, "Second point").getByRole("button", {name: "Cancel dispatch (2)", exact: true})).toBeVisible();

    // Held with nothing to send, the footer has one sentence, which is its
    // status and the disabled Resolve all's description.
    await expect(footerWords(page).locator("p")).toHaveCount(1);
    await expect(footerWords(page).getByRole("status")).toHaveText("No open comments to resolve. Dispatched comments wait for the agent.");
    await expect(inspector(page).locator(".as-comments__board-gate-row > button")).toHaveAccessibleDescription("No open comments to resolve. Dispatched comments wait for the agent.");

    // A queued dispatch cancels at once; the toast is a status region with Undo.
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    await expect(page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect(toast(page)).toContainText("Canceled the dispatch to Sixth reviewer: 2 comments back in Open.");
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await expect(titlebar(page).getByRole("button", {name: "Send to Sixth reviewer", exact: true})).toBeVisible();

    // Undo sends the same two threads to the same agent again. The server's
    // clock moves on first, so the new dispatch is the newest by time.
    clock.advance(1_000);
    await toast(page).getByRole("button", {name: "Undo", exact: true}).click();
    await expect(page.locator("section[role='status']")).toContainText("Dispatched 2 comments to Sixth reviewer again.");
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await expect(waiting(page)).toHaveAccessibleName("Queued · Waiting for agent");
    await expect(card(page, "Second point").getByRole("button", {name: "Cancel dispatch (2)", exact: true})).toBeVisible();

    // The agent claims the re-sent dispatch over the real API: the board's
    // cards read Working, the title bar's word, not Claimed.
    const claimed = await worker.claim(agentId);
    expect(claimed.ok).toBe(true);
    await expect(waiting(page)).toHaveAccessibleName("Agent working", {timeout: 20_000});
    await expect(card(page, "First point").locator("header")).toContainText("Working");
    await expect(card(page, "First point").locator("header")).not.toContainText("Claimed");

    // Claimed, the cancel asks first and says the agent may have started.
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    const confirm = page.getByRole("alertdialog", {name: "Cancel this dispatch?"});
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("The agent may have started working.");
    // Since UXR-047 the dialog's keep choice reads Keep dispatch.
    await confirm.getByRole("button", {name: "Keep dispatch", exact: true}).click();
    await expect(confirm).toBeHidden();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);

    // Traditional Chinese: the count, Working and the warning.
    const zh = await chinesePage(browser, fixture, 1600, 1000);
    const zhCard = zh.page.locator(".as-comment-card").filter({hasText: "First point"});
    await expect(zhCard.getByRole("button", {name: "取消派工（2 則）", exact: true})).toBeVisible();
    await expect(zhCard.locator("header")).toContainText("處理中");
    await expect(zhCard.locator("header")).not.toContainText("已領取");
    await expect(zh.page.locator(".as-comments__board-gate-words p")).toHaveCount(1);
    await zhCard.getByRole("button", {name: "取消派工（2 則）", exact: true}).click();
    await expect(zh.page.getByRole("alertdialog", {name: "要取消這次派工嗎？"})).toContainText("Agent 可能已開始處理");
    await zh.page.getByRole("alertdialog").getByRole("button", {name: "保留派工", exact: true}).click();
    await zh.close();

    // Confirmed, the whole claimed dispatch comes back and the cancel is announced.
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    await confirm.getByRole("button", {name: "Withdraw 2 comments", exact: true}).click();
    await expect(toast(page)).toContainText("Canceled the dispatch to Sixth reviewer: 2 comments back in Open.");
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);

    // A dispatch of one keeps the plain label.
    clock.advance(1_000);
    const first = card(page, "First point");
    await first.hover();
    await first.getByRole("button", {name: "Send to Sixth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 1, 0, 1, 0]);
    await expect(first.getByRole("button", {name: "Cancel dispatch", exact: true})).toBeVisible();
  });

  test("UXR-046-F: at 700 by 900 the outline and status fold into the board controls and the sheet starts at most 214 pixels down, and an offline queue says so in warning ink with Connect agent in the Dispatched view", async ({browser}) => {
    test.setTimeout(180_000);
    const {page} = fixture;
    await seed(fixture, "f");
    await connectAgent(fixture, "f");
    await openAnnotate(fixture, 700, 900);

    // Two small triggers in the board controls row, and no cards row below it.
    const controls = page.getByRole("group", {name: "Board view", exact: true});
    const outlineToggle = controls.locator(".as-board-outline__toggle");
    const statusTrigger = controls.locator(".as-board-status__trigger");
    await expect(outlineToggle).toBeVisible();
    // Since UXR-047 the trigger names the current section before n/N.
    await expect(outlineToggle).toHaveAccessibleName("Context 1/3 · Show all sections");
    await expect(statusTrigger).toBeVisible();
    await expect(statusTrigger).toHaveAccessibleName("All 2 · Show comment statuses");
    await expect(statusTrigger).toHaveAttribute("aria-expanded", "false");
    const frame = async () => page.evaluate(() => {
      const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
      const controlsRow = document.querySelector(".as-board__controls")?.getBoundingClientRect();
      const triggers = [...document.querySelectorAll(".as-board__controls .as-board-outline__toggle, .as-board__controls .as-board-status__trigger")].map((node) => node.getBoundingClientRect());
      if (sheet === undefined || controlsRow === undefined) throw new Error("Narrow board is incomplete");
      return {
        gap: Math.round(sheet.top - controlsRow.bottom),
        oneRow: triggers.every((box) => box.top >= controlsRow.top && box.bottom <= controlsRow.bottom),
        sideways: document.documentElement.scrollWidth > window.innerWidth,
        top: Math.round(sheet.top),
      };
    });
    const before = await frame();
    expect(before.top).toBeLessThanOrEqual(214);
    expect(before.gap).toBeGreaterThanOrEqual(24);
    expect(before.oneRow).toBe(true);
    expect(before.sideways).toBe(false);

    // The status trigger drops the same filters, each still described on focus.
    await statusTrigger.click();
    await expect(statusTrigger).toHaveAttribute("aria-expanded", "true");
    const rows = statusCard(page).locator("button");
    // Two Open comments: All and Open are the rows drawn (a status with none has no row).
    await expect(rows).toHaveCount(2);
    await expect(statusCard(page).locator('[data-status="all"]')).toBeFocused();
    await expect(statusCard(page).locator('[data-status="open"]')).toHaveAccessibleDescription(/not dispatched to an agent/u);
    expect((await frame()).top).toBe(before.top);
    expect((await frame()).sideways).toBe(false);
    await page.keyboard.press("Escape");
    await expect(statusTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(statusTrigger).toBeFocused();
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");

    // Choosing Open filters the comments drawer and the trigger names it.
    await statusTrigger.click();
    await statusCard(page).locator('[data-status="open"]').click();
    const drawer = page.locator("#review-comments-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.locator(".as-comments__filter-note")).toContainText("Showing: Open");
    await expect(statusTrigger).toHaveAccessibleName("Open 2 · Show comment statuses");
    await drawer.getByRole("button", {name: "Clear the comment filter"}).click();
    await page.locator("[data-drawer-scrim]").click({position: {x: 10, y: 400}});
    await expect(drawer).toBeHidden();

    // The outline trigger lists every section and jumps by keyboard.
    await outlineToggle.focus();
    await page.keyboard.press("Enter");
    const outline = page.getByRole("navigation", {name: "Outline", exact: true});
    await Promise.all(["Context", "Decision", "Risks"].map((name) => expect(outline.getByRole("button", {name, exact: true})).toBeInViewport()));
    expect((await frame()).top).toBe(before.top);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(outline.getByRole("button", {name: "Risks", exact: true})).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(outlineToggle).toHaveAccessibleName("Risks 3/3 · Show all sections");
    await expect(outline).toBeHidden();

    // Send both; the agent's heartbeat ages out while the dispatch holds them.
    await titlebar(page).getByRole("button", {name: "Send to Sixth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await expect(waiting(page)).toHaveAccessibleName("Queued · Waiting for agent");
    clock.advance(100_000);
    await expect(inspector(page).locator(".as-comments__agents")).toContainText("1 agent offline", {timeout: 30_000});
    await expect(waiting(page)).toHaveAccessibleName("Queued · Waiting for the agent to check its inbox");
    await expect(waiting(page)).toHaveAttribute("data-board-waiting", "offline");
    // The bar button eases its colour, so read it once it has settled.
    await expect.poll(() => waiting(page).evaluate((node) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-warn)";
      document.body.append(probe);
      const warn = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(node).color === warn;
    })).toBe(true);
    expect((await frame()).sideways).toBe(false);

    // Pressing it opens the Dispatched view, which offers Connect agent.
    await waiting(page).click();
    await expect(drawer).toBeVisible();
    await expect(statusCard(page).locator('[data-status="sent"]')).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(2);
    const connect = inspector(page).locator(".as-comments__offline-held").getByRole("link", {name: "Connect agent", exact: true});
    await expect(connect).toBeVisible();
    await expect(connect).toHaveAttribute("href", "/review/settings/mcp");
    await expect(inspector(page).locator(".as-comments__offline-held")).toContainText("No agent is connected.");

    // Traditional Chinese reads the offline queue as waiting for the
    // agent to check its inbox (UXR-053).
    const zh = await chinesePage(browser, fixture, 700, 900);
    await expect(zh.page.locator(".as-titlebar .as-comments__waiting")).toHaveAccessibleName("排隊中 · 等 Agent 收件");
    await zh.close();
  });
});
