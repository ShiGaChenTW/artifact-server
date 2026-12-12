import path from "node:path";

import {expect, test, type Browser, type Locator, type Page} from "@playwright/test";
import {z} from "zod";

import {ApiClient, issueApiKey, MutableClock, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, openDrawer, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-049 browser proof (ARTSV-53): the ninth board critique. The dispatch
 * notice is a row of the comments rail, right after the comment list in the
 * DOM and in Tab order, and floats at the window's bottom only while the
 * rail is closed; N goes to it and Escape in the rail closes it; a send's
 * Undo that calls back only part of it says how much of each and offers to
 * dispatch again what came back; notices waiting their turn read +N and are
 * never held back for ever by the pointer; the footer's sentence takes the
 * whole line when Resolve all has nothing to take; the English says
 * dispatch and comment; and a pointer cancel leaves no hover-only send under
 * the pointer. Everything runs against the real dispatch API, no mocks.
 */
const filler = "<p>Body text for the section.</p>".repeat(20);
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2>${filler}</section><section><h2>Decision</h2>${filler}</section><section><h2>Risks</h2>${filler}</section>`;
const agentName = "審閱 Agent";

const titlebar = (page: Page) => page.locator(".as-titlebar");
const statusCard = (page: Page) => page.getByRole("group", {name: /^(?:Comment status|留言狀態)$/u, includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const card = (page: Page, body: string) => cards(page).filter({hasText: body});
const notice = (page: Page) => page.locator("section[role='status'][data-dispatch-notice]");

const dispatchEnvelope = z.object({dispatch: z.object({id: z.string()})});

// Screenshots for the pull request, written only when a directory is named.
const shotDirectory = process.env["UXR049_SHOT_DIR"];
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
    accessSetting: "account_required", content: content("Ninth round report"), idempotencyKey: `uxr049-publish-${key}`, name: "Ninth round report",
  })).body;
  await Promise.all(["First point", "Second point"].map((body) =>
    createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr049-thread-${body}-${key}`})));
}

async function connectAgent(fixture: BrowserFixture, key: string): Promise<{readonly agentId: string; readonly worker: ApiClient}> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Ninth reviewer"));
  const agent = await worker.registerAgent({agentSessionId: `ninth-session-${key}`, connectionKey: `ninth-key-${key}`, displayName: agentName, workingDirectory: "/critique"});
  return {agentId: agent.id, worker};
}

/** The agent claims its oldest queued dispatch and reports it delivered, so it can no longer be canceled. */
async function claimAndDeliver(worker: ApiClient, agentId: string): Promise<void> {
  const claimed = await worker.claim(agentId);
  expect(claimed.status).toBe(200);
  const {dispatch} = dispatchEnvelope.parse(await claimed.json());
  expect((await worker.reportDelivered(dispatch.id, agentId)).status).toBe(200);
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
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  return {close: () => context.close(), page};
}

/** Sends one card on its own, from its hover-revealed send. */
async function sendCard(page: Page, body: string, label: string): Promise<void> {
  await card(page, body).hover();
  await card(page, body).getByRole("button", {name: label, exact: true}).click();
  await expect(card(page, body).locator(".as-board-dispatch-chip")).toHaveAttribute("data-dispatch-state", "queued");
}

/**
 * Where the notice sits in the rail: its neighbours in the DOM, whether it
 * carries a measured position, and its box against the list's and footer's.
 */
async function noticeInRail(page: Page) {
  return page.locator("section[data-dispatch-notice]").evaluate((section) => {
    const list = section.parentElement?.querySelector(":scope > .as-comment-list");
    const gate = section.parentElement?.querySelector(":scope > .as-comments__board-gate");
    const box = section.getBoundingClientRect();
    const listBox = list?.getBoundingClientRect();
    const gateBox = gate?.getBoundingClientRect();
    const rail = section.parentElement?.getBoundingClientRect();
    return {
      afterList: section.previousElementSibling === list,
      beforeGate: gate === null || gate === undefined ? null : section.nextElementSibling === gate,
      inRail: section.parentElement?.classList.contains("as-comments") === true,
      clearOfList: listBox === undefined ? false : box.top >= listBox.bottom - 1,
      onGate: gateBox === undefined ? null : Math.abs(box.bottom - gateBox.top) <= 1,
      railLeft: Math.abs((rail?.left ?? -1) - box.left) <= 1,
      railWidth: Math.abs((rail?.width ?? -1) - box.width) <= 1,
      measured: section.getAttribute("style"),
    };
  });
}

