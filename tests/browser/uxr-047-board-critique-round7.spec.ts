import {expect, test, type Browser, type Locator, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, MutableClock, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-047 browser proof (ARTSV-51): the seventh board critique. A canceled
 * dispatch no longer paints a card red; a queued dispatch cancels at once
 * with Undo while a claimed one asks with Keep dispatch / Withdraw N comments
 * and offers Send again; claimed-then-offline says so; the narrow triggers
 * name the current section and share one chevron; the dispatch notice pauses
 * and outlives its own request; focus never falls to the body; and the small
 * words hold. Everything runs against the real dispatch API.
 */
const filler = "<p>Body text for the section.</p>".repeat(20);
const longSection = "A decision section whose heading keeps going well past the trigger";
const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2>${filler}</section><section><h2 id="decision">${longSection}</h2>${filler}</section><section><h2>Risks</h2>${filler}</section>`;
const agentName = "審閱 Agent";

const titlebar = (page: Page) => page.locator(".as-titlebar");
const statusCard = (page: Page) => page.getByRole("group", {name: "Comment status", exact: true, includeHidden: true});
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const cards = (page: Page) => inspector(page).locator(".as-comment-card");
const card = (page: Page, body: string) => cards(page).filter({hasText: body});
const waiting = (page: Page) => titlebar(page).locator(".as-comments__waiting");
const notice = (page: Page) => page.locator("section[role='status'][data-dispatch-notice]");

/** Counts in All, Open, Awaiting, Dispatched, Resolved order; a status with none has no row (the status card draws only non-zero rows), so it reads 0. */
async function counts(page: Page): Promise<number[]> {
  const present = await statusCard(page).locator("button").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.getAttribute("data-status") ?? "", Number(row.querySelector(".as-board-status__count")?.textContent ?? "NaN")])));
  return ["all", "open", "awaiting", "sent", "resolved"].map((status) => present[status] ?? 0);
}

async function seed(fixture: BrowserFixture, key: string): Promise<void> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: content("Seventh round report"), idempotencyKey: `uxr047-publish-${key}`, name: "Seventh round report",
  })).body;
  await Promise.all(["First point", "Second point"].map((body) =>
    createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr047-thread-${body}-${key}`})));
}

async function connectAgent(fixture: BrowserFixture, key: string): Promise<{readonly agentId: string; readonly worker: ApiClient}> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Seventh reviewer"));
  const agent = await worker.registerAgent({agentSessionId: `seventh-session-${key}`, connectionKey: `seventh-key-${key}`, displayName: agentName, workingDirectory: "/critique"});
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

