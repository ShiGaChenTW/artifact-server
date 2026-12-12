import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Page} from "@playwright/test";
import {z} from "zod";

import {publishNew, type PublishResponse} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {
  englishContext, localLogin, openDrawer, openVersionTab, startBrowserFixture, stopBrowserFixture, type BrowserFixture,
} from "./browser-fixture.js";

/*
 * ARV-008 Review's part (archive-spec.md section 10, section 4.3): an archived
 * file opens read-only under a banner. Annotate, the comment composer, rename,
 * move, tags, the description and Send to Agent are not offered; Move to Trash
 * stays. Unarchive sits on the banner for someone who may manage the file and
 * returns the ordinary Review. Without the archive capability nothing about
 * archiving appears.
 */

const artifactSchema = z.object({artifact: z.object({archive: z.unknown().optional()}).loose()}).loose();

/** Where screenshots go when a run asks for them; tests never depend on it. */
const screenshotDirectory = process.env["ARV_008_SCREENSHOT_DIR"];

async function capture(page: Page, name: string): Promise<void> {
  if (screenshotDirectory === undefined || screenshotDirectory === "") return;
  await page.screenshot({path: `${screenshotDirectory}/${name}.png`});
}

async function publish(fixture: BrowserFixture, name: string, key: string): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1><p>Quarter totals.</p></html>`,
    idempotencyKey: `${key}-0123456789`,
    name,
    projectId: "prj_default",
  })).body;
}

async function archive(fixture: BrowserFixture, published: PublishResponse, key: string): Promise<void> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/artifacts/${published.artifact.id}/archive`, {
    body: JSON.stringify({projectId: "prj_default", expectedCurrentVersionId: published.version.id}),
    headers: apiHeaders(fixture.installation, `key-0123456789-${key}`),
    method: "POST",
  });
  expect(response.status).toBe(200);
}

