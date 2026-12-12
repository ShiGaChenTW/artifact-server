import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {chooseOption, localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/** A name long enough to crowd Review's actions at 1024 and wrap on a phone. */
const longTitle = "第二季發布流程與審閱迴圈的改進提案－給產品與工程團隊的完整版本（含附錄與資料表）";

/** Every page's second row, under the top bar (ARTSV-31). */
const pageHead = ".as-page-head, .as-titlebar";

interface HeadGeometry {
  readonly firstItemX: number;
  readonly h1Count: number;
  readonly h1Font: string;
  readonly headHeight: number;
  readonly headTop: number;
  readonly pageH1Count: number;
  readonly topBarBottom: number;
}

async function measureHead(page: Page): Promise<HeadGeometry> {
  await expect(page.locator(pageHead)).toHaveCount(1);
  await expect(page.locator(pageHead).locator("h1")).toBeVisible();
  return page.evaluate((selector) => {
    const head = document.querySelector(selector);
    const topBar = document.querySelector(".as-topbar");
    const h1 = head?.querySelector("h1");
    const first = head?.firstElementChild;
    if (head === null || head === undefined || topBar === null || h1 === null || h1 === undefined || first === null || first === undefined) {
      throw new Error("The page head is missing.");
    }
    const style = getComputedStyle(h1);
    return {
      firstItemX: Math.round(first.getBoundingClientRect().x),
      h1Count: head.querySelectorAll("h1").length,
      h1Font: `${style.fontFamily} ${style.fontSize} ${style.fontWeight}`,
      headHeight: Math.round(head.getBoundingClientRect().height),
      headTop: Math.round(head.getBoundingClientRect().y),
      pageH1Count: document.querySelectorAll("h1").length,
      topBarBottom: Math.round(topBar.getBoundingClientRect().bottom),
    };
  }, pageHead);
}

test.describe("UXR-028 One page head", () => {
  let fixture: BrowserFixture;
  let longReviewPath = "";

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    const long = await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Long head</title><h1>Long head</h1>",
      idempotencyKey: "uxr-028-long-head-report",
      name: longTitle,
    });
    const reviewUrl = new URL(long.body.links.review);
    reviewUrl.searchParams.delete("view");
    longReviewPath = `${reviewUrl.pathname}${reviewUrl.search}`;
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Head report</title><h1>Head report</h1>",
      idempotencyKey: "uxr-028-head-report",
      name: "Head report",
    });
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-028-B: Review, Home, Files, Projects and Settings share one page head under the top bar", async () => {
    const {page, server} = fixture;
    await page.setViewportSize({height: 900, width: 1440});
    const pages = [
      {path: "/review", title: "Head report"},
      {path: "/review/dashboard", title: "Home"},
      {path: "/review/files", title: "Files"},
      {path: "/review/projects", title: "Projects"},
      {path: "/review/settings/mcp", title: "Settings"},
    ];
    const measured: HeadGeometry[] = [];
    for (const entry of pages) {
      // eslint-disable-next-line no-await-in-loop
      await page.goto(`${server.baseUrl}${entry.path}`);
      // eslint-disable-next-line no-await-in-loop
      await expect(page.locator(pageHead).getByRole("heading", {level: 1, name: entry.title, exact: true})).toBeVisible();
      // eslint-disable-next-line no-await-in-loop
      measured.push(await measureHead(page));
    }
    const [home] = measured.slice(1, 2);
    for (const head of measured) {
      // The head starts right under the top bar, on the 24px gutter, at Home's height, with the page's only h1 in Home's title face.
      expect(head.headTop).toBe(head.topBarBottom);
      expect(head.firstItemX).toBe(24);
      expect(Math.abs(head.headHeight - (home?.headHeight ?? 0))).toBeLessThanOrEqual(1);
      expect(head.h1Count).toBe(1);
      expect(head.pageH1Count).toBe(1);
      expect(head.h1Font).toBe(home?.h1Font);
    }

    // A long artifact name gives way at 1024 pixels: Review's head stays one row at Home's height (ARTSV-34, UI-09).
    await page.setViewportSize({height: 768, width: 1024});
    await page.goto(`${server.baseUrl}${longReviewPath}`);
    await expect(page.locator(pageHead).locator("h1")).toHaveText(longTitle);
    const crowded = await measureHead(page);
    expect(Math.abs(crowded.headHeight - (home?.headHeight ?? 0))).toBeLessThanOrEqual(1);
    // With no agent registered the send position reads Connect agent, a link.
    await expect(page.locator(pageHead).getByRole("link", {name: "Connect agent"})).toBeInViewport();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    expect(await page.locator(".as-titlebar h1").evaluate((heading) => heading.getBoundingClientRect().width)).toBeGreaterThanOrEqual(160);
    await expect(page.locator(".as-titlebar .as-version-trigger")).toBeHidden();
    await page.locator(".as-titlebar").getByRole("button", {name: "More actions"}).click();
    await expect(page.getByRole("menuitem", {name: /Version 1/u})).toBeVisible();
    await page.keyboard.press("Escape");
    await page.setViewportSize({height: 900, width: 1440});

    // Settings' tabs live in the head, like Home's and Files'; each screen's own title is a section heading under it.
    await page.goto(`${server.baseUrl}/review/settings/mcp`);
    const tabs = page.locator(pageHead).getByRole("navigation", {name: "Settings"});
    await expect(tabs.getByRole("link", {name: "MCP", exact: true})).toHaveAttribute("aria-current", "page");
    await expect(tabs.getByRole("link", {name: "MCP", exact: true})).toHaveAttribute("title", "Connect external coding agents");
    await expect(tabs.getByRole("link", {name: "WebMCP", exact: true})).toHaveAttribute("title", "Browser tools for Review");
    await expect(page.getByRole("main").getByRole("heading", {level: 2, name: "Connect agents with MCP"})).toBeVisible();
    await tabs.getByRole("link", {name: "Project settings", exact: true}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/settings/projects`);
    await expect(page.locator(pageHead).getByRole("heading", {level: 1, name: "Settings", exact: true})).toBeVisible();
    await expect(page.getByRole("main").getByRole("heading", {level: 2, name: "All projects"})).toBeVisible();
    await page.evaluate(() => window.sessionStorage.removeItem("artifact-review-return-url"));
    await page.reload();
    await chooseOption(page.locator(".as-settings__topbar").getByRole("combobox", {name: "Project"}), "prj_default");
    await expect(page).toHaveURL(`${server.baseUrl}/review/settings/projects/prj_default`);
  });

  test("UXR-028-F: at 390 pixels every page head fits without sideways scrolling and keeps its one title", async ({browser}) => {
    const {server} = fixture;
    const phone = await browser.newContext({viewport: {height: 844, width: 390}});
    try {
      const narrow = await phone.newPage();
      await narrow.goto(server.baseUrl);
      for (const path of ["/review", longReviewPath, "/review/dashboard", "/review/files", "/review/settings/projects", "/review/settings/members"]) {
        // eslint-disable-next-line no-await-in-loop
        await narrow.goto(`${server.baseUrl}${path}`);
        // eslint-disable-next-line no-await-in-loop
        const head = await measureHead(narrow);
        expect(head.headTop).toBe(head.topBarBottom);
        expect(head.pageH1Count).toBe(1);
        // eslint-disable-next-line no-await-in-loop
        await expect(narrow.locator(pageHead).locator("h1")).toBeInViewport();
        // The top bar keeps one row and Review's head two, with the name in at most two lines (ARTSV-34, UI-10, UI-11).
        expect(head.topBarBottom).toBeLessThanOrEqual(48);
        if (path === longReviewPath) expect(head.headHeight).toBeLessThanOrEqual(110);
        // eslint-disable-next-line no-await-in-loop
        expect(await narrow.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    } finally {
      await phone.close();
    }
  });
});
