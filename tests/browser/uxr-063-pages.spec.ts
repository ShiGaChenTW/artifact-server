import {expect, test, type Locator, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * UXR-063 design critique round 4, the pages outside Review and the top bar:
 * one name for what needs you (S7), Home's thread rows (S8), a top bar that
 * does not move (S9, S10), quiet zeros (S12, S17), one copy style in Share
 * (S16), and hit areas (T3–T7).
 */

async function seed(fixture: BrowserFixture) {
  const published = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: "<!doctype html><title>Plan</title><h1>Plan</h1><h2>Risks</h2><p>Budget risk is high.</p>",
    idempotencyKey: "uxr-061-pages-publish",
    name: "Launch plan",
  });
  const {artifact, version} = published.body;
  await createThreadOverApi(fixture, {
    anchor: {
      htmlAnchor: null,
      originalText: "Budget risk is high.",
      textContext: {heading: "Risks", offset: 40, prefix: "Risks ", suffix: ""},
    },
    artifactId: artifact.id,
    body: "Name the budget owner.",
    idempotencyKey: "uxr-061-pages-thread-passage",
    versionId: version.id,
  });
  await createThreadOverApi(fixture, {
    artifactId: artifact.id,
    body: "Whole plan reads well.",
    idempotencyKey: "uxr-061-pages-thread-page",
    versionId: version.id,
  });
  return published.body;
}

async function navX(page: Page): Promise<number> {
  return (await page.locator(".as-topbar__nav").boundingBox())?.x ?? -1;
}

async function heights(controls: Locator): Promise<readonly number[]> {
  return controls.evaluateAll((elements) => elements.flatMap((element) => {
    const box = element.getBoundingClientRect();
    // The layout height, so an opening menu's scale animation does not shrink the reading.
    const height = element instanceof HTMLElement ? element.offsetHeight : box.height;
    return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden" ? [height] : [];
  }));
}

