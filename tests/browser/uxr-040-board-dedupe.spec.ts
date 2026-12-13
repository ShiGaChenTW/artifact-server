import {expect, test, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew, publishVersion} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

const content = "<!doctype html><title>Dedupe report</title><h1>Dedupe report</h1><section><h2>Context</h2><p>Body</p></section>";

/** Visible elements, in document order, that sit wholly above the board sheet. */
async function barsAboveSheet(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const sheet = document.querySelector(".as-board__sheet")?.getBoundingClientRect();
    if (sheet === undefined) return ["missing sheet"];
    const bars = [".as-topbar", ".as-titlebar", ".as-board__controls", ".as-board-context", ".as-bottombar"];
    return bars.filter((selector) => {
      const element = document.querySelector(selector);
      if (element === null) return false;
      const box = element.getBoundingClientRect();
      // Above means over the sheet's own column: the board controls beside it
      // in the cards column (UXR-042) are not a bar above it.
      return box.height > 0 && box.bottom <= sheet.top && box.right > sheet.left && box.left < sheet.right;
    });
  });
}

function statusCount(page: Page, label: string) {
  return page.locator(".as-board-status button").filter({has: page.locator(".as-board-status__label", {hasText: new RegExp(`^${label}$`, "u")})}).locator(".as-board-status__count");
}

const visibleSendButtons = (page: Page) => page.getByRole("button", {name: /^Send to /u}).filter({visible: true});

