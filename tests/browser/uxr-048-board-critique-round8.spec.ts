import path from "node:path";

import {expect, test, type Browser, type Locator, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, MutableClock, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, openDrawer, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-048 browser proof (ARTSV-52): the eighth board critique. The send
 * notice's Undo reads each dispatch first and asks with the card's dialog
 * once the agent has claimed it; the notice sits on the comments rail's
 * bottom edge at its width, closes by button or Escape, and merges a second
 * cancel instead of dropping the first; a claimed-then-offline single
 * dispatch is canceled from the offline line only; the Working chip is the
 * neutral fill with a rule-step hairline and says Offline when its agent is;
 * the board marks the current place one way, in Ocean; a pointer cancel puts
 * focus on the list and a keyboard cancel keeps it on the card; and the
 * footer, the width menu and the words hold. Everything runs against the
 * real dispatch API, no mocks.
 */
const filler = "<p>Body text for the section.</p>".repeat(20);
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2>${filler}</section><section><h2>Decision</h2>${filler}</section><section><h2>Risks</h2>${filler}</section>`;
const agentName = "審閱 Agent";

const titlebar = (page: Page) => page.locator(".as-titlebar");
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true, includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const card = (page: Page, body: string) => cards(page).filter({hasText: body});
const waiting = (page: Page) => titlebar(page).locator(".as-comments__waiting");
const notice = (page: Page) => page.locator("section[role='status'][data-dispatch-notice]");

// Screenshots for the pull request, written only when a directory is named.
const shotDirectory = process.env["UXR048_SHOT_DIR"];
async function shot(page: Page, name: string): Promise<void> {
  if (shotDirectory === undefined || shotDirectory === "") return;
  await page.screenshot({path: path.join(shotDirectory, `after-${name}.png`)});
}

/** Counts in All, Open, Awaiting, Dispatched, Resolved order; a status with none has no row (the status card draws only non-zero rows), so it reads 0. */
async function counts(page: Page): Promise<number[]> {
  const present = await statusCard(page).locator("button").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.getAttribute("data-status") ?? "", Number(row.querySelector(".as-board-status__count")?.textContent ?? "NaN")])));
  return ["all", "open", "awaiting", "sent", "resolved"].map((status) => present[status] ?? 0);
}

async function seed(fixture: BrowserFixture, key: string): Promise<void> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Eighth round report"), idempotencyKey: `uxr048-publish-${key}`, name: "Eighth round report",
  })).body;
  await Promise.all(["First point", "Second point"].map((body) =>
    createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr048-thread-${body}-${key}`})));
}

async function connectAgent(fixture: BrowserFixture, key: string): Promise<{readonly agentId: string; readonly worker: ApiClient}> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Eighth reviewer"));
  const agent = await worker.registerAgent({agentSessionId: `eighth-session-${key}`, connectionKey: `eighth-key-${key}`, displayName: agentName, workingDirectory: "/critique"});
  return {agentId: agent.id, worker};
}

async function openAnnotate(fixture: BrowserFixture, width: number, height: number): Promise<void> {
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

/** A colour expression resolved through a probe, so it compares with computed styles. */
async function resolvedColor(page: Page, expression: string): Promise<string> {
  return page.evaluate((value) => {
    const probe = document.createElement("span");
    probe.style.color = value;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, expression);
}

/** The current-place mark of a row: its fill, weight, and the underline under its words. */
async function placeMark(row: Locator, words: Locator): Promise<{readonly background: string; readonly decoration: string; readonly line: string; readonly weight: number}> {
  const background = await row.evaluate((node) => getComputedStyle(node).backgroundColor);
  const [decoration, line, weight] = await words.evaluate((node) => [getComputedStyle(node).textDecorationColor, getComputedStyle(node).textDecorationLine, Number(getComputedStyle(node).fontWeight)] as const);
  return {background, decoration, line, weight};
}

interface Box {readonly bottom: number; readonly left: number; readonly right: number; readonly top: number; readonly width: number}

/** The notice's box against the comments rail's, its footer's and the board's. */
async function noticePlace(page: Page): Promise<{readonly board: Box; readonly gate: Box; readonly notice: Box; readonly rail: Box}> {
  const box = async (selector: string): Promise<Box> => page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {bottom: rect.bottom, left: rect.left, right: rect.right, top: rect.top, width: rect.width};
  });
  const [board, gate, noticeBox, rail] = await Promise.all([
    box(".as-board__viewport"),
    box('.as-comments[data-board-mode="true"] > .as-comments__board-gate'),
    box("section[data-dispatch-notice]"),
    box('.as-comments[data-board-mode="true"]'),
  ]);
  return {board, gate, notice: noticeBox, rail};
}

