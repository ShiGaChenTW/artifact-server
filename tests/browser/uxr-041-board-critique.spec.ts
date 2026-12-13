import {expect, test, type Page} from "@playwright/test";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew, publishVersion} from "../support/publishing.js";
import {expectStatusCount} from "./board-controls.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

const content = (title: string) => `<!doctype html><title>${title}</title><h1>${title}</h1><section><h2>Context</h2><p>Body</p></section>`;

function statusCount(page: Page, label: string) {
  return page.locator(".as-board-status button").filter({has: page.locator(".as-board-status__label", {hasText: new RegExp(`^${label}$`, "u")})}).locator(".as-board-status__count");
}

const titlebar = (page: Page) => page.locator(".as-titlebar");
const visibleSendButtons = (page: Page) => page.getByRole("button", {name: /^Send to /u}).filter({visible: true});

async function connectAgent(fixture: BrowserFixture, name: string): Promise<void> {
  const cookies = await signInAdministrator(fixture.server, fixture.installation);
  const worker = new ApiClient(fixture.server, await issueApiKey(fixture.server, cookies, ["agent:connect"], name));
  await worker.registerAgent({agentSessionId: `${name}-session`, connectionKey: `${name}-key`, displayName: name, workingDirectory: "/critique"});
}

test.describe("Board critique fixes", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 960});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-041-B: Connect agent until one connects, Compare by the version, catalog stepping in the title bar, and Resolve all with Undo", async ({browser}) => {
    const {page} = fixture;
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Earlier report"), idempotencyKey: "uxr041-publish-earlier", name: "Earlier report",
    });
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Critique report"), idempotencyKey: "uxr041-publish-b", name: "Critique report",
    })).body;
    await Promise.all(["First point", "Second point"].map((body) =>
      createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr041-${body}`})));
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    const inspector = page.locator('.as-comments[data-board-mode="true"]');
    await expect(inspector).toBeVisible();
    const footer = inspector.locator(".as-comments__board-gate");

    // Mode group: Reading and Annotate only, and pressed reflects the mode.
    const modes = page.getByRole("group", {name: "Review mode"}).getByRole("button");
    await expect(modes).toHaveText(["Reading", "Annotate"]);
    await expect(modes.nth(0)).toHaveAttribute("aria-pressed", "false");
    await expect(modes.nth(1)).toHaveAttribute("aria-pressed", "true");
    // One version: Compare is not offered at all.
    await expect(page.getByRole("button", {name: "Compare", exact: true})).toHaveCount(0);

    // No agent: the title bar's send position is Connect agent, to the MCP
    // settings, and the agent row no longer repeats it (UXR-043); nothing to send is shown.
    const connect = titlebar(page).getByRole("link", {name: "Connect agent", exact: true});
    await expect(connect).toBeVisible();
    await expect(connect).toHaveAttribute("href", "/review/settings/mcp");
    await expect(inspector.locator(".as-comments__agents").getByRole("link")).toHaveCount(0);
    await expect(visibleSendButtons(page)).toHaveCount(0);
    // Shortened to fit one line in a 360px rail since UXR-048.
    await expect(footer.getByRole("status")).toHaveText("No agent connected");
    await expect(inspector.locator(".as-comments__presence-dot")).toHaveCount(0);
    await expect(inspector.locator(".as-comment-card header strong").first()).toHaveText("Local");

    // Board view position is one segmented choice; widths read without a middle dot.
    const view = page.getByRole("group", {name: "Document position"});
    await expect(view.getByRole("button")).toHaveText(["Centered", "Free view"]);
    // The width menu replaced the select (UXR-042); its options read the same
    // (a width wider than the sheet's room adds a note under its label).
    await page.getByRole("button", {name: "Document width", exact: true}).click();
    await expect(page.getByRole("dialog", {name: "Document width"}).locator(".as-board-menu__label")).toHaveText(["Narrow 560px", "Original 780px", "Wide 1280px"]);
    await page.keyboard.press("Escape");

    // Catalog stepping beside the catalog, with its shortcuts in the tooltip.
    const stepper = titlebar(page).getByRole("group", {name: "Step through the catalog"});
    const position = stepper.getByRole("status");
    const heading = page.getByRole("heading", {level: 1});
    await expect(heading).toHaveText("Critique report");
    await expect(position).toHaveText("1/2");
    const previous = stepper.getByRole("button", {name: "Previous artifact"});
    const next = stepper.getByRole("button", {name: "Next artifact"});
    await expect(previous).toBeDisabled();
    // The shortcut hint is a tooltip that keyboard focus opens too (ARTSV-59.2).
    const tooltip = page.locator('[data-slot="tooltip"]');
    await next.focus();
    await expect(tooltip).toHaveText("Next artifact (→ or J)");
    await next.click();
    await expect(heading).toHaveText("Earlier report");
    await expect(position).toHaveText("2/2");
    await previous.hover();
    await expect(tooltip).toHaveText("Previous artifact (← or K)");
    await expect(next).toBeDisabled();
    await page.locator(".as-preview-panel").focus();
    await page.keyboard.press("k");
    await expect(heading).toHaveText("Critique report");
    await expect(position).toHaveText("1/2");

    // A connected agent turns the position back into Send to agent.
    await connectAgent(fixture, "Critique reviewer");
    await page.reload();
    await expect(inspector).toBeVisible();
    await expect(titlebar(page).getByRole("button", {name: "Send to Critique reviewer", exact: true})).toBeVisible();
    await expect(titlebar(page).getByRole("link", {name: "Connect agent"})).toHaveCount(0);
    await expect(footer.getByRole("status")).toHaveText("Open comments are ready to dispatch to an agent");

    // Resolve all leaves an Undo that reopens exactly what it resolved.
    await expect(statusCount(page, "Open")).toHaveText("2");
    await footer.getByRole("button", {name: "Resolve all open comments"}).click();
    const notice = page.locator(".as-toast--resolve-all");
    await expect(notice).toContainText("Resolved 2 comments.");
    await expectStatusCount(page, "Open", 0);
    await expect(statusCount(page, "Resolved")).toHaveText("2");
    await expect(footer.getByRole("status")).toHaveText("No comments to dispatch to an agent");
    await notice.getByRole("button", {name: "Undo"}).click();
    await expect(notice).toContainText("Reopened 2 comments.");
    await expect(statusCount(page, "Open")).toHaveText("2");
    await expectStatusCount(page, "Resolved", 0);

    // Traditional Chinese: same states and words, with 本機 for the local token.
    const zhContext = await browser.newContext({viewport: {width: 1440, height: 960}});
    await zhContext.addCookies(await fixture.context.cookies());
    await zhContext.addInitScript(() => {
      if (window.top !== window) return;
      localStorage.setItem("artifact-review-locale", "zh-TW");
      localStorage.setItem("artifact-review-mode", "annotate");
    });
    const zh = await zhContext.newPage();
    await zh.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    const zhInspector = zh.locator('.as-comments[data-board-mode="true"]');
    await expect(zh.getByRole("group", {name: "審閱模式"}).getByRole("button")).toHaveText(["閱讀", "標註"]);
    await expect(zhInspector.locator(".as-comments__board-gate").getByRole("status")).toHaveText("有未解決的留言可以交給 Agent");
    await expect(zhInspector.locator(".as-comment-card header strong").first()).toHaveText("本機");
    await expect(zh.getByRole("group", {name: "文件位置"}).getByRole("button")).toHaveText(["置中", "自由視角"]);
    await zh.getByRole("button", {name: "文件寬度", exact: true}).click();
    await expect(zh.getByRole("dialog", {name: "文件寬度"}).locator(".as-board-menu__label")).toHaveText(["窄版寬度 560px", "原始寬度 780px", "寬版寬度 1280px"]);
    await zh.keyboard.press("Escape");
    await zh.locator(".as-titlebar").getByRole("group", {name: "切換 Artifact"}).getByRole("button", {name: "下一個 Artifact"}).hover();
    await expect(zh.locator('[data-slot="tooltip"]')).toHaveText("下一個 Artifact（→ 或 J）");
    await zhContext.close();
  });

  test("UXR-041-F: narrow status card shows every count it has, hidden counts move to Comments, a disabled send says why, and a partial Resolve all says what failed", async () => {
    const {page} = fixture;
    const published = (await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: content("Narrow report"), idempotencyKey: "uxr041-publish-f", name: "Narrow report",
    })).body;
    const threads = await Promise.all(["Keep me", "Fail me"].map((body) =>
      createThreadOverApi(fixture, {artifactId: published.artifact.id, versionId: published.version.id, body, idempotencyKey: `uxr041-f-${body}`})));
    const failing = threads[1];
    if (failing === undefined) throw new Error("missing seeded thread");
    await page.setViewportSize({width: 700, height: 900});
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();

    // Every count the card draws (All and the statuses that hold a comment, here
    // Open, UXR-043) sits inside the status card's box with nothing to scroll.
    // Since UXR-046 the narrow status rows drop from a trigger in the board controls.
    await page.locator(".as-board-status__trigger").click();
    const card = page.locator(".as-board-status");
    await expect(card).toBeVisible();
    await expect(statusCount(page, "Open")).toHaveText("2");
    const fits = await card.evaluate((list) => {
      const box = list.getBoundingClientRect();
      const counts = [...list.querySelectorAll(".as-board-status__count")].map((count) => count.getBoundingClientRect());
      return {
        counts: counts.length,
        inside: counts.every((count) => count.width > 0 && count.top >= box.top - 1 && count.bottom <= box.bottom + 1 && count.left >= box.left - 1 && count.right <= box.right + 1),
        scrolls: list.scrollHeight > list.clientHeight + 1 || list.scrollWidth > list.clientWidth + 1,
      };
    });
    expect(fits).toEqual({counts: 2, inside: true, scrolls: false});
    await Promise.all(["All", "Open"].map((label) => expect(statusCount(page, label)).toBeInViewport()));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press("Escape");

    // The Comments button counts in Annotate as in Reading, whether or not
    // the status card shows (round 4, S3).
    const commentsCount = titlebar(page).getByRole("button", {name: /^Comments/u}).locator(".as-bar-button__count");
    await expect(commentsCount).toHaveText("2");
    const controls = page.getByRole("group", {name: "Board view"});
    await controls.getByRole("button", {name: "Expand context", exact: true}).click();
    await expect(page.locator(".as-board-cards")).toBeHidden();
    await expect(commentsCount).toHaveText("2");
    await controls.getByRole("button", {name: "Collapse context", exact: true}).click();
    await expect(commentsCount).toHaveText("2");

    // A closed or reopened status card leaves the Comments count alone. The narrow trigger
    // has no close of its own since UXR-046, so the card closes on a wide screen.
    await page.setViewportSize({width: 1440, height: 960});
    await page.getByRole("button", {name: "Close Comment status"}).click();
    await expect(commentsCount).toHaveText("2");
    await page.locator(".as-board-cards").getByRole("button", {name: "Comment status", exact: true}).click();
    await expect(commentsCount).toHaveText("2");

    // A partial Resolve all says how many did not change and keeps them open.
    await page.route(`**/api/v1/artifacts/*/comments/${failing.id}?*`, async (route) => {
      if (route.request().method() === "PATCH") await route.fulfill({status: 503, contentType: "application/json", body: JSON.stringify({error: {code: "UNAVAILABLE", message: "Unavailable"}})});
      else await route.fallback();
    });
    const footer = page.locator(".as-comments__board-gate");
    await footer.getByRole("button", {name: "Resolve all open comments"}).click();
    await expect(page.locator(".as-toast--resolve-all")).toContainText("Resolved 1; 1 could not be resolved. Try again.");
    await expect(statusCount(page, "Open")).toHaveText("1");
    await expect(statusCount(page, "Resolved")).toHaveText("1");
    await page.unroute(`**/api/v1/artifacts/*/comments/${failing.id}?*`);

    // With an agent connected and nothing left to send, the disabled send says why.
    await footer.getByRole("button", {name: "Resolve all open comments"}).click();
    await expectStatusCount(page, "Open", 0);
    await connectAgent(fixture, "Narrow reviewer");
    await page.reload();
    const send = titlebar(page).getByRole("button", {name: "Send to Narrow reviewer", exact: true});
    await expect(send).toBeDisabled();
    await expect(send).toHaveAttribute("title", "Nothing open to send.");
    await expect(send).toHaveAccessibleDescription("Nothing open to send.");
    await expect(titlebar(page).getByRole("button", {name: "Choose agent or send with a note"})).toHaveAccessibleDescription("Nothing open to send.");
    await expect(page.locator(".as-comments__board-gate").getByRole("status")).toHaveText("No comments to dispatch to an agent");

    // Compare appears by the version once there are two, outside the mode group.
    await publishVersion(fixture.server, fixture.installation, {artifactId: published.artifact.id, content: content("Narrow report").replace("Body", "Revised"), expectedCurrentVersionId: published.version.id, idempotencyKey: "uxr041-version-2"});
    await page.reload();
    await expect(page.getByRole("group", {name: "Review mode"}).getByRole("button")).toHaveText(["Reading", "Annotate"]);
    const compare = titlebar(page).getByRole("button", {name: "Compare", exact: true});
    await expect(compare).toBeVisible();
    // Compare comes last in the left group, after the version chip and Info
    // and before the spacer, so nothing before it moves with the mode.
    const between = await page.evaluate(() => {
      const items = [...document.querySelectorAll(".as-titlebar > *")];
      const version = items.findIndex((item) => item.classList.contains("as-version-trigger"));
      const compareAt = items.findIndex((item) => item.classList.contains("as-compare-trigger"));
      return {between: items.slice(version + 1, compareAt).map((item) => item.className), version, compareAt, next: items[compareAt + 1]?.className ?? ""};
    });
    expect(between.version).toBeGreaterThanOrEqual(0);
    expect(between.compareAt).toBeGreaterThan(between.version);
    expect(between.between.every((name) => name.includes("as-info-trigger"))).toBe(true);
    expect(between.next).toContain("as-titlebar__grow");
    await compare.click();
    await expect(page.locator("#review-version-drawer")).toBeVisible();

    // Reading keeps its own bottom-bar stepping and no title-bar stepper.
    await page.keyboard.press("Escape");
    await page.getByRole("button", {name: "Reading", exact: true}).click();
    await expect(page.locator(".as-bottombar")).toBeVisible();
    await expect(titlebar(page).getByRole("group", {name: "Step through the catalog"})).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Compare", exact: true})).toHaveCount(0);
  });
});