test.describe("Board shows each thing once", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 960});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-040-B: two bars above the document, one Send to agent, counts once, and the context folds into the controls", async ({browser}) => {
    const {page} = fixture;
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content, idempotencyKey: "uxr040-publish-b", name: "Dedupe report",
    })).body;
    const cookies = await signInAdministrator(fixture.server, fixture.installation);
    const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], "Dedupe reviewer"));
    await worker.registerAgent({agentSessionId: "uxr040-agent", connectionKey: "uxr040-agent", displayName: "Dedupe reviewer", workingDirectory: "/dedupe"});
    await Promise.all(["First point", "Second point"].map((body) =>
      createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr040-${body}`})));
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const inspector = page.locator('.as-comments[data-board-mode="true"]');
    await expect(inspector).toBeVisible();

    // Two bars above the document (below the site's own top bar), none below.
    // Since UXR-042 the board controls lead the cards column beside the
    // sheet on wide screens, so only the title bar sits above it.
    await expect.poll(() => barsAboveSheet(page)).toEqual([".as-topbar", ".as-titlebar"]);
    await expect(page.locator(".as-bottombar")).toHaveCount(0);
    const modes = page.getByRole("group", {name: "Review mode"}).getByRole("button");
    // Compare moved beside the version chip (UXR-041).
    await expect(modes).toHaveText(["Reading", "Annotate"]);

    // The file name is not shown until the context is expanded.
    const fileName = page.getByText("index.html", {exact: true}).filter({visible: true});
    await expect(fileName).toHaveCount(0);
    const controls = page.getByRole("group", {name: "Board view"});
    const toggle = controls.getByRole("button", {name: "Expand context", exact: true});
    await expect(controls.getByRole("button").first()).toHaveText("▸ Context");
    await toggle.click();
    const collapse = controls.getByRole("button", {name: "Collapse context", exact: true});
    await expect(collapse).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("region", {name: "Document context"})).toContainText("index.html");
    await expect(fileName).toHaveCount(1);
    await expect.poll(() => barsAboveSheet(page)).toEqual([".as-topbar", ".as-titlebar", ".as-board-context"]);
    await collapse.click();
    await expect(fileName).toHaveCount(0);

    // The status card counts, and the Comments button keeps the count it
    // shows in Reading (round 4, S3); the panel adds no filter count.
    await expect(statusCount(page, "Open")).toHaveText("2");
    const commentsButton = page.locator(".as-titlebar").getByRole("button", {name: /^Comments/u});
    await expect(commentsButton.locator(".as-bar-button__count")).toHaveText("2");
    // The status card's counts are the filters (UXR-042): the panel has no filter row.
    await expect(inspector.locator(".as-comments__filters")).toHaveCount(0);
    await expect(page.getByText(/ready to send ·/u)).toHaveCount(0);

    // One agent line; one Send to agent, in the title bar, that dispatches.
    await expect(inspector.locator(".as-comments__agents")).toContainText("1 agent connected");
    await expect(visibleSendButtons(page)).toHaveCount(1);
    const send = page.locator(".as-titlebar").getByRole("button", {name: "Send to Dedupe reviewer", exact: true});
    await expect(send).toBeVisible();
    const footer = inspector.locator(".as-comments__board-gate");
    await expect(footer.getByRole("button", {name: /^Send to /u})).toHaveCount(0);
    await expect(footer.getByRole("status")).toHaveText("Open comments are ready to dispatch to an agent");
    await send.click();
    // While threads are held the footer says it once (UXR-046).
    await expect(footer.getByRole("status")).toHaveText("No open comments to resolve. Dispatched comments wait for the agent.");
    await expect(statusCount(page, "Dispatched")).toHaveText("2");
    // Resolve all takes only the Open row, now empty, and says so (UXR-044).
    await expect(footer.getByRole("button", {name: "Resolve all open comments (0)"})).toBeDisabled();

    // Traditional Chinese, in a context that stores that choice before load.
    const zhContext = await browser.newContext({viewport: {width: 1440, height: 960}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    const zhControls = zh.getByRole("group", {name: "白板檢視"});
    await expect(zhControls.getByRole("button", {name: "展開脈絡", exact: true})).toHaveText("▸ 脈絡");
    const zhFooter = zh.locator(".as-comments__board-gate");
    await expect(zhFooter.getByRole("status")).toHaveText("沒有未解決的留言，已派工的留言等 Agent 處理。");
    await expect(zhFooter.getByRole("button", {name: "全部標為已解決"})).toBeVisible();
    await expect(zh.getByRole("group", {name: "審閱模式"}).getByRole("button")).toHaveText(["閱讀", "標註"]);
    await zhContext.close();
  });

  test("UXR-040-F: Reading restores its bars, narrow drawers still work, and a lone version or offline agent offers nothing twice", async () => {
    const {page} = fixture;
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content, idempotencyKey: "uxr040-publish-f", name: "Dedupe report",
    })).body;
    await createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body: "Only point", idempotencyKey: "uxr040-only-thread"});
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const inspector = page.locator('.as-comments[data-board-mode="true"]');
    await expect(inspector).toBeVisible();

    // No agent connected: the title bar's send position is Connect agent
    // (UXR-041), and neither it nor the panel shows a send control.
    await expect(visibleSendButtons(page)).toHaveCount(0);
    await expect(page.locator(".as-titlebar").getByRole("link", {name: "Connect agent", exact: true})).toHaveAttribute("href", "/review/settings/mcp");
    const agentRow = inspector.locator(".as-comments__agents");
    // The agent row states presence only; Connect agent is the title bar's alone (UXR-043).
    await expect(agentRow.getByRole("link")).toHaveCount(0);
    await expect(agentRow).toContainText("No agents connected");
    const rowLines = await agentRow.evaluate((row) => {
      const parts = [...row.querySelectorAll("span, a")].filter((element) => element.getBoundingClientRect().height > 0);
      return new Set(parts.map((element) => Math.round(element.getBoundingClientRect().top / 8))).size;
    });
    expect(rowLines).toBe(1);
    // A single version offers no Compare at all (UXR-041).
    await expect(page.getByRole("button", {name: "Compare", exact: true})).toHaveCount(0);

    // Narrow: Context leads the wrapped controls, expanded context replaces
    // the cards, the comments drawer opens and closes over the scrim.
    await page.setViewportSize({width: 700, height: 900});
    const controls = page.getByRole("group", {name: "Board view"});
    await expect(controls.getByRole("button").first()).toHaveText("▸ Context");
    await expect(page.locator(".as-board-cards")).toBeVisible();
    await controls.getByRole("button", {name: "Expand context", exact: true}).click();
    await expect(page.locator(".as-board-cards")).toBeHidden();
    await controls.getByRole("button", {name: "Collapse context", exact: true}).click();
    await expect(page.locator(".as-board-cards")).toBeVisible();
    await expect(page.locator(".as-bottombar")).toHaveCount(0);
    await page.locator(".as-titlebar").getByRole("button", {name: /^Comments/u}).click();
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await page.locator("[data-drawer-scrim]").click({position: {x: 10, y: 300}});
    await expect(page.locator("#review-comments-drawer")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Reading keeps its bottom bar, counted Comments button and own send position.
    await page.setViewportSize({width: 1440, height: 960});
    await page.getByRole("button", {name: "Reading", exact: true}).click();
    await expect(page.locator(".as-bottombar")).toBeVisible();
    await expect(page.locator(".as-titlebar .as-bar-button__count").last()).toHaveText("1");
    await expect(page.getByRole("group", {name: "Review mode"}).getByRole("button")).toHaveText(["Reading", "Annotate"]);
    // With no agent registered Reading reads Connect agent too, a link, not a disabled send.
    await expect(page.locator(".as-titlebar").getByRole("link", {name: "Connect agent", exact: true})).toHaveAttribute("href", "/review/settings/mcp");
    await expect(page.locator(".as-titlebar").getByRole("button", {name: "Send to agent", exact: true})).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Expand context"})).toHaveCount(0);

    // With two versions Compare, beside the version chip, opens the version drawer.
    await publishVersion(fixture.server, fixture.installation, {artifactId: published.artifact.id, content: content.replace("Body", "Revised body"), expectedCurrentVersionId: published.version.id, idempotencyKey: "uxr040-version-2"});
    await page.reload();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await page.locator(".as-titlebar").getByRole("button", {name: "Compare", exact: true}).click();
    await expect(page.locator("#review-version-drawer")).toBeVisible();
  });
});