test.describe("UXR-063 pages and top bar (design critique round 4)", () => {
  test("UXR-063-B: Home names each thread's place and passage, zeros read quietly, the projects status says Open threads, and the top bar holds still", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1280}});
    try {
      await localLogin(fixture);
      await seed(fixture);
      const {page, server} = fixture;

      // S8: a thread row has its place line and its passage apart from the comment.
      await page.goto(`${server.baseUrl}/review/dashboard`);
      const attention = page.getByRole("region", {name: "Needs you"});
      const rows = attention.locator('.as-attention__group li[data-thread=""]');
      await expect(rows).toHaveCount(2);
      const passageRow = rows.filter({hasText: "Name the budget owner."});
      await expect(passageRow.locator(".as-attention__comment")).toHaveText("Name the budget owner.");
      await expect(passageRow.locator(".as-attention__place")).toContainText("Passage 1");
      await expect(passageRow.locator(".as-attention__place")).toContainText("Risks");
      await expect(passageRow.locator(".as-attention__place time")).toHaveText(/20\d\d/u);
      await expect(passageRow.locator(".as-attention__passage")).toContainText("Commented passage");
      await expect(passageRow.locator(".as-attention__passage q")).toHaveText("Budget risk is high.");
      // The comment and the passage look different: the passage sits on a tint.
      const passageBackground = await passageRow.locator(".as-attention__passage").evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(passageBackground).not.toBe("rgba(0, 0, 0, 0)");
      const pageRow = rows.filter({hasText: "Whole plan reads well."});
      await expect(pageRow.locator(".as-attention__place")).toContainText("Whole version");
      await expect(pageRow.locator(".as-attention__passage")).toHaveCount(0);
      // Each row is still one link.
      await expect(passageRow.getByRole("link")).toHaveCount(1);

      // S17: dispatches are counted once on Home, and a zero reads as a dash.
      const dispatches = page.getByRole("region", {name: "Readings"}).locator(".as-readings__cell")
        .filter({has: page.locator("dt").getByText("Dispatches", {exact: true})}).locator(".as-stat__value");
      await expect(dispatches).toHaveText("—");
      await expect(page.locator(".as-review-progress__dispatches")).toHaveCount(0);
      await expect(page.locator(".as-review-progress__counts")).not.toContainText("Sent to an agent");

      // S9: the area links stay at one x on Home, Projects, the settings list, MCP settings and one project's settings.
      const homeX = await navX(page);
      expect(homeX).toBeGreaterThan(0);
      await page.goto(`${server.baseUrl}/review/projects`);
      await expect(page.locator(".as-projects__status").first()).toBeVisible();
      expect(await navX(page)).toBe(homeX);
      // S7: the projects status word is Open threads, not Needs attention.
      await expect(page.locator(".as-projects__status")).toHaveText(["Open threads"]);
      await expect(page.locator(".as-projects__status")).not.toHaveText(["Needs attention"]);
      // S12: a zero that is not a link is a dash; Needs you stays a link with its number.
      const figure = (label: string) => page.locator('dl[aria-label="Status"] > div')
        .filter({has: page.getByRole("term").filter({hasText: new RegExp(`^${label}$`, "u")})}).getByRole("definition");
      await expect(figure("Failed dispatches")).toHaveText("—");
      await expect(figure("Open threads")).toHaveText("2");

      await page.goto(`${server.baseUrl}/review/settings/mcp`);
      await expect(page.getByRole("heading", {level: 2, name: "Connect agents with MCP"})).toBeVisible();
      expect(await navX(page)).toBe(homeX);

      // S10: one project's settings take the project from the address, so the top bar offers no selector.
      await page.goto(`${server.baseUrl}/review/settings/projects/prj_default`);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.locator(".as-topbar").getByRole("combobox", {name: "Project"})).toHaveCount(0);
      expect(await navX(page)).toBe(homeX);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-063-F: the Share dialog's copy buttons match, inline links reach 24px, and a touch phone gets 44px project rows and settings controls", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1280}});
    try {
      await localLogin(fixture);
      const {artifact} = await seed(fixture);
      const {page, server} = fixture;

      // S16: every copy button in Share has the same border, radius and height.
      await page.goto(`${server.baseUrl}/review?${new URLSearchParams({artifact: artifact.id, project: "prj_default"})}`);
      await page.getByRole("button", {name: "Share", exact: true}).first().click();
      const share = page.getByRole("dialog");
      await expect(share.getByRole("button", {name: "Copy Review link"})).toBeVisible();
      await share.locator(".as-share-secondary summary").click();
      const styles = await share.locator(".as-copy-button:visible").evaluateAll((buttons) => buttons.map((button) => {
        const style = getComputedStyle(button);
        return `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderRadius} ${style.backgroundColor} ${Math.round(button.getBoundingClientRect().height)}`;
      }));
      expect(styles.length).toBeGreaterThanOrEqual(3);
      expect([...new Set(styles)]).toEqual([styles[0]]);
      await page.keyboard.press("Escape");

      // T3/T4: an inline link in running text reaches 24px without moving the text.
      await page.goto(`${server.baseUrl}/review/settings/mcp`);
      const inline = page.locator(".as-settings p a").first();
      if (await inline.count() > 0) {
        expect((await inline.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(24);
      }

      const phone = await browser.newContext({hasTouch: true, isMobile: true, locale: "en-US", viewport: {height: 844, width: 390}});
      try {
        await phone.addCookies(await fixture.context.cookies());
        const touch = await phone.newPage();
        await touch.addInitScript(() => window.localStorage.setItem("artifact-server-locale", "en"));
        // T5: the top bar's project menu lists 44px rows at 390 pixels.
        await touch.goto(`${server.baseUrl}/review?project=prj_default`);
        await touch.locator(".as-project-trigger").click();
        const options = touch.locator(".as-project-option, .as-project-action");
        await expect(options.first()).toBeVisible();
        expect(Math.min(...await heights(options))).toBeGreaterThanOrEqual(44);
        await touch.keyboard.press("Escape");

        // T7: settings buttons and table links are 44px on a touch phone.
        await touch.goto(`${server.baseUrl}/review/settings/projects`);
        const settingsControls = touch.locator('.as-settings main [data-slot="button"], .as-settings main [data-slot="button-link"], .as-settings main td a');
        await expect(settingsControls.first()).toBeVisible();
        expect(Math.min(...await heights(settingsControls))).toBeGreaterThanOrEqual(44);
      } finally {
        await phone.close();
      }
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
