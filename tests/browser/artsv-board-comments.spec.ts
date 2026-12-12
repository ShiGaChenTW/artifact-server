import {expect, test, type Page} from "@playwright/test";

import {ApiClient, dispatchCreationSchema, dispatchEnvelopeSchema, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/** The status card is the board's one place for comment counts (UXR-040). A status with none has no row, so it reads 0. */
async function expectCounts(page: Page, open: number, awaiting: number): Promise<void> {
  const count = async (label: string): Promise<number> => {
    const row = page.locator(".as-board-status button").filter({has: page.locator(".as-board-status__label", {hasText: new RegExp(`^${label}$`, "u")})}).locator(".as-board-status__count");
    return row.evaluateAll((nodes) => nodes.length === 0 ? 0 : Number(nodes[0]?.textContent));
  };
  await expect.poll(() => count("Open")).toBe(open);
  await expect.poll(() => count("Awaiting confirmation")).toBe(awaiting);
}

test.describe("Board comment workflow", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1600, height: 1000});
    await fixture.context.addInitScript(() => {
      if (window.top === window) localStorage.setItem("artifact-review-mode", "annotate");
    });
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-016-B: board filters preserve dispatched conversations and gates only unsent open threads", async () => {
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Board workflow</title><h1>Board workflow</h1>",
      idempotencyKey: "board-workflow-publish",
      name: "Board workflow",
    })).body;
    const owner = new ApiClient(fixture.server, fixture.installation.apiToken);
    const cookies = await signInAdministrator(fixture.server, fixture.installation);
    const key = await issueApiKey(fixture.server, cookies, ["agent:connect"], "Board reviewer");
    const worker = new ApiClient(fixture.server, key);
    const registered = await worker.registerAgent({
      agentSessionId: "board-comments-agent", connectionKey: "board-comments-agent",
      displayName: "Board reviewer", workingDirectory: "/board",
    });
    const seed = async (body: string) => createThreadOverApi(fixture, {
      artifactId: published.artifact.id, versionId: published.version.id,
      body, idempotencyKey: `board-thread-${body}`,
    });
    const awaiting = await seed("Awaiting confirmation");
    const sentResponse = await owner.sendDispatch({
      agentId: registered.id, projectId: published.artifact.projectId,
      threadIds: [awaiting.id], idempotencyKey: "board-awaiting-send",
    });
    const sent = dispatchCreationSchema.parse(await sentResponse.json());
    expect((await worker.claim(registered.id)).ok).toBe(true);
    expect((await worker.reportDelivered(sent.dispatch.id, registered.id)).ok).toBe(true);
    expect((await owner.setThreadState(published, awaiting.id, "resolved")).ok).toBe(true);
    const settled = dispatchEnvelopeSchema.parse(await (await owner.getDispatch(sent.dispatch.id, published.artifact.projectId)).json());
    expect(settled.dispatch.state).toBe("addressed");
    expect((await owner.setThreadState(published, awaiting.id, "open")).ok).toBe(true);
    await seed("Fresh feedback");
    const reviewUrl = new URL(published.links.review);
    reviewUrl.searchParams.delete("view");
    await fixture.page.goto(reviewUrl.href);
    const inspector = fixture.page.locator('.as-comments[data-board-mode="true"]');
    await expect(inspector).toBeVisible();
    // The status card's rows are the filters: All, then only the statuses that
    // hold a comment, here Open and Awaiting confirmation (UXR-042, UXR-043).
    const statusFilters = fixture.page.getByRole("group", {name: "Comment status", exact: true});
    await expect(statusFilters.getByRole("button")).toHaveCount(3);
    // The statuses are exclusive (UXR-043): the awaiting thread is not also Open.
    await expectCounts(fixture.page, 1, 1);
    await statusFilters.getByRole("button", {name: /^Awaiting confirmation \d+$/u}).click();
    await expect(inspector.locator(".as-comment-card")).toHaveCount(1);
    await expect(inspector.locator(".as-comment-card")).toContainText("Awaiting confirmation");
    const awaitingCard = inspector.locator(".as-comment-card");
    await awaitingCard.press("Enter");
    await expect(awaitingCard).toHaveAttribute("aria-current", "true");
    await awaitingCard.getByRole("button", {name: "Reply", exact: true}).click();
    await awaitingCard.getByRole("textbox", {name: "Reply", exact: true}).fill("Please verify the revision");
    await awaitingCard.getByRole("button", {name: "Post reply", exact: true}).click();
    await expect(awaitingCard).toContainText("Please verify the revision");
    // Pressing the chosen status again shows every thread, as All did.
    await statusFilters.getByRole("button", {name: /^Awaiting confirmation \d+$/u}).click();
    const gate = inspector.locator(".as-comments__board-gate");
    // The board's one Send to agent is in the title bar (UXR-040).
    const send = fixture.page.locator(".as-titlebar").getByRole("button", {name: "Send to Board reviewer", exact: true});
    // Addressed work is released by the existing service and can be sent again.
    await expect(gate.getByRole("status").last()).toHaveText("Open comments are ready to dispatch to an agent");
    await expectCounts(fixture.page, 1, 1);
    await expect(gate.getByRole("button", {name: /^Send to /u})).toHaveCount(0);
    await send.click();
    // While threads are held the footer says it once (UXR-046).
    await expect(gate.getByRole("status").last()).toHaveText("No open comments to resolve. Dispatched comments wait for the agent.");
    // Both are now held by the new dispatch, so they count as Dispatched only (UXR-043).
    await expectCounts(fixture.page, 0, 0);
    await expect(inspector.locator(".as-comment-card")).toHaveCount(2);
    // With nothing left to send the send position reports the wait instead
    // of a disabled send (UXR-044).
    await expect(send).toHaveCount(0);
    await expect(fixture.page.locator(".as-titlebar").getByRole("button", {name: "Queued · Waiting for agent", exact: true})).toBeVisible();
    // Resolve all takes only the Open row, so the dispatched threads are not
    // offered to it and stay held (UXR-044).
    await expect(gate.getByRole("button", {name: "Resolve all open comments (0)"})).toBeDisabled();
    await expectCounts(fixture.page, 0, 0);
    await expect(gate.getByRole("status").last()).toHaveText("No open comments to resolve. Dispatched comments wait for the agent.");
    const dispatch = dispatchEnvelopeSchema.parse(await (await owner.getDispatch(sent.dispatch.id, published.artifact.projectId)).json());
    expect(dispatch.dispatch.state).toBe("addressed");
  });

  test("UXR-016-F: bulk resolution reports an HTTP failure and keeps the failed thread open", async () => {
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: "<!doctype html><h1>Recovery</h1>", idempotencyKey: "resolve-recovery-publish", name: "Resolve recovery",
    })).body;
    await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "First review", idempotencyKey: "resolve-recovery-first"});
    await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Second review", idempotencyKey: "resolve-recovery-second"});
    const url = new URL(published.links.review); url.searchParams.delete("view");
    await fixture.page.goto(url.href);
    let attempts = 0;
    await fixture.page.route("**/comments/*?*", async (route) => {
      if (route.request().method() !== "PATCH") {await route.continue(); return;}
      attempts += 1;
      if (attempts === 1) await route.fulfill({status: 503, contentType: "application/json", body: JSON.stringify({error: {code: "injected_failure", message: "Injected resolve failure"}})});
      else await route.continue();
    });
    const inspector = fixture.page.locator('.as-comments[data-board-mode="true"]');
    const gate = inspector.locator(".as-comments__board-gate");
    // No agent is connected in this fixture, so the footer says so (UXR-041).
    // Shortened to fit one line in a 360px rail since UXR-048.
    await expect(gate.getByRole("status").last()).toHaveText("No agent connected");
    await expectCounts(fixture.page, 2, 0);
    await gate.getByRole("button", {name: "Resolve all open comments"}).click();
    // Resolve all tries every thread and says how many did not change (UXR-041).
    await expect(fixture.page.locator(".as-toast--resolve-all")).toContainText("Resolved 1; 1 could not be resolved. Try again.");
    expect(attempts).toBe(2);
    await expectCounts(fixture.page, 1, 0);
    await expect(fixture.page.locator(".as-board-status button").filter({has: fixture.page.locator(".as-board-status__label", {hasText: /^Resolved$/u})}).locator(".as-board-status__count")).toHaveText("1");
  });

  test("UXR-016-F: disconnected agents get Connect agent instead of a send while empty resolve explains its count", async () => {
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: "<!doctype html><title>Empty board</title><h1>Empty board</h1>",
      idempotencyKey: "empty-board-publish", name: "Empty board",
    })).body;
    const reviewUrl = new URL(published.links.review);
    reviewUrl.searchParams.delete("view");
    await fixture.page.goto(reviewUrl.href);
    const inspector = fixture.page.locator('.as-comments[data-board-mode="true"]');
    const gate = inspector.locator(".as-comments__board-gate");
    await expect(gate).toBeVisible();
    // With no agent connected the title bar's send position is Connect agent
    // (UXR-041); the panel holds no send control (UXR-040).
    await expect(fixture.page.locator(".as-titlebar").getByRole("link", {name: "Connect agent", exact: true})).toHaveAttribute("href", "/review/settings/mcp");
    await expect(fixture.page.getByRole("button", {name: /^Send to /u}).filter({visible: true})).toHaveCount(0);
    await expect(gate.getByRole("button", {name: /^Send to /u})).toHaveCount(0);
    await expect(gate.getByRole("button", {name: "Resolve all open comments"})).toBeDisabled();
    await expect(gate.getByRole("status").last()).toHaveText("No comments to dispatch to an agent");
    // With no comments the status card is not drawn instead of showing five zeros;
    // the comments panel's empty state is the one message.
    await expect(fixture.page.locator(".as-board-status")).toHaveCount(0);
    // The panel never repeats the title bar's Connect agent (UXR-043).
    await expect(inspector.locator(".as-comments__agents").getByRole("link")).toHaveCount(0);
  });
});
