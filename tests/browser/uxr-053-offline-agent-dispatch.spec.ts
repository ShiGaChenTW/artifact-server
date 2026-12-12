import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import {expect, test, type Page} from "@playwright/test";
import {z} from "zod";

import {principalCapabilities} from "../../src/core/identity.js";
import {
  ApiClient,
  dispatchPageSchema,
  issueApiKey,
  MutableClock,
  signInAdministrator,
} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {createTestInstallation, startTestServer} from "../support/runtime-harness.js";
import {type BrowserFixture, englishContext, localLogin, openDrawer, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-053 browser proof (ARTSV-58): a registered agent that is offline still
 * takes a dispatch. A mailbox-tier agent (plain MCP) is connected only while
 * it calls dispatch_inbox, so it is nearly always offline; the send control
 * stays, offers the offline agent labelled as such, and the dispatched
 * threads wait in its inbox until a real dispatch_inbox claim over /mcp takes
 * them. With no agent registered at all, Connect agent replaces the send as
 * UXR-041 specifies.
 */
const protocolVersion = "2026-07-28";
const inboxAnswerSchema = z.object({
  agent: z.object({displayName: z.string(), id: z.string().startsWith("agt_"), kind: z.string()}).loose(),
  claimed: z.object({dispatchId: z.string(), threadIds: z.array(z.string())}).loose().nullable(),
  operation: z.enum(["claim", "delivered", "failed", "list"]),
}).loose();
const toolCallResultSchema = z.object({
  result: z.object({isError: z.boolean().optional(), structuredContent: z.unknown()}).loose(),
}).loose();

const content = "<!doctype html><title>Offline dispatch report</title><h1>Offline dispatch report</h1><p>Body text.</p>";
const queuedOffline = "Queued · Waiting for the agent to check its inbox";

const titlebar = (page: Page) => page.locator(".as-titlebar");
const inspector = (page: Page) => page.locator('.as-comments[data-board-mode="true"]');
const waiting = (page: Page) => titlebar(page).locator(".as-comments__waiting");

/** One dispatch_inbox call on the real /mcp endpoint. */
async function dispatchInbox(
  fixture: BrowserFixture,
  token: string,
  parameters: {readonly agentName: string; readonly operation: "claim" | "list"},
): Promise<z.infer<typeof inboxAnswerSchema>> {
  const response = await fetch(`${fixture.server.baseUrl}/mcp`, {
    body: JSON.stringify({
      id: crypto.randomUUID(),
      jsonrpc: "2.0",
      method: "tools/call",
      params: {
        _meta: {
          [CLIENT_CAPABILITIES_META_KEY]: {},
          [CLIENT_INFO_META_KEY]: {name: "uxr-053-mailbox", version: "1"},
          [PROTOCOL_VERSION_META_KEY]: protocolVersion,
        },
        arguments: parameters,
        name: "dispatch_inbox",
      },
    }),
    headers: {
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "MCP-Protocol-Version": protocolVersion,
      "Mcp-Method": "tools/call",
      "Mcp-Name": "dispatch_inbox",
    },
    method: "POST",
  });
  expect(response.status).toBe(200);
  const {result} = toolCallResultSchema.parse(await response.json());
  expect(result.isError).not.toBe(true);
  return inboxAnswerSchema.parse(result.structuredContent);
}

/** A separate principal whose MCP calls register its own mailbox agent. */
async function mailboxToken(fixture: BrowserFixture, name: string): Promise<string> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  return issueApiKey(fixture.server, cookies, [
    principalCapabilities.connectAgents,
    principalCapabilities.readArtifacts,
    principalCapabilities.writeComments,
  ], name);
}

async function seed(fixture: BrowserFixture, key: string): Promise<{readonly artifactId: string; readonly threadIds: readonly string[]; readonly versionId: string}> {
  const published = (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content, idempotencyKey: `uxr053-publish-${key}`, name: "Offline dispatch report",
  })).body;
  const first = await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "First offline point", idempotencyKey: `uxr053-thread-first-${key}`});
  const second = await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Second offline point", idempotencyKey: `uxr053-thread-second-${key}`});
  return {artifactId: published.artifact.id, threadIds: [first.id, second.id], versionId: published.version.id};
}

async function openReview(fixture: BrowserFixture): Promise<void> {
  const {page} = fixture;
  await page.setViewportSize({width: 1600, height: 1000});
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
}

async function dispatches(fixture: BrowserFixture) {
  const owner = new ApiClient(fixture.server, fixture.installation.apiToken);
  return dispatchPageSchema.parse(await (await owner.listDispatches("prj_default")).json()).items;
}