/** A token's resolved colour, read through a probe so it compares with computed styles. */
async function tokenColor(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

async function chipStyle(chip: Locator): Promise<{readonly background: string; readonly border: string; readonly borderStyle: string; readonly color: string}> {
  return chip.evaluate((node) => {
    const style = getComputedStyle(node);
    return {background: style.backgroundColor, border: style.borderTopColor, borderStyle: style.borderTopStyle, color: style.color};
  });
}

/** A promise a routed request waits on until the test releases it. */
function requestGate() {
  const gate = Promise.withResolvers<void>();
  return {held: gate.promise, release: () => gate.resolve()};
}

/** True when focus has fallen to the page body. */
const focusOnBody = (page: Page) => page.evaluate(() => document.activeElement === null || document.activeElement === document.body);

test.describe("UXR-047 board critique, seventh round", () => {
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

  test("UXR-047-B: a canceled dispatch leaves the card neutral, a queued cancel offers Undo and a claimed one asks with Keep dispatch / Withdraw and offers Send again, the notice pauses and outlives its request, focus stays on the card, and the chips and words hold", async ({browser}) => {
    test.setTimeout(240_000);
    const {page} = fixture;
    await seed(fixture, "b");
    const {agentId, worker} = await connectAgent(fixture, "b");
    await openAnnotate(fixture, 1600, 1000);
    await expect(cards(page)).toHaveCount(2);
    const baltic = await tokenColor(page, "--color-accent");
    const instrument = await tokenColor(page, "--color-cool");
    const danger = await tokenColor(page, "--color-bad");

    // Queued reads Queued in a quiet neutral chip, never the action blue.
    await titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    const queuedChip = card(page, "First point").locator(".as-board-dispatch-chip");
    await expect(queuedChip).toHaveText("Queued");
    await expect(queuedChip).toHaveAttribute("data-dispatch-state", "queued");
    const queued = await chipStyle(queuedChip);
    for (const blue of [baltic, instrument]) {
      expect(queued.color).not.toBe(blue);
      expect(queued.border).not.toBe(blue);
    }

    // A queued dispatch cancels at once: no dialog, a notice with Undo.
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    await expect(page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 2 comments back in Open.`);
    await expect(notice(page).getByRole("button", {name: "Undo", exact: true})).toBeVisible();
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    // The card is the comment again: Open, no red Canceled, a neutral note.
    const first = card(page, "First point");
    await expect(first.locator("header [data-state='open']")).toBeVisible();
    await expect(first.locator("header")).not.toContainText(/canceled/iu);
    await expect(first.locator(".as-board-dispatch-chip")).toHaveCount(0);
    const canceledNote = first.locator("[data-dispatch-canceled]");
    await expect(canceledNote).toHaveText("Dispatch canceled");
    expect(await canceledNote.evaluate((node) => getComputedStyle(node).color)).not.toBe(danger);
    // The canceled button left the card; focus never falls to the body. A
    // pointer cancel puts it on the comment list since UXR-048 (a keyboard
    // cancel keeps it on the card, proved in UXR-048-B).
    await expect(inspector(page).locator(".as-comment-list")).toBeFocused();
    expect(await focusOnBody(page)).toBe(false);

    // The notice's clock stops while the pointer rests on it: past its
    // 8 seconds it is still there, and it leaves after the pointer does.
    await notice(page).hover();
    await page.waitForTimeout(9_000);
    await expect(notice(page)).toBeVisible();
    await page.mouse.move(5, 500);
    await expect(notice(page)).toBeHidden({timeout: 15_000});

    // Cancel again, then Undo with its request held past the notice's
    // lifetime: the notice stays, Undoing…, until the server answers.
    clock.advance(1_000);
    await titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    await expect(notice(page)).toContainText("2 comments back in Open.");
    const {held, release} = requestGate();
    await page.route("**/api/v1/agent-dispatches?*", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    clock.advance(1_000);
    // A scripted click: no pointer rests on the notice and no focus is in it,
    // so only the running request holds it.
    await notice(page).getByRole("button", {name: "Undo", exact: true}).evaluate((button: HTMLButtonElement) => {button.click();});
    await expect(notice(page).getByRole("button", {name: "Undoing…", exact: true})).toBeVisible();
    await page.waitForTimeout(9_000);
    await expect(notice(page)).toBeVisible();
    release();
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName} again.`);
    await page.unroute("**/api/v1/agent-dispatches?*");
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);

    // Claimed, the board reads Working in a chip that differs from Queued's,
    // still not blue.
    const claimed = await worker.claim(agentId);
    expect(claimed.ok).toBe(true);
    await expect(waiting(page)).toHaveAccessibleName("Agent working", {timeout: 20_000});
    const workingChip = card(page, "First point").locator(".as-board-dispatch-chip");
    await expect(workingChip).toHaveText("Working");
    const working = await chipStyle(workingChip);
    for (const blue of [baltic, instrument]) {
      expect(working.color).not.toBe(blue);
      expect(working.border).not.toBe(blue);
    }
    expect([working.background, working.borderStyle, working.color].join()).not.toBe([queued.background, queued.borderStyle, queued.color].join());

    // A claimed dispatch asks first; the choices say what each keeps.
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    const confirm = page.getByRole("alertdialog", {name: "Cancel this dispatch?"});
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole("button")).toHaveText(["Keep dispatch", "Withdraw 2 comments"]);
    await confirm.getByRole("button", {name: "Keep dispatch", exact: true}).click();
    await expect(confirm).toBeHidden();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);

    // Withdrawn, the notice says it was canceled and offers Send again,
    // which queues anew, not Undo; focus lands on the card.
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    await confirm.getByRole("button", {name: "Withdraw 2 comments", exact: true}).click();
    await expect(notice(page)).toContainText(`Canceled the dispatch to ${agentName}: 2 comments back in Open. Dispatch again queues them for the agent anew.`);
    await expect(notice(page).getByRole("button", {name: "Dispatch again", exact: true})).toBeVisible();
    await expect(notice(page).getByRole("button", {name: "Undo", exact: true})).toHaveCount(0);
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    // A pointer cancel: the comment list, since UXR-048.
    await expect(inspector(page).locator(".as-comment-list")).toBeFocused();
    expect(await focusOnBody(page)).toBe(false);
    await expect(card(page, "First point").locator("[data-dispatch-canceled]")).toHaveText("Dispatch canceled");
    clock.advance(1_000);
    await notice(page).getByRole("button", {name: "Dispatch again", exact: true}).click();
    await expect(notice(page)).toContainText(`Dispatched 2 comments to ${agentName} again.`);
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    // The pressed button left the notice; focus stays in the notice.
    expect(await focusOnBody(page)).toBe(false);

    // Traditional Chinese: no space between Han characters and the name,
    // one word for the comments, and the dialog's choices.
    expect((await worker.claim(agentId)).ok).toBe(true);
    const zh = await chinesePage(browser, fixture, 1600, 1000);
    const zhCard = zh.page.locator(".as-comment-card").filter({hasText: "First point"});
    await expect(zhCard.locator(".as-board-dispatch-chip")).toHaveText("處理中", {timeout: 20_000});
    await zhCard.getByRole("button", {name: "取消派工（2 則）", exact: true}).click();
    const zhConfirm = zh.page.getByRole("alertdialog", {name: "要取消這次派工嗎？"});
    await expect(zhConfirm).toContainText(`Agent 可能已開始處理。${agentName} 已領取這次派工`);
    await expect(zhConfirm.getByRole("button")).toHaveText(["保留派工", "撤回 2 則留言"]);
    await zhConfirm.getByRole("button", {name: "撤回 2 則留言", exact: true}).click();
    const zhNotice = zh.page.locator("section[role='status'][data-dispatch-notice]");
    await expect(zhNotice).toContainText(`已取消交給${agentName} 的派工，2 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。`);
    await expect(zhNotice.getByRole("button", {name: "重新派工", exact: true})).toBeVisible();
    await expect(zhCard.locator("header")).toContainText("未解決");
    await expect(zhCard.locator("header")).not.toContainText("已取消");
    await expect(zhCard.locator("[data-dispatch-canceled]")).toHaveText("已取消派工");
    await expect(zh.page.locator(".as-titlebar").getByRole("button", {name: `交給${agentName}`, exact: true})).toBeVisible();
    // A queued send and its Undo, in the board's one pending word.
    clock.advance(1_000);
    await zh.page.locator(".as-titlebar").getByRole("button", {name: `交給${agentName}`, exact: true}).click();
    await expect(zhNotice).toContainText(`已把 2 則留言交給${agentName}。`);
    await expect(zhCard.locator(".as-board-dispatch-chip")).toHaveText("排隊中");
    await zhCard.getByRole("button", {name: "取消派工（2 則）", exact: true}).click();
    await expect(zh.page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(0);
    await expect(zhNotice).toContainText(`已取消交給${agentName} 的派工，2 則留言回到未解決。`);
    const {held: zhHeld, release: zhRelease} = requestGate();
    await zh.page.route("**/api/v1/agent-dispatches?*", async (route) => {
      if (route.request().method() === "POST") await zhHeld;
      await route.continue();
    });
    clock.advance(1_000);
    await zhNotice.getByRole("button", {name: "復原", exact: true}).evaluate((button: HTMLButtonElement) => {button.click();});
    await expect(zhNotice.getByRole("button", {name: "正在復原…", exact: true})).toBeVisible();
    zhRelease();
    await expect(zhNotice).toContainText(`已重新把 2 則留言交給${agentName}。`);
    await zh.close();

    // A dispatch of one comment withdraws "comment", not "1 comments".
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    // The English page reloads to read the dispatch the Chinese page re-sent.
    await page.reload();
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
    await expect(card(page, "First point").locator(".as-board-dispatch-chip")).toHaveText("Queued", {timeout: 20_000});
    await card(page, "First point").getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    clock.advance(1_000);
    const single = card(page, "First point");
    await single.hover();
    await single.getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 1, 0, 1, 0]);
    expect((await worker.claim(agentId)).ok).toBe(true);
    await expect(single.locator(".as-board-dispatch-chip")).toHaveText("Working", {timeout: 20_000});
    await single.getByRole("button", {name: "Cancel dispatch", exact: true}).click();
    await expect(confirm.getByRole("button")).toHaveText(["Keep dispatch", "Withdraw comment"]);
    await confirm.getByRole("button", {name: "Keep dispatch", exact: true}).click();
  });

  test("UXR-047-F: at 700 by 900 the section trigger names its section with n/N and truncates, the four menus share one chevron, the current section is a chosen row, and a claimed dispatch whose agent goes offline reads Working · Agent offline with Connect agent and Cancel send, focus landing on the list", async ({browser}) => {
    test.setTimeout(180_000);
    const {page} = fixture;
    await seed(fixture, "f");
    const {agentId, worker} = await connectAgent(fixture, "f");
    await openAnnotate(fixture, 700, 900);

    // The sections trigger names the current section before n/N.
    const controls = page.getByRole("group", {name: "Board view", exact: true});
    const sectionsTrigger = controls.locator(".as-board-outline__toggle");
    await expect(sectionsTrigger).toHaveAccessibleName("Context 1/3 · Show all sections");
    await expect(sectionsTrigger.locator(".as-board-outline__toggle-label")).toHaveText("Context");
    await expect(sectionsTrigger.locator(".as-board-outline__toggle-count")).toHaveText("1/3");

    // Width, zoom, sections and statuses each end in the same chevron icon,
    // and no trigger draws a ▾ character.
    const triggers = controls.locator(".as-board__width-trigger, .as-board__zoom-trigger, .as-board-outline__toggle, .as-board-status__trigger");
    await expect(triggers).toHaveCount(4);
    await Promise.all((await triggers.all()).map(async (trigger) => {
      await expect(trigger.locator("svg.as-board__chevron")).toHaveCount(1);
      await expect(trigger).not.toContainText("▾");
      expect(await trigger.evaluate((node) => node.lastElementChild?.matches("svg.as-board__chevron"))).toBe(true);
    }));

    const frame = async () => page.evaluate(() => {
      const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
      const controlsRow = document.querySelector(".as-board__controls")?.getBoundingClientRect();
      const label = document.querySelector<HTMLElement>(".as-board__controls .as-board-outline__toggle-label");
      const boxes = [...document.querySelectorAll(".as-board__controls .as-board-outline__toggle, .as-board__controls .as-board-status__trigger")].map((node) => node.getBoundingClientRect());
      if (sheet === undefined || controlsRow === undefined || label === null) throw new Error("Narrow board is incomplete");
      return {
        gap: Math.round(sheet.top - controlsRow.bottom),
        oneRow: boxes.every((box) => box.top >= controlsRow.top && box.bottom <= controlsRow.bottom && box.right <= window.innerWidth),
        sideways: document.documentElement.scrollWidth > window.innerWidth,
        top: Math.round(sheet.top),
        truncated: label.scrollWidth > label.clientWidth,
      };
    });
    const before = await frame();
    expect(before.top).toBeLessThanOrEqual(214);
    expect(before.gap).toBeGreaterThanOrEqual(24);
    expect(before.oneRow).toBe(true);
    expect(before.sideways).toBe(false);

    // Open, the current section is a chosen row (fill and weight), not an
    // underline alone.
    await sectionsTrigger.click();
    const outline = page.getByRole("navigation", {name: "Outline", exact: true});
    const current = outline.locator('[aria-current="location"]:not([data-title-entry="true"])');
    await expect(current).toHaveText("Context");
    // The 600 is on the row's words, so the row keeps the button standard (UXR-048, UXR-029).
    const mark = await current.evaluate((node) => ({background: getComputedStyle(node).backgroundColor, weight: Number(getComputedStyle(node.querySelector("span") ?? node).fontWeight)}));
    expect(mark.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(mark.weight).toBeGreaterThanOrEqual(600);
    const other = await outline.getByRole("button", {name: "Risks", exact: true}).evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(other).not.toBe(mark.background);
    expect((await frame()).top).toBe(before.top);

    // Jumping to the long section names it, cut with an ellipsis inside the
    // row: nothing scrolls sideways and the sheet does not move.
    await outline.getByRole("button", {name: longSection, exact: true}).click();
    await expect(sectionsTrigger).toHaveAccessibleName(`${longSection} 2/3 · Show all sections`);
    const after = await frame();
    expect(after.truncated).toBe(true);
    expect(after.oneRow).toBe(true);
    expect(after.sideways).toBe(false);
    expect(after.top).toBe(before.top);

    // The agent claims both comments and then its heartbeat ages out.
    await titlebar(page).getByRole("button", {name: `Send to ${agentName}`, exact: true}).click();
    await expect.poll(() => counts(page)).toEqual([2, 0, 0, 2, 0]);
    expect((await worker.claim(agentId)).ok).toBe(true);
    await expect(waiting(page)).toHaveAccessibleName("Agent working", {timeout: 20_000});
    clock.advance(100_000);
    await expect(inspector(page).locator(".as-comments__agents")).toContainText("1 agent offline", {timeout: 30_000});
    await expect(inspector(page).locator(".as-comments__agents")).not.toContainText("0 agents connected");
    await expect(waiting(page)).toHaveAccessibleName("Working · Agent offline");
    await expect(waiting(page)).toHaveAttribute("data-board-waiting", "working-offline");
    const warn = await tokenColor(page, "--color-warn");
    await expect.poll(() => waiting(page).evaluate((node) => getComputedStyle(node).color)).toBe(warn);
    await expect(waiting(page)).toHaveAccessibleDescription(/offline/u);

    // Traditional Chinese reads the same state and the agent row.
    const zh = await chinesePage(browser, fixture, 700, 900);
    await expect(zh.page.locator(".as-titlebar .as-comments__waiting")).toHaveAccessibleName("處理中 · Agent 離線", {timeout: 20_000});
    await expect(zh.page.locator(".as-comments__agents")).toContainText("1 個 Agent 離線");
    await expect(zh.page.locator(".as-comments__agents")).not.toContainText("0 個 Agent 已連線");
    await zh.close();

    // Pressing it opens Dispatched, which says the agent claimed and went
    // offline, with Connect agent on one line and its own Cancel send.
    await waiting(page).click();
    const drawer = page.locator("#review-comments-drawer");
    await expect(drawer).toBeVisible();
    const offline = inspector(page).locator(".as-comments__offline-held");
    await expect(offline).toHaveAttribute("data-offline-claimed", "true");
    await expect(offline).toContainText(`${agentName} claimed these comments and then went offline.`);
    const connect = offline.getByRole("link", {name: "Connect agent", exact: true});
    await expect(connect).toHaveAttribute("href", "/review/settings/mcp");
    expect(await connect.evaluate((node) => getComputedStyle(node).whiteSpace)).toBe("nowrap");
    expect(await connect.evaluate((node) => node.getClientRects().length)).toBe(1);

    // Its Cancel send asks first (claimed), then the comments leave the
    // Dispatched list and focus lands on the list, never the body.
    await offline.getByRole("button", {name: "Cancel dispatch (2)", exact: true}).click();
    const confirm = page.getByRole("alertdialog", {name: "Cancel this dispatch?"});
    await confirm.getByRole("button", {name: "Withdraw 2 comments", exact: true}).click();
    await expect(notice(page).getByRole("button", {name: "Dispatch again", exact: true})).toBeVisible();
    await expect.poll(() => counts(page)).toEqual([2, 2, 0, 0, 0]);
    await expect(inspector(page).locator(".as-comment-list")).toBeFocused();
    expect(await focusOnBody(page)).toBe(false);
  });
});
