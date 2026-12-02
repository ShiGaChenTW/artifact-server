import {expect, test} from "@playwright/test";

import {ApiClient, dispatchEnvelopeSchema, dispatchPageSchema, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";
import {listThreadsOverApi} from "./comment-api.js";
import {
  infoPanel,
  infoTrigger,
  openReviewOn,
  publishPage,
  readDescriptionOverApi,
  setDescriptionOverApi,
} from "./description-api.js";

/*
 * DSC-004 browser proof (file-descriptions-spec.md §5.3): asking an agent for
 * a description sends one request thread through the dispatch mailbox, and
 * the text the agent writes appears in the information panel.
 */

/** One connected agent, registered over the API by an `agent:connect` key, as a bridge does. */
async function connectFakeAgent(
  fixture: BrowserFixture,
  name: string,
): Promise<{readonly agentId: string; readonly client: ApiClient}> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const token = await issueApiKey(fixture.server, cookies, ["agent:connect"], `${name} bridge key`);
  const client = new ApiClient(fixture.server, token);
  const agent = await client.registerAgent({
    agentSessionId: `session-${name}`,
    connectionKey: `dsc-004-${name}-connection-key`,
    displayName: name,
    workingDirectory: `/work/${name}`,
  });
  return {agentId: agent.id, client};
}

test.describe("DSC-004 asking an agent for a description", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 900});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("DSC-004-B: Ask an agent to describe sends one request thread to the chosen agent from Reading mode; the text the agent writes appears in the panel", async () => {
    const {page} = fixture;
    const published = await publishPage(fixture, {heading: "Undescribed report", key: "browser-dsc-004-b-page", name: "Undescribed report"});
    const agent = await connectFakeAgent(fixture, "solo");
    await openReviewOn(page, published, "Undescribed report");

    // Reading mode is the default and does not block the request.
    await expect(page.getByRole("group", {name: "Review mode"}).getByRole("button", {name: "Reading"}))
      .toHaveAttribute("aria-pressed", "true");
    await infoTrigger(page).click();
    const panel = infoPanel(page);
    await expect(panel.getByText("No description yet")).toBeVisible();
    await expect(panel.getByRole("button", {name: "Write it yourself"})).toBeVisible();
    const ask = panel.getByRole("button", {name: "Ask an agent to describe"});
    await expect(ask).toBeEnabled();
    await ask.click();
    await expect(panel.getByText("Asked solo to write the description")).toBeVisible();

    // Exactly one dispatch carrying one thread on the current version, addressed to that agent.
    const owner = new ApiClient(fixture.server, fixture.installation.apiToken);
    const listed = dispatchPageSchema.parse(await (await owner.listDispatches("prj_default")).json()).items;
    expect(listed).toHaveLength(1);
    const [dispatch] = listed;
    expect(dispatch?.agentId).toBe(agent.agentId);
    expect(dispatch?.threadIds).toHaveLength(1);
    const thread = (await owner.fetch(
      `/api/v1/artifacts/${published.artifact.id}/comments/${dispatch?.threadIds[0] ?? ""}?projectId=prj_default`,
    ));
    expect(thread.status).toBe(200);
    const threadBody = JSON.stringify(await thread.json());
    expect(threadBody).toContain("artifact_set_description");
    expect(threadBody).toContain("30 characters");
    expect(threadBody).toContain("200 characters");
    expect(threadBody).toContain(published.version.id);

    // The agent takes it from its mailbox, then writes the description.
    const claimed = await agent.client.claim(agent.agentId, 2);
    expect(claimed.status).toBe(200);
    const delivered = dispatchEnvelopeSchema.parse(await claimed.json()).dispatch;
    expect(delivered.id).toBe(dispatch?.id);
    expect((await agent.client.reportDelivered(delivered.id, agent.agentId)).status).toBe(200);
    await setDescriptionOverApi(fixture, {
      artifactId: published.artifact.id, expectedCurrentVersionId: published.version.id, key: "browser-dsc-004-b-agent-writes",
      short: "Undescribed no more", long: "Written by the agent on request.",
    });

    // The panel shows the new text and the request notice leaves.
    await expect(panel.locator(".as-info-panel__short")).toHaveText("Undescribed no more", {timeout: 15_000});
    await expect(panel.locator(".as-info-panel__long")).toHaveText("Written by the agent on request.");
    await expect(panel.getByText("Asked solo to write the description")).toHaveCount(0);
  });

  test("DSC-004-F: with no connected agent the request is disabled with its hint; a failed dispatch shows the failure and returns the thread; nothing writes a description", async () => {
    const {page} = fixture;
    const published = await publishPage(fixture, {heading: "Lonely report", key: "browser-dsc-004-f-page", name: "Lonely report"});
    await openReviewOn(page, published, "Lonely report");
    await infoTrigger(page).click();
    const panel = infoPanel(page);
    const ask = panel.getByRole("button", {name: "Ask an agent to describe"});
    await expect(ask).toBeDisabled();
    await expect(panel.getByText("No agent connected", {exact: true})).toBeVisible();

    // Connect one agent; the request goes out, the agent reports it failed.
    const agent = await connectFakeAgent(fixture, "flaky");
    await page.reload();
    await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
      .getByRole("heading", {name: "Lonely report"})).toBeVisible();
    await page.keyboard.press("i");
    await expect(ask).toBeEnabled();
    await expect(panel.getByText("No agent connected", {exact: true})).toHaveCount(0);
    await ask.click();
    await expect(panel.getByText("Asked flaky to write the description")).toBeVisible();
    const claimed = await agent.client.claim(agent.agentId, 2);
    expect(claimed.status).toBe(200);
    const dispatch = dispatchEnvelopeSchema.parse(await claimed.json()).dispatch;
    expect((await agent.client.reportFailed(dispatch.id, agent.agentId, "The agent could not reach the file.")).status)
      .toBe(200);

    // The panel shows the existing failure state and offers the request again.
    await expect(panel.getByText("The request to flaky did not go through.")).toBeVisible({timeout: 15_000});
    await expect(panel.getByText("Failed", {exact: true})).toBeVisible();
    await expect(panel.getByText("Asked flaky to write the description")).toHaveCount(0);
    await expect(ask).toBeEnabled();

    // The request thread came back to the open list, as DSP specifies, and no description was written.
    const threads = await listThreadsOverApi(fixture, published.artifact.id);
    expect(threads.map((thread) => thread.id)).toContain(dispatch.threadIds[0]);
    expect(await readDescriptionOverApi(fixture, published.artifact.id)).toBeNull();
  });
});
