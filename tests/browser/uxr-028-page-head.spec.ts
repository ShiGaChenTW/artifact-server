import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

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

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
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
      {path: "/review/settings/projects", title: "Projects"},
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

    // Settings' tabs live in the head, like Home's and Files'; each screen's own title is a section heading under it.
    await page.goto(`${server.baseUrl}/review/settings/mcp`);
    const tabs = page.locator(pageHead).getByRole("navigation", {name: "Settings"});
    await expect(tabs.getByRole("link", {name: "MCP", exact: true})).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main").getByRole("heading", {level: 2, name: "Connect agents with MCP"})).toBeVisible();
    await tabs.getByRole("link", {name: "Projects", exact: true}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/settings/projects`);
    await expect(page.locator(pageHead).getByRole("heading", {level: 1, name: "Projects", exact: true})).toBeVisible();
    await expect(page.getByRole("main").getByRole("heading", {level: 2, name: "All projects"})).toBeVisible();
  });

  test("UXR-028-F: at 390 pixels every page head fits without sideways scrolling and keeps its one title", async ({browser}) => {
    const {server} = fixture;
    const phone = await browser.newContext({viewport: {height: 844, width: 390}});
    try {
      const narrow = await phone.newPage();
      await narrow.goto(server.baseUrl);
      for (const path of ["/review", "/review/dashboard", "/review/files", "/review/settings/projects", "/review/settings/members"]) {
        // eslint-disable-next-line no-await-in-loop
        await narrow.goto(`${server.baseUrl}${path}`);
        // eslint-disable-next-line no-await-in-loop
        const head = await measureHead(narrow);
        expect(head.headTop).toBe(head.topBarBottom);
        expect(head.pageH1Count).toBe(1);
        // eslint-disable-next-line no-await-in-loop
        await expect(narrow.locator(pageHead).locator("h1")).toBeInViewport();
        // eslint-disable-next-line no-await-in-loop
        expect(await narrow.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    } finally {
      await phone.close();
    }
  });
});
