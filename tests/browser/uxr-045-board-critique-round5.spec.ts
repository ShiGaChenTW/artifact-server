import {expect, test, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, MutableClock, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-045 browser proof (ARTSV-47): the fifth board critique. The narrow
 * status strip keeps each number with its own label; the waiting control
 * names how far the dispatch has got without a count and stays while an agent
 * is offline; a dispatched card offers Cancel send and no resolve in every
 * view; the narrow outline is a 目前章節 ▾ n/N disclosure; and the footer
 * and the status rows give their reasons in words a keyboard can reach.
 */
// Each section is long enough that jumping to the last one scrolls it to the top.
const filler = "<p>Body text for the section.</p>".repeat(40);
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2>${filler}</section><section><h2>Decision</h2>${filler}</section><section><h2>Risks</h2>${filler}</section>`;

const titlebar = (page: Page) => page.locator(".as-titlebar");
// The narrow status rows fold into a trigger since UXR-046; reading a row's
// state or count does not need the list open.
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true, includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const footerWords = (page: Page) => inspector(page).locator(".as-comments__board-gate-words");
const resolveAll = (page: Page) => inspector(page).locator(".as-comments__board-gate-row > button");
const waiting = (page: Page) => titlebar(page).locator(".as-comments__waiting");

/** Counts in All, Open, Awaiting, Dispatched, Resolved order; a status with none has no row (the status card draws only non-zero rows), so it reads 0. */
async function counts(page: Page): Promise<number[]> {
  const present = await statusCard(page).locator("button").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.getAttribute("data-status") ?? "", Number(row.querySelector(".as-board-status__count")?.textContent ?? "NaN")])));
  return ["all", "open", "awaiting", "sent", "resolved"].map((status) => present[status] ?? 0);
}

async function seed(fixture: BrowserFixture, key: string): Promise<void> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Fifth round report"), idempotencyKey: `uxr045-publish-${key}`, name: "Fifth round report",
  })).body;
  await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "First point", idempotencyKey: `uxr045-thread-first-${key}`});
  await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Second point", idempotencyKey: `uxr045-thread-second-${key}`});
}

async function connectAgent(fixture: BrowserFixture, key: string): Promise<{readonly agentId: string; readonly worker: ApiClient}> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Fifth reviewer"));
  const agent = await worker.registerAgent({agentSessionId: `fifth-session-${key}`, connectionKey: `fifth-key-${key}`, displayName: "Fifth reviewer", workingDirectory: "/critique"});
  return {agentId: agent.id, worker};
}

async function openAnnotate(fixture: BrowserFixture, width = 1600, height = 1000): Promise<void> {
  const {page} = fixture;
  await page.setViewportSize({width, height});
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await page.getByRole("button", {name: "Annotate", exact: true}).click();
}

test.describe("UXR-045 board critique, fifth round", () => {
  // The server runs on a clock the test owns, so an agent can go offline by
  // aging its heartbeat past the 90-second window while its dispatch still
  // holds the threads (an explicit disconnect releases them instead).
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

  test("UXR-045-B: the waiting control reads Queued then Agent working with no count, dispatched cards offer Cancel send and no resolve in All, and the footer and status rows say why in reachable words", async ({browser}) => {
    test.setTimeout(150_000);
    const {page} = fixture;
    await seed(fixture, "b");
    const {agentId, worker} = await connectAgent(fixture, "b");
    await openAnnotate(fixture);
    await expect(cards(page)).toHaveCount(2);

    // Every status row that is drawn carries its explanation as an accessible
    // description, so it is there on keyboard focus, not only on hover. Only the
    // statuses that hold a comment have a row: two Open, so All and Open.
    await Promise.all(["all", "open"].map(async (status) => {
      const row = statusCard(page).locator(`[data-status="${status}"]`);
      expect((await row.getAttribute("aria-describedby")) ?? "").not.toBe("");
      await expect(row).toHaveAccessibleDescription(/\w{6,}/u);
    }));

    // Send both. The waiting control names the furthest state, without a number.
    await titlebar(page).getByRole("button", {name: "Send to Fifth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    const sentRow = statusCard(page).locator('[data-status="sent"]');
    await sentRow.focus();
    await expect(sentRow).toBeFocused();
    await expect(sentRow).toHaveAccessibleDescription(/dispatched to an agent/u);
    await expect(waiting(page)).toHaveAccessibleName("Queued · Waiting for agent");
    await expect(waiting(page)).not.toHaveText(/\d/u);
    await expect(waiting(page).locator("svg")).toHaveCount(1);
    await expect(waiting(page)).toHaveAttribute("data-board-waiting", "queued");

    // Resolve all keeps its action count, and at zero the footer says why in words.
    await expect(resolveAll(page)).toHaveText("Resolve all open comments (0)");
    await expect(resolveAll(page)).toBeDisabled();
    await expect(footerWords(page)).toContainText("No open comments to resolve. Dispatched comments wait for the agent.");
    await expect(footerWords(page).getByText("No open comments to resolve. Dispatched comments wait for the agent.")).toBeVisible();
    await expect(resolveAll(page)).toHaveAccessibleDescription("No open comments to resolve. Dispatched comments wait for the agent.");
    // Since UXR-046 the footer says it once: the reason is its only sentence and its status.
    await expect(inspector(page).locator(".as-comments__board-gate").getByRole("status")).toHaveText("No open comments to resolve. Dispatched comments wait for the agent.");
    await expect(footerWords(page).locator("p")).toHaveCount(1);

    // All is chosen: dispatched cards offer Cancel send and no resolve of their own.
    await expect(statusCard(page).locator('[data-status="all"]')).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(2);
    await Promise.all((await cards(page).all()).map(async (card) => {
      await expect(card.getByRole("button", {name: "Cancel dispatch (2)", exact: true})).toBeVisible();
      await expect(card.getByRole("button", {name: "Resolve", exact: true})).toHaveCount(0);
    }));

    // The agent claims the dispatch over the real API: the control moves on.
    expect((await worker.claim(agentId)).ok).toBe(true);
    await expect(waiting(page)).toHaveAccessibleName("Agent working", {timeout: 20_000});
    await expect(waiting(page)).toHaveAttribute("data-board-waiting", "working");
    await expect(waiting(page)).not.toHaveText(/\d/u);

    // Traditional Chinese reads the working state and the footer's reason.
    const zhContext = await browser.newContext({viewport: {width: 1600, height: 1000}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(zh.locator(".as-titlebar .as-comments__waiting")).toHaveAccessibleName("Agent 處理中");
    await expect(zh.locator(".as-comments__board-gate-words")).toContainText("沒有未解決的留言，已派工的留言等 Agent 處理。");
    await expect(zh.locator(".as-comment-card").first().getByRole("button", {name: "取消派工（2 則）", exact: true})).toBeVisible();
    await zhContext.close();

    // Cancel send in All calls back the claimed dispatch, which carried both
    // threads, so both return to Open and the send position offers Send again.
    // The dispatch is claimed, so since UXR-046 the cancel asks first.
    await cards(page).filter({hasText: "First point"}).getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    // Since UXR-047 the dialog's confirm reads Withdraw 2 comments.
    await page.getByRole("alertdialog", {name: "Cancel this dispatch?"}).getByRole("button", {name: "Withdraw 2 comments", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await expect(titlebar(page).getByRole("button", {name: "Send to Fifth reviewer", exact: true})).toBeVisible();
    await expect(cards(page).filter({hasText: "First point"}).getByRole("button", {name: "Resolve", exact: true})).toBeVisible();
    await expect(resolveAll(page)).toHaveText("Resolve all open comments (2)");
    await expect(inspector(page).locator(".as-comments__board-gate-words p")).toHaveCount(1);
  });

  test("UXR-045-F: at 700 by 900 each count sits by its own label, the outline expands to every section and jumps by keyboard, and the waiting control stays when the agent goes offline", async () => {
    test.setTimeout(150_000);
    const {page} = fixture;
    await seed(fixture, "f");
    await connectAgent(fixture, "f");
    await openAnnotate(fixture, 700, 900);

    // Each number is nearer its own label than the next group's label, and
    // the last group keeps a margin inside the card.
    // Since UXR-046 the narrow status rows drop from a trigger in the board controls.
    await page.locator(".as-board-status__trigger").click();
    // Two Open comments: the card draws All and Open (statuses with none have no row).
    await expect(statusCard(page).locator("button")).toHaveCount(2);
    await expect(statusCard(page)).toBeVisible();
    const strip = await statusCard(page).evaluate((group) => {
      const rows = [...group.querySelectorAll("button")].map((row) => ({
        count: row.querySelector(".as-board-status__count")?.getBoundingClientRect(),
        label: row.querySelector(".as-board-status__label")?.getBoundingClientRect(),
        row: row.getBoundingClientRect(),
      }));
      const card = group.closest("section")?.getBoundingClientRect();
      return {
        card: card === undefined ? null : {right: card.right},
        rows: rows.map(({count, label, row}) => ({bottom: row.bottom, countLeft: count?.left ?? 0, countRight: count?.right ?? 0, labelLeft: label?.left ?? 0, labelRight: label?.right ?? 0, top: row.top})),
        sideways: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    for (const [index, row] of strip.rows.entries()) {
      const own = row.countLeft - row.labelRight;
      expect(own).toBeGreaterThanOrEqual(0);
      expect(own).toBeLessThanOrEqual(8);
      // The dropped rows stack (UXR-046), so the next label sits on its own
      // line instead of beside this number.
      const next = strip.rows[index + 1];
      if (next !== undefined) expect(next.top).toBeGreaterThanOrEqual(row.bottom - 1);
    }
    const last = strip.rows.at(-1);
    expect(strip.card).not.toBeNull();
    expect((strip.card?.right ?? 0) - (last?.countRight ?? 0)).toBeGreaterThanOrEqual(6);
    expect(strip.sideways).toBe(false);
    await page.keyboard.press("Escape");
    await expect(page.locator(".as-board-status__trigger")).toHaveAttribute("aria-expanded", "false");

    // The outline is a disclosure: its one row is the current section, then ▾ 1/3.
    const outline = page.getByRole("navigation", {name: "Outline", exact: true});
    const toggle = page.locator(".as-board-outline__toggle");
    await expect(toggle).toBeVisible();
    // Since UXR-047 the toggle names the current section before n/N and ends
    // in the board controls' chevron icon instead of a ▾ character.
    await expect(toggle).toHaveAccessibleName("Context 1/3 · Show all sections");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveText(/Context\s*1\/3/u);
    await expect(toggle.locator("svg.as-board__chevron")).toHaveCount(1);
    const frame = async () => page.evaluate(() => {
      const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
      const cardsRow = document.querySelector(".as-board-cards")?.getBoundingClientRect();
      if (sheet === undefined || cardsRow === undefined) throw new Error("Narrow board is incomplete");
      return {gap: Math.round(sheet.top - cardsRow.bottom), sideways: document.documentElement.scrollWidth > window.innerWidth, top: Math.round(sheet.top)};
    });
    const before = await frame();
    expect(before.top).toBeLessThanOrEqual(274);
    expect(before.gap).toBeGreaterThanOrEqual(24);

    // Expanded by keyboard, it lists every section over the sheet, which does not move.
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await Promise.all(["Context", "Decision", "Risks"].map((name) => expect(outline.getByRole("button", {name, exact: true})).toBeInViewport()));
    await expect(outline.getByRole("button", {name: "Context", exact: true})).toBeFocused();
    expect((await frame()).top).toBe(before.top);

    // Escape closes it and returns focus to the toggle.
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    // Open again, Tab to Risks and jump there with Enter.
    await page.keyboard.press("Enter");
    await expect(outline.getByRole("button", {name: "Context", exact: true})).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(outline.getByRole("button", {name: "Risks", exact: true})).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    // Closed, the narrow list is hidden (UXR-046); its entries keep their state.
    await expect(page.getByRole("navigation", {name: "Outline", exact: true, includeHidden: true}).getByRole("button", {name: "Risks", exact: true, includeHidden: true})).toHaveAttribute("aria-current", "location");
    await expect(toggle).toHaveAccessibleName("Risks 3/3 · Show all sections");
    expect((await frame()).sideways).toBe(false);

    // Send both, then the agent goes offline (its heartbeat ages out): the
    // waiting control stays and its description says the comments wait in
    // the agent's inbox (UXR-053).
    await titlebar(page).getByRole("button", {name: "Send to Fifth reviewer", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await expect(waiting(page)).toHaveAccessibleName("Queued · Waiting for agent");
    clock.advance(100_000);
    await expect(inspector(page).locator(".as-comments__agents")).toContainText("1 agent offline", {timeout: 30_000});
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await expect(waiting(page)).toBeVisible();
    // Since UXR-046 the offline queue names itself.
    await expect(waiting(page)).toHaveAccessibleName("Queued · Waiting for the agent to check its inbox");
    await expect(waiting(page)).toHaveAttribute("title", /No agent is connected/u);
    await expect(waiting(page)).toHaveAccessibleDescription(/wait in its inbox until the agent checks in/u);
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toHaveCount(0);

    // Pressing it still opens the comments drawer on Dispatched, where the
    // held cards keep Cancel send and offer no resolve.
    await waiting(page).click();
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await expect(statusCard(page).locator('[data-status="sent"]')).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(2);
    await expect(cards(page).first().getByRole("button", {name: "Cancel dispatch (2)", exact: true})).toBeVisible();
    await expect(cards(page).first().getByRole("button", {name: "Resolve", exact: true})).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  });
});