async function archivedOnServer(fixture: BrowserFixture, published: PublishResponse): Promise<boolean> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/artifacts/${published.artifact.id}?projectId=prj_default`, {
    headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-read"),
  });
  expect(response.status).toBe(200);
  const {archive: mark} = artifactSchema.parse(await response.json()).artifact;
  return mark !== undefined && mark !== null;
}

async function openReview(page: Page, published: PublishResponse, heading: string): Promise<void> {
  const url = new URL(published.links.review);
  url.searchParams.delete("view");
  await page.goto(url.href);
  await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
    .getByRole("heading", {name: heading})).toBeVisible();
}

/** Axe reads blended colors, so it runs once entrance and theme transitions finish. */
async function accessibilityViolations(page: Page, include: string) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  return (await new AxeBuilder({page}).include(include).withTags(["wcag2a", "wcag2aa"]).analyze()).violations;
}

/** Review shows the ordinary actions of a file someone may change. */
async function expectOrdinaryReview(page: Page): Promise<void> {
  await expect(page.locator(".as-archive-banner")).toHaveCount(0);
  await expect(page.getByRole("group", {name: /Review mode/u}).or(page.locator(".as-titlebar .as-segmented"))).toBeVisible();
  // The send position is Send to agent, or Connect agent while no agent is registered.
  await expect(page.locator(".as-titlebar .as-bar-button--accent")).toBeVisible();
}

test.describe("ARV-008 Review's read-only archived file", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
  });
  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("ARV-008-B (Review part): an archived file reads under a banner with no annotate, comment, rename, move, tag, description or Send to Agent action, keeps Move to Trash, and Unarchive returns the ordinary Review in both languages, both themes and at 390 pixels", async ({browser}) => {
    const {page} = fixture;
    const report = await publish(fixture, "Quarterly report", "arv-008-report");
    await archive(fixture, report, "arv-008-report-archive");
    await openReview(page, report, "Quarterly report");

    const banner = page.locator(".as-archive-banner");
    await expect(banner).toHaveAccessibleName("Archived file");
    await expect(banner).toContainText("This file is archived and can only be read.");
    await expect(banner.getByRole("button", {name: "Unarchive", exact: true})).toBeVisible();
    await expect(page.locator(".as-titlebar .as-segmented")).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Send to agent", exact: true})).toHaveCount(0);
    await expect(page.locator(".as-app")).toHaveAttribute("data-review-mode", "reading");

    // Comments read only: no composer, no Send all, the read-only note instead.
    await openDrawer(page, "comments");
    const comments = page.locator("#review-comments-drawer");
    await expect(comments.getByText("Comments are read-only for this account, an archived file or an archived project.")).toBeVisible();
    await expect(comments.locator("textarea")).toHaveCount(0);
    await expect(comments.getByRole("button", {name: /Send all/u})).toHaveCount(0);
    await expect(comments.getByRole("button", {name: "Switch to Annotate"})).toHaveCount(0);

    // Details: no rename, move or tag edit; Move to Trash stays (archive-spec.md section 4.3, Q1).
    await openVersionTab(page, "Details");
    const details = page.locator("#review-version-drawer");
    await expect(details.getByRole("button", {name: "Rename", exact: true})).toHaveCount(0);
    await expect(details.getByRole("button", {name: "Move…", exact: true})).toHaveCount(0);
    await expect(details.getByRole("button", {name: "Edit tags", exact: true})).toHaveCount(0);
    await expect(details.getByRole("button", {name: "Move to Trash", exact: true})).toBeVisible();

    // The information panel shows the description without any way to write it.
    await page.locator(".as-titlebar .as-info-trigger").click();
    const info = page.locator("#review-version-drawer");
    await expect(info.getByText("No description yet", {exact: true})).toBeVisible();
    await expect(info.getByRole("button", {name: "Write it yourself", exact: true})).toHaveCount(0);
    await expect(info.getByRole("button", {name: "Ask an agent to describe", exact: true})).toHaveCount(0);
    await page.locator(".as-titlebar .as-info-trigger").click();

    // The command palette offers neither Annotate nor Send to Agent.
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog");
    await expect(palette.getByText("Switch to Annotate", {exact: true})).toHaveCount(0);
    await expect(palette.getByText(/send/iu)).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Escape does not switch an archived file into Annotate.
    await page.locator("#review-preview").focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(".as-app")).toHaveAttribute("data-review-mode", "reading");

    // Full screen keeps the banner and drops the annotate toggle.
    await page.keyboard.press("f");
    await expect(page.locator(".as-app")).toHaveAttribute("data-focus-mode", "true");
    await expect(banner).toBeVisible();
    await expect(page.locator(".as-focus-controls").getByRole("button", {name: /^(?:Reading|Annotate)$/u})).toHaveCount(0);
    await page.keyboard.press("f");
    await expect(page.locator(".as-app")).toHaveAttribute("data-focus-mode", "false");

    expect(await accessibilityViolations(page, ".as-archive-banner")).toEqual([]);

    // Traditional Chinese, both themes, at 1440 and 390 pixels.
    for (const theme of ["dawn", "moon"] as const) {
      for (const width of [1440, 390]) {
        // eslint-disable-next-line no-await-in-loop
        const context = await browser.newContext({viewport: {height: 900, width}});
        try {
          // eslint-disable-next-line no-await-in-loop
          await context.addCookies(await fixture.context.cookies());
          // eslint-disable-next-line no-await-in-loop
          await context.addInitScript((value) => window.localStorage.setItem("artifact-review-theme", value), theme);
          // eslint-disable-next-line no-await-in-loop
          const zh = await context.newPage();
          // eslint-disable-next-line no-await-in-loop
          await openReview(zh, report, "Quarterly report");
          const zhBanner = zh.locator(".as-archive-banner");
          // eslint-disable-next-line no-await-in-loop
          await expect(zhBanner).toHaveAccessibleName("已歸檔檔案");
          // eslint-disable-next-line no-await-in-loop
          await expect(zhBanner).toContainText("這個檔案已歸檔，只能閱讀。");
          // eslint-disable-next-line no-await-in-loop
          await expect(zhBanner.getByRole("button", {name: "解除歸檔", exact: true})).toBeVisible();
          // eslint-disable-next-line no-await-in-loop
          await expect(zh.getByRole("button", {name: "交給 Agent", exact: true})).toHaveCount(0);
          // eslint-disable-next-line no-await-in-loop
          expect(await zh.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
          // eslint-disable-next-line no-await-in-loop
          expect(await zhBanner.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
          // eslint-disable-next-line no-await-in-loop
          expect(await accessibilityViolations(zh, ".as-archive-banner")).toEqual([]);
          // eslint-disable-next-line no-await-in-loop
          await capture(zh, `review-archived-zh-${theme === "dawn" ? "light" : "dark"}-${width}`);
        } finally {
          // eslint-disable-next-line no-await-in-loop
          await context.close();
        }
      }
    }

    // Unarchive returns the ordinary Review, here and on the server.
    await banner.getByRole("button", {name: "Unarchive", exact: true}).click();
    await expect(banner).toHaveCount(0);
    await expectOrdinaryReview(page);
    expect(await archivedOnServer(fixture, report)).toBe(false);
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(page.locator(".as-app")).toHaveAttribute("data-review-mode", "annotate");
    await page.reload();
    await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
      .getByRole("heading", {name: "Quarterly report"})).toBeVisible();
    await expect(page.locator(".as-archive-banner")).toHaveCount(0);
  });

  test("ARV-008-F (Review part): a reader who may not manage sees the banner without Unarchive, a refused unarchive says why and stays read-only, and without the archive capability no archive interface appears", async ({browser}) => {
    const {page} = fixture;
    const report = await publish(fixture, "Quarterly report", "arv-008-f-report");
    await archive(fixture, report, "arv-008-f-report-archive");

    // A refused unarchive keeps the banner and says why in plain words.
    await page.route("**/api/v1/artifacts/*/unarchive*", (route) => route.fulfill({
      status: 409,
      json: {error: {code: "FOLDER_ARCHIVED", message: "The folder is archived."}},
    }));
    await openReview(page, report, "Quarterly report");
    const banner = page.locator(".as-archive-banner");
    await banner.getByRole("button", {name: "Unarchive", exact: true}).click();
    await expect(banner.getByRole("alert")).toHaveText("It sits in an archived folder. Unarchive the folder first.");
    await expect(banner).toBeVisible();
    await expect(page.getByRole("button", {name: "Send to agent", exact: true})).toHaveCount(0);
    await page.unroute("**/api/v1/artifacts/*/unarchive*");
    expect(await archivedOnServer(fixture, report)).toBe(true);

    // A reader without artifact management reads the banner but cannot unarchive.
    const reader = await englishContext(browser, {viewport: {height: 900, width: 1440}});
    try {
      await reader.addCookies(await fixture.context.cookies());
      await reader.route("**/api/v1/session", async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({response});
          return;
        }
        const body = z.object({principal: z.object({}).loose()}).loose().parse(await response.json());
        await route.fulfill({response, json: {...body, principal: {...body.principal, kind: "service", capabilities: ["artifact:read"]}}});
      });
      const readerPage = await reader.newPage();
      await openReview(readerPage, report, "Quarterly report");
      const readerBanner = readerPage.locator(".as-archive-banner");
      await expect(readerBanner).toContainText("This file is archived and can only be read.");
      await expect(readerBanner.getByRole("button")).toHaveCount(0);
    } finally {
      await reader.close();
    }

    // Without the archive capability, no banner and no archive interface appear.
    const plain = await englishContext(browser, {viewport: {height: 900, width: 1440}});
    try {
      await plain.addCookies(await fixture.context.cookies());
      await plain.route("**/api/v1/session", async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({response});
          return;
        }
        const body = z.object({capabilities: z.object({}).loose()}).loose().parse(await response.json());
        await route.fulfill({response, json: {...body, capabilities: {...body.capabilities, archive: false}}});
      });
      const plainPage = await plain.newPage();
      await openReview(plainPage, report, "Quarterly report");
      await expectOrdinaryReview(plainPage);
      await expect(plainPage.getByText(/archiv/iu)).toHaveCount(0);
    } finally {
      await plain.close();
    }

    // At 390 pixels the banner wraps inside the page.
    await page.setViewportSize({height: 844, width: 390});
    await expect(banner).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