/** Waits until two reads of the notice's place agree, then returns it. */
async function settledNoticePlace(page: Page) {
  let previous = JSON.stringify(await noticePlace(page));
  await expect.poll(async () => {
    const next = JSON.stringify(await noticePlace(page));
    const same = next === previous;
    previous = next;
    return same;
  }).toBe(true);
  return noticePlace(page);
}

const activeCancelThread = (page: Page) => page.evaluate(() => document.activeElement instanceof HTMLElement ? document.activeElement.dataset["cancelThread"] ?? null : null);

/** True when every line box of the element's text shares one top. */
const oneLine = (locator: Locator) => locator.evaluate((node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size === 1;
});

/** Sends one card on its own, from its hover-revealed send. */
async function sendCard(page: Page, body: string): Promise<void> {
  await card(page, body).hover();
  await card(page, body).getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
  await expect(card(page, body).locator(".as-board-dispatch-chip")).toHaveAttribute("data-dispatch-state", "queued");
}
const activeIsList = (page: Page) => page.evaluate(() => document.activeElement?.classList.contains("as-comment-list") === true);
const focusOnBody = (page: Page) => page.evaluate(() => document.activeElement === null || document.activeElement === document.body);

test.describe("UXR-048 board critique, eighth round", () => {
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

  test("UXR-048-B: the send notice's Undo asks once the agent has claimed and offers Send again, sits on the rail's bottom at its width, closes by button and Escape, merges consecutive sends and cancels, the Working chip is a quiet hairline, the current place is one Ocean mark, focus follows the input, and the footer prints no second line", async ({browser}) => {
    test.setTimeout(300_000);
    const {page} = fixture;
    await seed(fixture, "b");
    const {agentId, worker} = await connectAgent(fixture, "b");
    await openAnnotate(fixture, 1600, 1000);
    await expect(cards(page)).toHaveCount(2);
    await expect(titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true})).toBeVisible();
    await shot(page, "agent-wide");

    // The current place is one mark: the outline's current section and the
    // width menu's current choice are a filled 600 row with an Ocean
    // underline, never Baltic.
    const ocean = await resolvedColor(page, "var(--color-rail, var(--color-focus))");
    const baltic = await resolvedColor(page, "var(--color-accent)");
    expect(ocean).not.toBe(baltic);
    const outline = page.getByRole("navigation", {name: "Outline", exact: true});
    const currentSection = outline.locator('[aria-current="location"]').first();
    const sectionMark = await placeMark(currentSection, currentSection.locator("span"));
    expect(sectionMark.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(sectionMark.weight).toBeGreaterThanOrEqual(600);
    expect(sectionMark.line).toContain("underline");
    expect(sectionMark.decoration).toBe(ocean);
    const otherSection = outline.getByRole("button", {name: "Risks", exact: true});
    expect(await otherSection.evaluate((node) => getComputedStyle(node).backgroundColor)).not.toBe(sectionMark.background);
    await page.getByRole("button", {name: "Document width", exact: true}).click();
    const widthMenu = page.getByRole("dialog", {name: "Document width", exact: true});
    const chosenWidth = widthMenu.locator('[aria-pressed="true"]');
    await expect(chosenWidth).toHaveText("Original 780px");
    const widthMark = await placeMark(chosenWidth, chosenWidth.locator(".as-board-menu__label"));
    expect(widthMark).toEqual({...sectionMark, background: widthMark.background});
    expect(widthMark.background).not.toBe("rgba(0, 0, 0, 0)");
    await shot(page, "current-wide");
    await page.keyboard.press("Escape");
    await expect(widthMenu).toBeHidden();

    // A send's notice sits at the comments rail's foot at its width, on the
    // footer, never over the document.
    await titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName}.`);
    await expect(notice(page)).toHaveAttribute("data-anchored", "true");
    const place = await settledNoticePlace(page);
    expect(Math.abs(place.notice.left - place.rail.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(place.notice.width - place.rail.width)).toBeLessThanOrEqual(1);
    // It sits on the footer's top edge, so Resolve all stays in reach.
    expect(Math.abs(place.notice.bottom - place.gate.top)).toBeLessThanOrEqual(1);
    expect(place.gate.bottom).toBeLessThanOrEqual(place.rail.bottom + 1);
    expect(place.notice.left).toBeGreaterThanOrEqual(place.board.right - 1);
    await shot(page, "notice-wide");

    // The Working chip is the neutral fill with a rule-step hairline, its
    // words in full ink, and reads apart from Queued's dashed muted chip.
    const queuedChip = card(page, "First point").locator(".as-board-dispatch-chip");
    await expect(queuedChip).toHaveAttribute("data-dispatch-state", "queued");
    expect(await queuedChip.evaluate((node) => getComputedStyle(node).borderTopStyle)).toBe("dashed");
    await shot(page, "queued-chips");

    // The agent claims; the notice's Undo now reads that and asks with the
    // card's own dialog; Keep dispatch keeps it.
    expect((await worker.claim(agentId)).ok).toBe(true);
    const workingChip = card(page, "First point").locator(".as-board-dispatch-chip");
    await expect(workingChip).toHaveAttribute("data-dispatch-state", "working", {timeout: 20_000});
    const working = await workingChip.evaluate((node) => {
      const style = getComputedStyle(node);
      return {background: style.backgroundColor, border: style.borderTopColor, borderStyle: style.borderTopStyle, color: style.color};
    });
    expect(working.border).toBe(await resolvedColor(page, "var(--color-rule-2)"));
    expect(working.border).not.toBe(await resolvedColor(page, "var(--color-ink-2)"));
    expect(working.borderStyle).toBe("solid");
    expect(working.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(working.color).toBe(await resolvedColor(page, "var(--color-ink)"));
    await shot(page, "working-chips");

    await notice(page).getByRole("button", {name: "Undo", exact: true}).click();
    const confirm = page.getByRole("alertdialog", {name: "Cancel this dispatch?"});
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(`The agent may have started working. ${agentName} has claimed it`);
    await expect(confirm.getByRole("button")).toHaveText(["Keep dispatch", "Withdraw 2 comments"]);
    await shot(page, "undo-claimed-confirm");
    await confirm.getByRole("button", {name: "Keep dispatch", exact: true}).click();
    await expect(confirm).toBeHidden();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await expect(workingChip).toHaveAttribute("data-dispatch-state", "working");

    // Withdrawn, the notice says so and offers Send again, which queues anew.
    await notice(page).getByRole("button", {name: "Undo", exact: true}).click();
    await confirm.getByRole("button", {name: "Withdraw 2 comments", exact: true}).click();
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 2 comments back in Open. Dispatch again queues them for the agent anew.`);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    expect(await focusOnBody(page)).toBe(false);
    clock.advance(1_000);
    await notice(page).getByRole("button", {name: "Dispatch again", exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName} again.`);
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);

    // Escape closes the notice from inside it, and focus goes back where it
    // came from, never to the body.
    await notice(page).focus();
    await page.keyboard.press("Escape");
    await expect(notice(page)).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
    expect(await focusOnBody(page)).toBe(false);
    expect(await activeIsList(page)).toBe(true);

    // A keyboard cancel keeps focus on its card.
    const firstCancel = card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true});
    await firstCancel.focus();
    await page.keyboard.press("Enter");
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 2 comments back in Open.`);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    const firstId = await card(page, "First point").getAttribute("data-cancel-thread");
    await expect.poll(() => activeCancelThread(page)).toBe(firstId);
    // The close button closes it too.
    await notice(page).getByRole("button", {name: "Close notice", exact: true}).click();
    await expect(notice(page)).toHaveCount(0);
    expect(await focusOnBody(page)).toBe(false);

    // Two sends in a row to one agent merge into one notice whose Undo
    // (both still queued) calls both back at once.
    clock.advance(1_000);
    await sendCard(page, "First point");
    await sendCard(page, "Second point");
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName}.`);
    await expect(notice(page)).toHaveCount(1);
    await notice(page).getByRole("button", {name: "Undo", exact: true}).click();
    await expect(page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 2 comments back in Open.`);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);

    // Two cancels in a row do not drop the first notice's Undo: the second
    // merges into it, and one Undo sends both again. A pointer cancel puts
    // focus on the list, not the card.
    clock.advance(1_000);
    await sendCard(page, "First point");
    await sendCard(page, "Second point");
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch", exact: true}).click();
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 1 comment back in Open.`);
    await expect.poll(() => activeIsList(page)).toBe(true);
    await card(page, "Second point").getByRole("button", {name: "Cancel dispatch", exact: true}).click();
    await expect(notice(page)).toContainText(`Canceled 2 dispatches to ${agentName}: 2 comments back in Open.`);
    await expect(notice(page)).toHaveCount(1);
    await expect(notice(page).getByRole("button", {name: "Undo", exact: true})).toHaveCount(1);
    await expect.poll(() => activeIsList(page)).toBe(true);
    expect(await focusOnBody(page)).toBe(false);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await shot(page, "consecutive-cancel");
    clock.advance(1_000);
    await notice(page).getByRole("button", {name: "Undo", exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName} again.`);
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);

    // Traditional Chinese: the send notice's Undo asks with the same dialog
    // once claimed, and a queued Undo uses the dispatch words. The agent
    // claims one of the two dispatches (both were sent again in the same
    // test-clock instant); canceling it asks, canceling the queued one does
    // not, and the notice merges both.
    expect((await worker.claim(agentId)).ok).toBe(true);
    const zh = await chinesePage(browser, fixture, 1600, 1000);
    const zhCards = zh.page.locator(".as-comment-card");
    const zhWorking = zhCards.filter({has: zh.page.locator('.as-board-dispatch-chip[data-dispatch-state="working"]')});
    const zhQueued = zhCards.filter({has: zh.page.locator('.as-board-dispatch-chip[data-dispatch-state="queued"]')});
    await expect(zhWorking).toHaveCount(1, {timeout: 20_000});
    await expect(zhWorking.locator(".as-board-dispatch-chip")).toHaveText("處理中");
    await expect(zhQueued).toHaveCount(1);
    await zhWorking.getByRole("button", {name: "取消派工", exact: true}).click();
    await zh.page.getByRole("alertdialog", {name: "要取消這次派工嗎？"}).getByRole("button", {name: "撤回留言", exact: true}).click();
    await expect(zh.page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect(zhWorking).toHaveCount(0);
    await zhQueued.getByRole("button", {name: "取消派工", exact: true}).click();
    await expect(zh.page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    const zhCard = zhCards.filter({hasText: "First point"});
    const zhNotice = zh.page.locator("section[role='status'][data-dispatch-notice]");
    await expect(zhNotice).toContainText(`已取消交給${agentName} 的 2 次派工，2 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。`);
    await zhNotice.getByRole("button", {name: "關閉通知", exact: true}).click();
    clock.advance(1_000);
    await zh.page.locator(".as-titlebar").getByRole("button", {name: `交給${agentName}`, exact: true}).click();
    await expect(zhNotice).toContainText(`已把 2 則留言交給${agentName}。`);
    expect((await worker.claim(agentId)).ok).toBe(true);
    await expect(zhCard.locator(".as-board-dispatch-chip")).toHaveText("處理中", {timeout: 20_000});
    await zhNotice.getByRole("button", {name: "復原", exact: true}).click();
    const zhConfirm = zh.page.getByRole("alertdialog", {name: "要取消這次派工嗎？"});
    await expect(zhConfirm.getByRole("button")).toHaveText(["保留派工", "撤回 2 則留言"]);
    await zhConfirm.getByRole("button", {name: "撤回 2 則留言", exact: true}).click();
    await expect(zhNotice).toContainText(`已取消交給${agentName} 的派工，2 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。`);
    await expect(zhNotice.getByRole("button", {name: "重新派工", exact: true})).toBeVisible();
    await zhNotice.getByRole("button", {name: "關閉通知", exact: true}).click();
    clock.advance(1_000);
    await zh.page.locator(".as-titlebar").getByRole("button", {name: `交給${agentName}`, exact: true}).click();
    await expect(zhNotice).toContainText(`已把 2 則留言交給${agentName}。`);
    await zhNotice.getByRole("button", {name: "復原", exact: true}).click();
    await expect(zhNotice).toContainText(`已取消交給${agentName} 的派工，2 則留言回到未解決。`);
    await expect(zh.page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await zh.close();

    // With nothing open to resolve, the footer prints no second line; the
    // reason stays the disabled button's title and description.
    await page.reload();
    await expect(cards(page)).toHaveCount(2);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await inspector(page).getByRole("button", {name: "Resolve all open comments (2)", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 0, 2]);
    const gateWords = inspector(page).locator(".as-comments__board-gate-words");
    await expect(gateWords.locator("p")).toHaveCount(1);
    await expect(gateWords.locator("p")).toHaveText("No comments to dispatch to an agent");
    const resolveAll = inspector(page).getByRole("button", {name: "Resolve all open comments (0)", exact: true});
    await expect(resolveAll).toBeDisabled();
    await expect(resolveAll).toHaveAccessibleDescription("No open comments to resolve.");
    await expect(resolveAll).toHaveAttribute("title", "No open comments to resolve.");
  });

  test("UXR-048-F: at 700 by 900 the width menu says Original is wider than the window, the narrow current section is the same Ocean mark, the notice falls to the window bottom while the rail is closed and sits on it while open, a claimed-then-offline dispatch is canceled once from the offline line with Connect agent first while cards of two dispatches keep their own, the chip reads Working · Offline, focus lands on the list, and the no-agent footer fits one line", async ({browser}) => {
    test.setTimeout(300_000);
    const {page} = fixture;
    await seed(fixture, "f");

    // Wide, with no agent: the footer's sentence fits the 360px rail on one line.
    await openAnnotate(fixture, 1600, 1000);
    await expect(cards(page)).toHaveCount(2);
    const status = inspector(page).locator(".as-comments__board-gate-words p[role='status']");
    await expect(status).toHaveText("No agent connected");
    expect(await oneLine(status)).toBe(true);
    await shot(page, "no-agent-wide");
    const zhWide = await chinesePage(browser, fixture, 1600, 1000);
    const zhStatus = zhWide.page.locator(".as-comments__board-gate-words p[role='status']");
    await expect(zhStatus).toHaveText("未解決的留言等 Agent 連線");
    expect(await oneLine(zhStatus)).toBe(true);
    await zhWide.close();

    // Narrow: the width menu says Original is wider than the window and
    // what it is shown at; the chosen width carries the Ocean mark.
    await openAnnotate(fixture, 700, 900);
    await shot(page, "no-agent-narrow");
    const ocean = await resolvedColor(page, "var(--color-rail, var(--color-focus))");
    const widthTrigger = page.getByRole("button", {name: "Document width", exact: true});
    await expect(widthTrigger).toHaveAttribute("title", /^Wider than the window: shown at \d+px$/u);
    await expect(widthTrigger).toHaveAccessibleDescription(/^Original 780px Wider than the window: shown at \d+px$/u);
    await widthTrigger.click();
    const original = page.locator('[data-board-width="780"]');
    await expect(original).toHaveAttribute("data-board-width-wider", "true");
    await expect(original.locator(".as-board-menu__note")).toHaveText(/^Wider than the window: shown at \d+px$/u);
    expect(await original.locator(".as-board-menu__label").evaluate((node) => getComputedStyle(node).textDecorationColor)).toBe(ocean);
    await page.keyboard.press("Escape");

    // The narrow dropped outline marks the current section as the wide one does.
    const controls = page.getByRole("group", {name: "Board view", exact: true});
    await controls.locator(".as-board-outline__toggle").click();
    const outline = page.getByRole("navigation", {name: "Outline", exact: true});
    const current = outline.locator('[aria-current="location"]:not([data-title-entry="true"])');
    await expect(current).toHaveText("Context");
    const mark = await placeMark(current, current.locator("span"));
    expect(mark.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(mark.weight).toBeGreaterThanOrEqual(600);
    expect(mark.line).toContain("underline");
    expect(mark.decoration).toBe(ocean);
    await shot(page, "current-narrow");
    await page.keyboard.press("Escape");

    // Two dispatches, each one comment. Opened, the rail carries the
    // notice on its bottom edge at its width; closed, the notice falls back
    // to the window's bottom.
    const {agentId, worker} = await connectAgent(fixture, "f");
    await expect(titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true})).toBeVisible({timeout: 20_000});
    await shot(page, "agent-narrow");
    await openDrawer(page, "comments");
    const first = card(page, "First point");
    await first.hover();
    await first.getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 1 comment to ${agentName}.`);
    await expect(notice(page)).toHaveAttribute("data-anchored", "true");
    const place = await settledNoticePlace(page);
    expect(Math.abs(place.notice.left - place.rail.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(place.notice.width - place.rail.width)).toBeLessThanOrEqual(1);
    // It sits on the footer's top edge, so Resolve all stays in reach.
    expect(Math.abs(place.notice.bottom - place.gate.top)).toBeLessThanOrEqual(1);
    expect(place.gate.bottom).toBeLessThanOrEqual(place.rail.bottom + 1);
    await shot(page, "notice-narrow");
    await page.getByRole("button", {name: /^Comments(?: \d+)?$/u}).click();
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    await expect(notice(page)).toHaveAttribute("data-anchored", "false");
    const fallback = await notice(page).boundingBox();
    const fallbackBottom = Math.round((fallback?.y ?? 0) + (fallback?.height ?? 0));
    expect(fallbackBottom).toBeLessThanOrEqual(900);
    expect(fallbackBottom).toBeGreaterThanOrEqual(900 - 24);
    await notice(page).getByRole("button", {name: "Close notice", exact: true}).click();
    await expect(notice(page)).toHaveCount(0);

    await openDrawer(page, "comments");
    clock.advance(1_000);
    const second = card(page, "Second point");
    await second.hover();
    await second.getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 1 comment to ${agentName}.`);
    await notice(page).getByRole("button", {name: "Close notice", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);

    // The agent claims the older dispatch (First point), then its heartbeat
    // ages out: that card reads Working · Offline in the warning ink, as the
    // title bar does.
    expect((await worker.claim(agentId)).ok).toBe(true);
    await expect(waiting(page)).toHaveAccessibleName("Agent working", {timeout: 20_000});
    clock.advance(100_000);
    await expect(waiting(page)).toHaveAccessibleName("Working · Agent offline", {timeout: 30_000});
    const chip = card(page, "First point").locator(".as-board-dispatch-chip");
    await expect(chip).toHaveText("Working · Offline");
    await expect(chip).toHaveAttribute("data-dispatch-state", "working-offline");
    expect(await chip.evaluate((node) => getComputedStyle(node).color)).toBe(await resolvedColor(page, "var(--color-warn)"));

    // Two dispatches: the offline line offers Connect agent only, and each
    // card keeps its own Cancel send.
    await waiting(page).click();
    const offline = inspector(page).locator(".as-comments__offline-held");
    await expect(offline).toHaveAttribute("data-offline-claimed", "true");
    const connect = offline.getByRole("link", {name: "Connect agent", exact: true});
    await expect(connect).toHaveAttribute("href", "/review/settings/mcp");
    await expect(offline.getByRole("button")).toHaveCount(0);
    await expect(cards(page).getByRole("button", {name: "Cancel dispatch", exact: true})).toHaveCount(2);

    // Canceling the queued one (at once) leaves the one claimed dispatch:
    // Cancel send moves to the offline line, once, after Connect agent, and
    // the cards lose theirs.
    await card(page, "Second point").getByRole("button", {name: "Cancel dispatch", exact: true}).click();
    await expect(page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect.poll(() => counts(page)).toEqual([2, 1, 0, 1, 0]);
    await expect.poll(() => activeIsList(page)).toBe(true);
    await notice(page).getByRole("button", {name: "Close notice", exact: true}).click();
    await expect(offline.getByRole("button", {name: "Cancel dispatch", exact: true})).toBeVisible();
    await expect(inspector(page).getByRole("button", {name: "Cancel dispatch", exact: true})).toHaveCount(1);
    await expect(cards(page).getByRole("button", {name: /Cancel dispatch/u})).toHaveCount(0);
    const order = await offline.locator(".as-comments__offline-actions > *").evaluateAll((nodes) => nodes.map((node) => node.textContent));
    expect(order).toEqual(["Connect agent", "Cancel dispatch"]);
    await expect(offline.locator("p")).not.toContainText("Connect agent");
    await shot(page, "offline-one-cancel");

    // In Traditional Chinese the chip and the offline line read the same way.
    const zh = await chinesePage(browser, fixture, 700, 900);
    await zh.page.locator(".as-board__controls .as-board-status__trigger").click();
    await zh.page.locator('.as-board-status [data-status="sent"]').click();
    await openDrawer(zh.page, "comments");
    await expect(zh.page.locator(".as-board-dispatch-chip")).toHaveText("處理中 · 離線");
    await expect(zh.page.locator(".as-comments__offline-actions > *")).toHaveText(["連接 Agent", "取消派工"]);
    await zh.close();

    // The offline line's Cancel send asks first, and a pointer cancel puts
    // focus on the comment list, never the body.
    await offline.getByRole("button", {name: "Cancel dispatch", exact: true}).click();
    await page.getByRole("alertdialog", {name: "Cancel this dispatch?"}).getByRole("button", {name: "Withdraw comment", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await expect.poll(() => activeIsList(page)).toBe(true);
    expect(await focusOnBody(page)).toBe(false);
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 1 comment back in Open. Dispatch again queues them for the agent anew.`);
  });
});