/** How many line boxes the element's text takes. */
const lineCount = (locator: Locator) => locator.evaluate((node) => {
  const range = document.createRange();
  range.selectNodeContents(node);
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
});

/** The footer row with nothing to resolve: its sentence's lines and whether the button sits under it. */
async function heldFooter(page: Page) {
  const row = inspector(page).locator(".as-comments__board-gate-row");
  await expect(row).toHaveAttribute("data-resolve-none", "true");
  const words = row.locator(".as-comments__board-gate-words p").first();
  const lines = await lineCount(words);
  const [wordsBox, buttonBox, railBox] = await Promise.all([words.boundingBox(), row.locator("button").boundingBox(), inspector(page).boundingBox()]);
  return {
    buttonBelow: wordsBox !== null && buttonBox !== null && buttonBox.y >= wordsBox.y + wordsBox.height - 1,
    lines,
    railWidth: Math.round(railBox?.width ?? 0),
  };
}

test.describe("UXR-049 board critique, ninth round", () => {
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

  test("UXR-049-B: the notice is a rail row right after the list in DOM and Tab order, N reaches it and Escape in the rail closes it, a partial Undo says how much of each and dispatches the rest again, a pointer cancel leaves no hover send, the footer's sentence takes the whole line, and the English says dispatch and comment", async () => {
    test.setTimeout(300_000);
    const {page} = fixture;
    await seed(fixture, "b");
    const {agentId, worker} = await connectAgent(fixture, "b");
    await openAnnotate(fixture, 1600, 1000);
    await expect(cards(page)).toHaveCount(2);
    // Status names start with a capital letter.
    await expect(card(page, "First point").locator('header span[data-state="open"]')).toHaveText("Open");
    await shot(page, "en-agent-wide");

    // A send's notice is a row of the rail, after the list and before the
    // footer, carries no measured position and covers no card.
    await titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName}.`);
    await expect(notice(page)).toHaveAttribute("data-anchored", "true");
    expect(await noticeInRail(page)).toEqual({
      afterList: true, beforeGate: true, inRail: true, clearOfList: true, onGate: true, railLeft: true, railWidth: true, measured: null,
    });
    await expect(card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true})).toBeVisible();

    // Tab from the last control in the list goes straight to the notice.
    const lastReply = cards(page).last().getByRole("button", {name: "Reply", exact: true});
    await lastReply.focus();
    await page.keyboard.press("Tab");
    await expect(notice(page).getByRole("button", {name: "Undo", exact: true})).toBeFocused();

    // N goes to the notice's action from anywhere outside a field.
    await lastReply.focus();
    await page.keyboard.press("n");
    await expect(notice(page).getByRole("button", {name: "Undo", exact: true})).toBeFocused();

    // Escape with focus in the rail closes the notice and leaves focus where
    // it was; Annotate stays.
    await lastReply.focus();
    await page.keyboard.press("Escape");
    await expect(notice(page)).toHaveCount(0);
    await expect(lastReply).toBeFocused();
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
    // With no notice, N does nothing.
    await page.keyboard.press("n");
    await expect(lastReply).toBeFocused();

    // The shortcut is listed.
    await page.keyboard.press("?");
    const shortcuts = page.getByRole("dialog", {name: "Keyboard shortcuts"});
    await expect(shortcuts).toBeVisible();
    const row = shortcuts.locator("div").filter({has: page.locator("dt", {hasText: "Go to the dispatch notice"})}).last();
    await expect(row.locator("kbd")).toHaveText("N");
    await page.keyboard.press("Escape");
    await expect(shortcuts).toBeHidden();

    // A pointer cancel: the notice names the agent, and the card left under
    // the pointer shows no hover-only send until the pointer moves.
    const cancel = card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true});
    const cancelBox = await cancel.boundingBox();
    if (cancelBox === null) throw new Error("Cancel dispatch is not laid out");
    const pointer = {x: cancelBox.x + cancelBox.width / 2, y: cancelBox.y + cancelBox.height / 2};
    await page.mouse.click(pointer.x, pointer.y);
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 2 comments back in Open.`);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    const underPointer = await page.evaluate(({x, y}) => document.elementFromPoint(x, y)?.closest(".as-comment-card")?.textContent ?? "", pointer);
    expect(underPointer).toContain("First point");
    const firstSend = card(page, "First point").locator(".as-comment-card__secondary");
    await expect(firstSend).toBeHidden();
    await page.mouse.move(pointer.x + 40, pointer.y - 30);
    await page.mouse.move(pointer.x + 10, pointer.y - 30);
    await expect(firstSend).toBeVisible();
    await notice(page).getByRole("button", {name: "Close notice", exact: true}).click();

    // Two card sends merge into one notice; the agent then takes the older
    // and delivers it. Undo calls back only the other, and says so, with
    // Dispatch again for the part that came back.
    clock.advance(1_000);
    await sendCard(page, "First point", `Send to ${agentName}`);
    clock.advance(1_000);
    await sendCard(page, "Second point", `Send to ${agentName}`);
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName}.`);
    await claimAndDeliver(worker, agentId);
    await notice(page).getByRole("button", {name: "Undo", exact: true}).click();
    await expect(page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect(notice(page)).toContainText(`Canceled part of the dispatch to ${agentName}: 1 comment back in Open, 1 already delivered and could not be called back.`);
    await expect(notice(page)).not.toContainText("Too late");
    await expect.poll(() => counts(page)).toEqual([2, 1, 0, 1, 0]);
    await expect(card(page, "Second point").locator('header span[data-state="open"]')).toHaveText("Open");
    clock.advance(1_000);
    await notice(page).getByRole("button", {name: "Dispatch again", exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 1 comment to ${agentName} again.`);
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await notice(page).getByRole("button", {name: "Close notice", exact: true}).click();

    // Nothing left to resolve while both are held: the footer's sentence
    // takes the whole line, at most two lines in the 360px rail, and the
    // disabled Resolve all sits under it.
    await expect(inspector(page).getByRole("button", {name: "Resolve all open comments (0)", exact: true})).toBeDisabled();
    const footer = await heldFooter(page);
    expect(footer.railWidth).toBeGreaterThanOrEqual(340);
    expect(footer.railWidth).toBeLessThanOrEqual(380);
    expect(footer.lines).toBeLessThanOrEqual(2);
    expect(footer.buttonBelow).toBe(true);
  });

  test("UXR-049-F: in Traditional Chinese the notice is a row of the narrow drawer and floats only while it is closed, a queued notice reads +1, the pointer cannot hold it past its turn, a partial Undo says 已送達、無法撤回 with 重新派工, the queued Undo names the agent, the held footer fits two lines and the shortcut is listed", async ({browser}) => {
    test.setTimeout(300_000);
    const {page} = fixture;
    await seed(fixture, "f");

    // No agent, English narrow, then Traditional Chinese wide and narrow.
    await openAnnotate(fixture, 700, 900);
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toBeVisible();
    await shot(page, "en-no-agent-narrow");
    const zh = await chinesePage(browser, fixture, 1600, 1000);
    const zhPage = zh.page;
    await expect(cards(zhPage)).toHaveCount(2);
    await expect(titlebar(zhPage).getByRole("link", {name: "連接 Agent", exact: true})).toBeVisible();
    await shot(zhPage, "zh-no-agent-wide");
    await zhPage.setViewportSize({width: 700, height: 900});
    await expect(titlebar(zhPage).getByRole("link", {name: "連接 Agent", exact: true})).toBeVisible();
    await shot(zhPage, "zh-no-agent-narrow");

    const {agentId, worker} = await connectAgent(fixture, "f");
    await expect(titlebar(zhPage).getByRole("button", {name: `交給${agentName}`, exact: true})).toBeVisible({timeout: 20_000});
    await shot(zhPage, "zh-agent-narrow");
    await zhPage.setViewportSize({width: 1600, height: 1000});
    await expect(titlebar(zhPage).getByRole("button", {name: `交給${agentName}`, exact: true})).toBeVisible();
    await shot(zhPage, "zh-agent-wide");

    // Narrow: the notice is a row of the comments drawer, right after the
    // list; closing the drawer floats it at the window's bottom, and opening
    // it again puts it back in the drawer.
    await zhPage.setViewportSize({width: 700, height: 900});
    await openDrawer(zhPage, "comments");
    clock.advance(1_000);
    await sendCard(zhPage, "First point", `交給${agentName}`);
    await expect(notice(zhPage)).toContainText(`已把 1 則留言交給${agentName}。`);
    await expect(notice(zhPage)).toHaveAttribute("data-anchored", "true");
    expect(await noticeInRail(zhPage)).toMatchObject({afterList: true, beforeGate: true, inRail: true, clearOfList: true, railLeft: true, railWidth: true, measured: null});
    await shot(zhPage, "zh-notice-narrow");
    await zhPage.getByRole("button", {name: /^留言(?: \d+)?$/u}).click();
    await expect(zhPage.locator("#review-comments-drawer")).toBeHidden();
    await expect(notice(zhPage)).toHaveAttribute("data-anchored", "false");
    const fallback = await notice(zhPage).boundingBox();
    expect(Math.round((fallback?.y ?? 0) + (fallback?.height ?? 0))).toBeGreaterThanOrEqual(900 - 24);
    await openDrawer(zhPage, "comments");
    await expect(notice(zhPage)).toHaveAttribute("data-anchored", "true");
    expect((await noticeInRail(zhPage)).afterList).toBe(true);
    await notice(zhPage).getByRole("button", {name: "關閉通知", exact: true}).click();
    await expect(notice(zhPage)).toHaveCount(0);

    // Wide: a send's notice, then a cancel of another comment's dispatch,
    // which cannot merge into it, waits its turn and shows as +1.
    await zhPage.setViewportSize({width: 1600, height: 1000});
    clock.advance(1_000);
    await sendCard(zhPage, "Second point", `交給${agentName}`);
    await expect(notice(zhPage)).toContainText(`已把 1 則留言交給${agentName}。`);
    expect(await noticeInRail(zhPage)).toMatchObject({afterList: true, beforeGate: true, clearOfList: true, onGate: true, measured: null});
    await shot(zhPage, "zh-notice-wide");
    await card(zhPage, "First point").getByRole("button", {name: "取消派工", exact: true}).click();
    const waitingBadge = notice(zhPage).locator("[data-dispatch-notice-waiting]");
    await expect(waitingBadge).toHaveText("+1");
    await expect(waitingBadge).toHaveAccessibleName("還有 1 則通知在排隊，按下顯示下一則");
    await expect(notice(zhPage)).toContainText(`已把 1 則留言交給${agentName}。`);
    await shot(zhPage, "zh-queued");

    // The pointer resting on the notice holds it only so long while another
    // waits: then the waiting one shows and the first goes to the back,
    // still +1 and still offering its action.
    await notice(zhPage).hover();
    await expect(notice(zhPage)).toContainText(`已取消交給${agentName} 的派工，1 則留言回到未解決。`, {timeout: 25_000});
    await expect(waitingBadge).toHaveText("+1");
    await expect(notice(zhPage).getByRole("button", {name: "復原", exact: true})).toBeVisible();
    await waitingBadge.click();
    await expect(notice(zhPage)).toContainText(`已把 1 則留言交給${agentName}。`);
    await expect(notice(zhPage).getByRole("button", {name: "復原", exact: true})).toBeVisible();
    await notice(zhPage).getByRole("button", {name: "關閉通知", exact: true}).click();
    await expect(notice(zhPage)).toContainText(`已取消交給${agentName} 的派工，1 則留言回到未解決。`);
    await expect(waitingBadge).toHaveCount(0);
    await notice(zhPage).getByRole("button", {name: "關閉通知", exact: true}).click();
    await expect(notice(zhPage)).toHaveCount(0);
    await zhPage.mouse.move(1420, 780);

    // A queued Undo names the agent.
    clock.advance(1_000);
    await sendCard(zhPage, "First point", `交給${agentName}`);
    await notice(zhPage).getByRole("button", {name: "復原", exact: true}).click();
    await expect(notice(zhPage)).toContainText(`已取消交給${agentName} 的派工，1 則留言回到未解決。`);
    await notice(zhPage).getByRole("button", {name: "關閉通知", exact: true}).click();

    // A partial Undo: two card sends merge, the agent delivers the older,
    // and Undo says how many came back and how many it could not call back.
    await card(zhPage, "Second point").getByRole("button", {name: "取消派工", exact: true}).click();
    await expect.poll(() => counts(zhPage)).toEqual([2, 2, 0, 0, 0]);
    await notice(zhPage).getByRole("button", {name: "關閉通知", exact: true}).click();
    clock.advance(1_000);
    await sendCard(zhPage, "Second point", `交給${agentName}`);
    clock.advance(1_000);
    await sendCard(zhPage, "First point", `交給${agentName}`);
    await expect(notice(zhPage)).toContainText(`已把 2 則留言交給${agentName}。`);
    await claimAndDeliver(worker, agentId);
    await notice(zhPage).getByRole("button", {name: "復原", exact: true}).click();
    await expect(notice(zhPage)).toContainText(`已取消交給${agentName} 的部分派工：1 則留言回到未解決，1 則已送達、無法撤回。`);
    await expect(notice(zhPage).getByRole("button", {name: "重新派工", exact: true})).toBeVisible();
    await expect.poll(() => counts(zhPage)).toEqual([2, 1, 0, 1, 0]);
    await zhPage.mouse.move(1420, 780);
    await shot(zhPage, "zh-partial-undo");
    clock.advance(1_000);
    await notice(zhPage).getByRole("button", {name: "重新派工", exact: true}).click();
    await expect(notice(zhPage)).toContainText(`已重新把 1 則留言交給${agentName}。`);
    await expect.poll(() => counts(zhPage)).toEqual([2, 0, 0, 2, 0]);
    await notice(zhPage).getByRole("button", {name: "關閉通知", exact: true}).click();

    // Held, with nothing to resolve: the sentence takes the line, at most
    // two lines, the button under it.
    await expect(inspector(zhPage).getByRole("button", {name: "全部標為已解決（0）", exact: true})).toBeDisabled();
    await zhPage.mouse.move(1420, 780);
    const footer = await heldFooter(zhPage);
    expect(footer.lines).toBeLessThanOrEqual(2);
    expect(footer.buttonBelow).toBe(true);
    await shot(zhPage, "zh-footer-held");

    // The shortcut is listed in Traditional Chinese.
    await cards(zhPage).first().focus();
    await zhPage.keyboard.press("?");
    const shortcuts = zhPage.getByRole("dialog", {name: "鍵盤快捷鍵"});
    await expect(shortcuts).toBeVisible();
    const shortcutRow = shortcuts.locator("div").filter({has: zhPage.locator("dt", {hasText: "跳到派工通知"})}).last();
    await expect(shortcutRow.locator("kbd")).toHaveText("N");
    await shot(zhPage, "zh-shortcuts");
    await zhPage.keyboard.press("Escape");
    await zh.close();

    // The English page reads the same state in its words.
    await page.setViewportSize({width: 1600, height: 1000});
    await page.reload();
    await expect(cards(page)).toHaveCount(2);
    await expect(card(page, "First point").getByRole("button", {name: "Cancel dispatch", exact: true})).toBeVisible();
    await expect(inspector(page).getByRole("button", {name: "Resolve all open comments (0)", exact: true})).toBeDisabled();
  });
});
