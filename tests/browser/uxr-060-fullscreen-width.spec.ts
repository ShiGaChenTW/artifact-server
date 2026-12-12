import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {chooseWidth, widthReadout} from "./board-controls.js";

/*
 * UXR-060 browser proof: the width buttons act on a Markdown file, and full
 * screen keeps the chosen width and offers the send-to-agent button. Real
 * server, real pages, no mocks.
 */
const markdown = ["# Width check", "", ...Array.from({length: 24}, (_, index) => `Paragraph ${index + 1} is long enough to wrap across the whole line of the sheet, so a wider sheet shows a wider line of text.`).flatMap((line) => [line, ""])].join("\n");

async function readingWidth(page: Page): Promise<number> {
  const body = page.frameLocator("iframe.as-artifact-frame").frameLocator("iframe").locator(".markdown-body");
  await expect(body).toBeVisible();
  return body.evaluate((element) => Math.round(element.getBoundingClientRect().width));
}

test.describe("UXR-060 Markdown width and full screen", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 2400, height: 1100});
    await localLogin(fixture);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content: markdown, idempotencyKey: "uxr060-publish-markdown",
      mediaType: "text/markdown; charset=utf-8", name: "Width check", path: "readme.md",
    });
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-060-B Narrow, Original and Wide each change how wide a Markdown page reads, and full screen keeps the choice and offers send", async () => {
    const {page} = fixture;
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(widthReadout(page)).toBeVisible();

    await chooseWidth(page, 560);
    await expect.poll(() => readingWidth(page)).toBe(560);
    await chooseWidth(page, 780);
    await expect.poll(() => readingWidth(page)).toBe(780);
    await chooseWidth(page, 1280);
    await expect.poll(() => readingWidth(page)).toBe(1280);

    // Full screen: the sheet keeps the chosen 780px instead of filling the window.
    await chooseWidth(page, 780);
    await page.getByRole("button", {name: "More"}).click();
    await page.getByRole("menuitem", {name: /Full screen/}).click();
    await expect(page.locator(".as-focus-controls-dock")).toBeVisible();
    await expect.poll(() => page.locator(".as-board__sheet").evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(780);
    expect(await readingWidth(page)).toBe(780);

    // The toolbar carries the send position, as the title bar does outside full screen.
    await page.keyboard.press("ControlOrMeta+\\");
    const toolbar = page.getByRole("toolbar", {name: /./});
    await expect(toolbar).toBeVisible();
    await expect(toolbar.getByRole("button", {name: /Send|Waiting|Connect/}).or(toolbar.getByRole("link", {name: /Connect/}))).toBeVisible();
  });

  test("UXR-060-F a window narrower than the chosen width shrinks the full-screen sheet to the window with no sideways scroll", async () => {
    const {page} = fixture;
    await page.setViewportSize({width: 900, height: 900});
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default&view=focus`);
    await expect(page.locator(".as-focus-controls-dock")).toBeVisible();
    // Wide is chosen in the same browser storage the board writes.
    await page.evaluate(() => window.localStorage.setItem("artifact-server.review.board-document-width", "1280"));
    await page.reload();
    await expect.poll(() => page.locator(".as-board__sheet").evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBeLessThanOrEqual(900);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});
