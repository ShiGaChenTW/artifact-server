import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Page} from "@playwright/test";

import {ApiClient} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {type BrowserFixture, chooseOption, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";

/** A tag longer than the tag chart's axis, which shortens it (UI-31). */
const longTag = "quarterly-finance-review-long-tag";

function primary(page: Page) {
  return page.getByRole("navigation", {name: "Primary"});
}

function topBarProject(page: Page) {
  return page.locator(".as-topbar").getByRole("combobox", {name: "Project"});
}

function fileRows(page: Page, region: string) {
  return page.getByRole("region", {name: region}).locator("tbody tr");
}

async function expectNoPageScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => {
    const scroller = document.querySelector(".as-page__scroll");
    return document.documentElement.scrollWidth <= window.innerWidth &&
      (scroller === null || scroller.scrollWidth <= scroller.clientWidth);
  })).toBe(true);
}

test.describe("UXR-024 Home and Files tabs", () => {
  let fixture: BrowserFixture;
  let alpha: string;
  let beta: string;
  let empty: string;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    const client = new ApiClient(fixture.server, fixture.installation.apiToken);
    alpha = await client.createProject("Alpha", "uxr-024-alpha");
    beta = await client.createProject("Beta", "uxr-024-beta");
    empty = await client.createProject("Empty", "uxr-024-empty");
    const publish = async (projectId: string, name: string, tags: readonly string[] = []) =>
      (await publishNew(fixture.server, fixture.installation, {
        accessSetting: "account_required",
        content: `<!doctype html><title>${name}</title><h1>${name}</h1>`,
        idempotencyKey: `uxr-024-publish-${name.replaceAll(" ", "-")}`,
        name,
        projectId,
        tags,
      })).body;
    // Published one after another, so Alpha 6 is the most recently updated.
    await publish(alpha, "Alpha 1");
    await publish(alpha, "Alpha 2");
    await publish(alpha, "Alpha 3");
    await publish(alpha, "Alpha 4");
    await publish(alpha, "Alpha 5", [longTag]);
    const latest = await publish(alpha, "Alpha 6", ["final"]);
    await client.openThread(latest, "Please check the figures.", "uxr-024-thread-alpha-6");
    await publish(beta, "Beta report");
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-024-B: Home has Activity, Overview, Storage; Files has All and Trash; Overview lists the top-bar project's latest files", async () => {
    const {page, server} = fixture;

    // Files: its own tab row, with the live-file count on All.
    await primary(page).getByRole("link", {name: "Files"}).click();
    await chooseOption(topBarProject(page), {label: "Alpha"});
    const filesSections = page.getByRole("navigation", {name: "Files sections"});
    await expect(filesSections.getByRole("link")).toHaveText(["All6", "Trash"]);
    await expect(page.getByRole("navigation", {name: "Home sections"})).toHaveCount(0);

    // Home: exactly Activity, Overview and Storage.
    await primary(page).getByRole("link", {name: "Home"}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/dashboard?project=${alpha}`);
    const homeSections = page.getByRole("navigation", {name: "Home sections"});
    await expect(homeSections.getByRole("link")).toHaveText(["Activity", "Overview", "Storage"]);
    await expect(page.getByRole("navigation", {name: "Files sections"})).toHaveCount(0);

    // Overview: the readings, then the project's five latest live files.
    await homeSections.getByRole("link", {name: "Overview"}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/dashboard/overview?project=${alpha}`);
    const region = page.getByRole("region", {name: "Files in Alpha"});
    await expect(region).toBeVisible();
    await expect(fileRows(page, "Files in Alpha").locator("td:first-child")).toHaveText([
      "Alpha 6", "Alpha 5", "Alpha 4", "Alpha 3", "Alpha 2",
    ]);
    await expect(region.getByRole("columnheader")).toHaveText([
      "Name", "Version", "Kind", "Tags", "Comments", "Size", "Updated",
    ]);
    await expect(fileRows(page, "Files in Alpha").first().getByRole("cell")).toHaveText([
      "Alpha 6", "v1", "HTML", "final", "1", /B$/u, /\d{4}.*\d:\d{2}/u,
    ]);
    // The columns read as on Files: tags as chips, the absolute time with the
    // full moment on hover; relative times stay in the activity trail.
    const latestRow = fileRows(page, "Files in Alpha").first();
    await expect(latestRow.locator(".as-files-tag")).toHaveText(["final"]);
    await expect(latestRow.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/u);
    await expect(latestRow.locator("time")).toHaveAttribute("title", /\d{4}.*\d:\d{2}:\d{2}/u);
    // A long tag is shortened on the chart axis, whole on hover, and never clipped.
    const longTick = page.locator(".recharts-cartesian-axis-tick-label").filter({has: page.locator("title", {hasText: longTag})});
    await expect(longTick.locator("text")).toHaveText("quarterly-finan…");
    const tickBox = await longTick.locator("text").boundingBox();
    const chartBox = await longTick.locator("xpath=ancestor::*[local-name()='svg'][1]").boundingBox();
    expect(tickBox?.x ?? -1).toBeGreaterThanOrEqual(chartBox?.x ?? Number.POSITIVE_INFINITY);
    // The per-project statistics table is gone from Home.
    await expect(page.getByRole("region", {name: "Projects"})).toHaveCount(0);
    await expect(page.locator("tr[data-project-id]")).toHaveCount(0);
    expect((await new AxeBuilder({page}).include("section[aria-labelledby='dashboard-project-files-title']")
      .withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);

    // Switching the top-bar project updates the list; All projects names each file's project.
    await chooseOption(topBarProject(page), {label: "Beta"});
    await expect(page).toHaveURL(`${server.baseUrl}/review/dashboard/overview?project=${beta}`);
    await expect(fileRows(page, "Files in Beta").locator("td:first-child")).toHaveText(["Beta report"]);
    await expect(page.getByRole("link", {name: "View the 1 file →"})).toHaveAttribute("href", `/review/files?project=${beta}`);
    await chooseOption(topBarProject(page), {label: "All projects"});
    const everywhere = page.getByRole("region", {name: "Files in all projects"});
    await expect(fileRows(page, "Files in all projects")).toHaveCount(5);
    await expect(fileRows(page, "Files in all projects").first().getByRole("cell").nth(1)).toHaveText("Beta");
    await expect(everywhere.getByRole("link", {name: "View all 7 files →"})).toHaveAttribute("href", "/review/files");

    // The view-all link opens Files for that project, and a name opens Review.
    await chooseOption(topBarProject(page), {label: "Alpha"});
    await page.getByRole("link", {name: "View all 6 files →"}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/files?project=${alpha}`);
    await expect(primary(page).getByRole("link", {name: "Files"})).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("table").getByRole("row").filter({has: page.getByRole("cell")})).toHaveCount(6);
    await page.goBack();
    await page.getByRole("region", {name: "Files in Alpha"}).getByRole("link", {name: "Alpha 6"}).click();
    await expect(page).toHaveURL(new RegExp(`/review\\?(?=.*project=${alpha})(?=.*artifact=)`, "u"));
    await expect(page.getByRole("heading", {name: "Alpha 6", exact: true})).toBeVisible();

    // Every old URL still opens its own view under the right area.
    const views = [
      {area: "Files", path: "/review/files", sections: "Files sections", tab: /^All/u},
      {area: "Files", path: "/review/files/trash", sections: "Files sections", tab: /^Trash/u},
      {area: "Home", path: "/review/dashboard", sections: "Home sections", tab: /^Activity/u},
      {area: "Home", path: "/review/dashboard/overview", sections: "Home sections", tab: /^Overview/u},
      {area: "Home", path: "/review/dashboard/storage", sections: "Home sections", tab: /^Storage/u},
    ] as const;
    for (const view of views) {
      // Each view is its own page load, visited in order.
      // eslint-disable-next-line no-await-in-loop
      await page.goto(`${server.baseUrl}${view.path}`);
      // eslint-disable-next-line no-await-in-loop
      await expect(page.getByRole("heading", {level: 1, name: view.area})).toBeVisible();
      // eslint-disable-next-line no-await-in-loop
      await expect(page.getByRole("navigation", {name: view.sections}).getByRole("link", {name: view.tab})).toHaveAttribute("aria-current", "page");
      // eslint-disable-next-line no-await-in-loop
      await expect(primary(page).getByRole("link", {name: view.area})).toHaveAttribute("aria-current", "page");
    }
  });

  test("UXR-024-F: an empty project, a failed file read, and an unknown project never show another project's files", async ({browser}) => {
    const {page, server} = fixture;

    // A project without files says so and offers no view-all link.
    await page.goto(`${server.baseUrl}/review/dashboard/overview?project=${empty}`);
    const region = page.getByRole("region", {name: "Files in Empty"});
    await expect(region.getByText("This project has no files yet.")).toBeVisible();
    await expect(region.getByRole("table")).toHaveCount(0);
    await expect(region.getByRole("link", {name: /^View/u})).toHaveCount(0);

    // A failed file read is an error with a retry, never an empty list; retrying recovers.
    await page.route("**/api/v1/files?*", (route) => route.fulfill({
      json: {error: {code: "INTERNAL_ERROR", message: "Files failed."}},
      status: 500,
    }));
    await page.goto(`${server.baseUrl}/review/dashboard/overview?project=${alpha}`);
    const alphaFiles = page.getByRole("region", {name: "Files in Alpha"});
    await expect(alphaFiles.getByRole("button", {name: "Try again"})).toBeVisible();
    await expect(alphaFiles.getByText("This project has no files yet.")).toHaveCount(0);
    await page.unrouteAll({behavior: "wait"});
    await alphaFiles.getByRole("button", {name: "Try again"}).click();
    await expect(fileRows(page, "Files in Alpha")).toHaveCount(5);

    // An unknown project shows Project not found and lists nobody's files.
    await page.goto(`${server.baseUrl}/review/dashboard/overview?project=prj_missing`);
    await expect(page.getByRole("heading", {name: "Project not found"})).toBeVisible();
    await expect(page.locator("section[aria-labelledby='dashboard-project-files-title']")).toHaveCount(0);

    // Traditional Chinese at 390 pixels: the list and its link fit without sideways scrolling.
    const phone = await browser.newContext({viewport: {height: 844, width: 390}});
    try {
      const narrow = await phone.newPage();
      await narrow.goto(server.baseUrl);
      await narrow.goto(`${server.baseUrl}/review/dashboard/overview?project=${alpha}`);
      await expect(narrow.getByRole("navigation", {name: "首頁分頁"}).getByRole("link")).toHaveText(["活動", "概況", "儲存空間"]);
      await expect(narrow.getByRole("region", {name: "Alpha 的檔案"}).locator("tbody tr")).toHaveCount(5);
      const viewAll = narrow.getByRole("link", {name: "查看全部 6 個檔案 →"});
      await viewAll.scrollIntoViewIfNeeded();
      await expect(viewAll).toBeInViewport();
      await expectNoPageScroll(narrow);
      await narrow.goto(`${server.baseUrl}/review/files/trash`);
      await expect(narrow.getByRole("navigation", {name: "檔案分頁"}).getByRole("link")).toHaveText([/^全部/u, /^垃圾桶/u]);
      await expectNoPageScroll(narrow);
    } finally {
      await phone.close();
    }
  });
  test("UXR-024-F: Storage's largest artifacts keep a long name inside the card with its size in view", async () => {
    const {page, server} = fixture;
    const longName = "a-very-long-artifact-name-for-storage-overflow-checks-with-no-spaces-at-all-v2.html";
    await publishNew(server, fixture.installation, {
      accessSetting: "account_required",
      content: `<!doctype html><title>Long</title><p>${"long ".repeat(4000)}</p>`,
      idempotencyKey: "uxr-024-publish-long-storage-name",
      name: longName,
      projectId: alpha,
    });
    for (const width of [1440, 1024, 390]) {
      // eslint-disable-next-line no-await-in-loop
      await page.setViewportSize({height: 900, width});
      // eslint-disable-next-line no-await-in-loop
      await page.goto(`${server.baseUrl}/review/dashboard/storage?project=${alpha}`);
      const panel = page.getByRole("region", {name: "Largest artifacts"});
      const row = panel.getByRole("listitem").filter({hasText: longName});
      // eslint-disable-next-line no-await-in-loop
      await expect(row).toBeVisible();
      // eslint-disable-next-line no-await-in-loop
      const geometry = await panel.evaluate((card, name) => {
        const item = [...card.querySelectorAll("li")].find((li) => li.textContent?.includes(name));
        const size = item?.lastElementChild?.getBoundingClientRect();
        const box = card.getBoundingClientRect();
        return {
          cardOverflow: card.scrollWidth - card.clientWidth,
          sizeInside: size !== undefined && size.width > 0 && size.left >= box.left && size.right <= box.right,
        };
      }, longName);
      expect(geometry.cardOverflow, `${width}px`).toBeLessThanOrEqual(0);
      expect(geometry.sizeInside, `${width}px`).toBe(true);
      // eslint-disable-next-line no-await-in-loop
      await expectNoPageScroll(page);
    }
  });
});