test.describe("UXR-053 dispatch to an offline agent", () => {
  // The server runs on a clock the test owns, so a mailbox agent goes offline
  // by aging its last inbox call past the 90-second presence window.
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

  test("UXR-053-B: with only an offline mailbox agent registered both panel modes offer the send, the dialog lists it as offline, the send queues, the threads wait for its inbox, and a dispatch_inbox claim over MCP takes them", async ({browser}) => {
    test.setTimeout(150_000);
    const {page} = fixture;
    const {threadIds} = await seed(fixture, "b");
    const token = await mailboxToken(fixture, "Mailbox principal");
    const listed = await dispatchInbox(fixture, token, {agentName: "Mailbox Claude", operation: "list"});
    expect(listed.agent.kind).toBe("mcp-mailbox");
    clock.advance(100_000);

    // Reading: the panel's send control stays, aimed at the offline agent,
    // and says where the comments go instead of offering Connect an agent.
    await openReview(fixture);
    await openDrawer(page, "comments");
    const panel = page.locator(".as-comments").first();
    await expect(panel.locator(".as-comments__agents")).toContainText("1 agent offline", {timeout: 30_000});
    await expect(panel.locator(".as-comments__connect")).toHaveCount(0);
    await expect(panel.getByRole("link", {name: "Connect an agent"})).toHaveCount(0);
    const readingSend = panel.getByRole("button", {name: "Send all open (2) to Mailbox Claude", exact: true});
    await expect(readingSend).toBeEnabled();
    await expect(readingSend).toHaveAccessibleDescription("Mailbox Claude is offline — the comments wait in its inbox until it checks in.");

    // The send-with-note dialog lists the offline agent, selectable and
    // preselected because none is connected, labelled offline.
    await panel.getByRole("button", {name: "Choose agent or send with a note"}).click();
    await page.getByRole("button", {name: "Send with a note…"}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("legend")).toHaveText("Agents");
    const row = dialog.locator("label").filter({hasText: "Mailbox Claude"});
    await expect(row.getByRole("radio")).toBeEnabled();
    await expect(row.getByRole("radio")).toBeChecked();
    await expect(row).toContainText(/Offline, last seen .+ — waits in its inbox until it checks in/u);
    await expect(row.locator('[data-presence-ring="disconnected"]')).toHaveCount(1);
    await expect(dialog.getByRole("button", {name: "Send 2 comments", exact: true})).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // Annotate: the title bar's send position is the send, not Connect agent,
    // and the footer says the comments are ready.
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toHaveCount(0);
    const boardSend = titlebar(page).getByRole("button", {name: "Send to Mailbox Claude", exact: true});
    await expect(boardSend).toBeEnabled();
    await expect(boardSend).toHaveAccessibleDescription("Mailbox Claude is offline — the comments wait in its inbox until it checks in.");
    await expect(inspector(page).locator(".as-comments__board-gate").getByRole("status").first()).toHaveText("Open comments are ready to dispatch to an agent");
    await expect(boardSend).toHaveCount(1);
    await boardSend.click();
    await expect(page.getByText("Queued for Mailbox Claude — it picks this up when it next checks in.")).toBeVisible();

    // The server accepted the dispatch to the offline agent as an ordinary
    // queued dispatch.
    const sent = await dispatches(fixture);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.agentId).toBe(listed.agent.id);
    expect(sent[0]?.state).toBe("queued");
    expect([...(sent[0]?.threadIds ?? [])].toSorted()).toEqual([...threadIds].toSorted());

    // The threads wait for the agent to check its inbox.
    await expect(waiting(page)).toHaveAccessibleName(queuedOffline);
    await expect(waiting(page)).toHaveAttribute("data-board-waiting", "offline");
    await expect(waiting(page)).toHaveAccessibleDescription(/wait in its inbox until the agent checks in/u);
    await waiting(page).click();
    await expect(inspector(page).locator(".as-comments__offline-held")).toContainText("wait in its inbox until the agent checks in.");
    await expect(inspector(page).locator(".as-comment-card")).toHaveCount(2);

    // Traditional Chinese reads the same wait.
    const zhContext = await browser.newContext({viewport: {width: 1600, height: 1000}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(zh.locator(".as-titlebar .as-comments__waiting")).toHaveAccessibleName("排隊中，等 Agent 收件", {timeout: 20_000});
    await zhContext.close();

    // The agent checks its inbox over the real MCP endpoint and takes the
    // bundle as before; presence and the waiting control move on.
    const claim = await dispatchInbox(fixture, token, {agentName: "Mailbox Claude", operation: "claim"});
    expect(claim.claimed?.dispatchId).toBe(sent[0]?.id);
    expect([...(claim.claimed?.threadIds ?? [])].toSorted()).toEqual([...threadIds].toSorted());
    await expect(waiting(page)).toHaveAccessibleName("Agent working", {timeout: 20_000});
    expect((await dispatches(fixture))[0]?.state).toBe("claimed");
  });

  test("UXR-053-F: with no agent registered Connect agent replaces the send in both modes; with two offline agents the menu labels both and sends only to the one chosen; a remembered offline agent still asks for another while one is connected", async () => {
    test.setTimeout(150_000);
    const {page} = fixture;
    const seeded = await seed(fixture, "f");
    const {threadIds} = seeded;

    // No agent registered: UXR-041's Connect agent, and no send control.
    await openReview(fixture);
    await openDrawer(page, "comments");
    const panel = page.locator(".as-comments").first();
    await expect(panel.locator(".as-comments__connect")).toContainText("No agent connected — connect one to send.");
    // The title bar's one Connect agent is the way to connect; the panel names the state only (UXR-043, UXR-058).
    await expect(panel.getByRole("link", {name: "Connect an agent"})).toHaveCount(0);
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toHaveAttribute("href", "/review/settings/mcp");
    await expect(panel.getByRole("button", {name: /^Send all open/u})).toHaveCount(0);
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toHaveAttribute("href", "/review/settings/mcp");
    await expect(titlebar(page).getByRole("button", {name: /^Send to/u})).toHaveCount(0);
    await expect(inspector(page).locator(".as-comments__board-gate").getByRole("status").first()).toHaveText("No agent connected");

    // Two mailbox agents register and age out; none is connected and none is
    // remembered, so the main action names no destination and the menu
    // lists both, each labelled offline.
    const northToken = await mailboxToken(fixture, "North principal");
    const southToken = await mailboxToken(fixture, "South principal");
    const north = await dispatchInbox(fixture, northToken, {agentName: "North mailbox", operation: "list"});
    const south = await dispatchInbox(fixture, southToken, {agentName: "South mailbox", operation: "list"});
    clock.advance(100_000);
    await expect(inspector(page).locator(".as-comments__agents")).toContainText("2 agents offline", {timeout: 30_000});
    await expect(titlebar(page).getByRole("link", {name: "Connect agent", exact: true})).toHaveCount(0);
    await expect(titlebar(page).getByRole("button", {name: "Send to agent", exact: true})).toBeDisabled();
    await titlebar(page).getByRole("button", {name: "Choose agent or send with a note"}).click();
    const menu = page.locator('[data-slot="popover-content"]');
    const northItem = menu.getByRole("button", {name: /^North mailbox/u});
    const southItem = menu.getByRole("button", {name: /^South mailbox/u});
    await expect(northItem).toContainText("Offline — waits in its inbox");
    await expect(southItem).toContainText("Offline — waits in its inbox");
    await southItem.click();
    await expect(page.getByText("Queued for South mailbox — it picks this up when it next checks in.")).toBeVisible();
    const sent = await dispatches(fixture);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.agentId).toBe(south.agent.id);
    await expect(waiting(page)).toHaveAccessibleName(queuedOffline);

    // Only the chosen agent's inbox holds it.
    expect((await dispatchInbox(fixture, northToken, {agentName: "North mailbox", operation: "claim"})).claimed).toBeNull();
    const claimed = await dispatchInbox(fixture, southToken, {agentName: "South mailbox", operation: "claim"});
    expect([...(claimed.claimed?.threadIds ?? [])].toSorted()).toEqual([...threadIds].toSorted());

    // South is now the remembered default. A third open comment arrives while
    // North checks in (connected) and South ages out: the remembered offline
    // agent does not silently fall through to North, and asks for another.
    await createThreadOverApi(fixture, {artifactId: seeded.artifactId, versionId: seeded.versionId, body: "Third offline point", idempotencyKey: "uxr053-thread-third-f"});
    clock.advance(100_000);
    await dispatchInbox(fixture, northToken, {agentName: "North mailbox", operation: "list"});
    await page.reload();
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await expect(inspector(page).locator(".as-comments__agents")).toContainText("1 agent connected, 1 offline", {timeout: 30_000});
    const remembered = titlebar(page).getByRole("button", {name: "Send to South mailbox", exact: true});
    await expect(remembered).toBeDisabled();
    await expect(remembered).toHaveAccessibleDescription("South mailbox disconnected — pick another");
    expect(await dispatches(fixture)).toHaveLength(1);
    expect(north.agent.id).not.toBe(south.agent.id);
  });
});
