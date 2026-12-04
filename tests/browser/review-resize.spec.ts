import {expect, test, type Locator, type Page} from "@playwright/test";
import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

const content = "<!doctype html><title>Resize report</title><h1>Resize report</h1><h2>Context</h2><p>Body</p>";

async function openAnnotate(fixture: BrowserFixture): Promise<void> {
  await fixture.page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(fixture.page.locator("iframe.as-artifact-frame")).toBeVisible();
  const annotate = fixture.page.getByRole("button", {name: "Annotate", exact: true});
  if (await annotate.getAttribute("aria-pressed") !== "true") await annotate.click();
  await expect(fixture.page.locator("#review-comments-drawer")).toBeVisible();
}

async function width(locator: Locator): Promise<number> {
  return locator.evaluate((node) => Math.round(node.getBoundingClientRect().width));
}

async function dragBy(page: Page, handle: Locator, dx: number): Promise<void> {
  // Hovering waits until the handle rests and is the element under the pointer,
  // so the press cannot land on a drawer that is still opening.
  await handle.hover();
  const box = await handle.boundingBox();
  if (box === null) throw new Error("The resize handle is not rendered.");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, {steps: 6});
  await page.mouse.up();
}

test.describe("Resizable Review panels", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1600, height: 1000});
    await localLogin(fixture);
    await publishNew(fixture.server, fixture.installation, {accessSetting: "account_required", content, idempotencyKey: "resize-report-0001", name: "Resize report"});
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-026-B: dragging or using the keyboard resizes the cards column and the comments drawer, and the widths survive a reload", async () => {
    const {page} = fixture;
    await openAnnotate(fixture);
    // The cards column is the board's left rail since UXR-042 (controls, then cards).
    const cards = page.locator(".as-board__rail");
    const drawer = page.locator("#review-comments-drawer");
    const cardsHandle = page.getByRole("separator", {name: "Resize board cards"});
    const commentsHandle = page.getByRole("separator", {name: "Resize comments panel"});

    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "300");
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "360");
    expect(await width(cards)).toBe(300);
    expect(await width(drawer)).toBe(360);

    // The cards are frosted glass over the stage: a translucent fill with a blur behind it.
    const glass = await page.locator(".as-board-cards section").first().evaluate((node) => {
      const style = getComputedStyle(node);
      return {background: style.backgroundColor, blur: style.backdropFilter};
    });
    expect(glass.blur).toContain("blur(");
    // A translucent colour: "color(srgb … / 0.72)", "oklab(… / 0.72)" or "rgba(…, 0.72)".
    expect(glass.background).toMatch(/(?:\/\s*|,\s*)0?\.\d+\)$/u);

    // The board surface behind the document is a faint whiteboard grid, not a flat colour.
    const surface = await page.locator(".as-board__viewport").evaluate((node) => getComputedStyle(node).backgroundImage);
    expect(surface).toContain("radial-gradient(");
    expect(surface).toContain("linear-gradient(");

    await dragBy(page, cardsHandle, 80);
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "380");
    expect(await width(cards)).toBe(380);
    await cardsHandle.focus();
    await cardsHandle.press("ArrowRight");
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "396");

    await dragBy(page, commentsHandle, -100);
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "460");
    expect(await width(drawer)).toBe(460);
    await commentsHandle.focus();
    await commentsHandle.press("ArrowLeft");
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "476");

    await page.reload();
    await expect(page.locator("#review-comments-drawer")).toBeVisible();
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "396");
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "476");
    expect(await width(cards)).toBe(396);
    expect(await width(drawer)).toBe(476);

    await commentsHandle.dblclick();
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "360");
    await cardsHandle.focus();
    await cardsHandle.press("Enter");
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "300");
  });

  test("UXR-026-F: widths stay within bounds, bad or unavailable storage falls back to the defaults, and narrow screens show no handles", async () => {
    const {page} = fixture;
    await openAnnotate(fixture);
    const cardsHandle = page.getByRole("separator", {name: "Resize board cards"});
    const commentsHandle = page.getByRole("separator", {name: "Resize comments panel"});

    await cardsHandle.focus();
    await cardsHandle.press("Home");
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "160");
    await cardsHandle.press("ArrowLeft");
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "160");
    await cardsHandle.press("End");
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "480");
    await dragBy(page, commentsHandle, -900);
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "720");
    await dragBy(page, commentsHandle, 900);
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "280");

    await page.evaluate(() => {
      window.localStorage.setItem("artifact-server.review.board-cards-width", "wide");
      window.localStorage.setItem("artifact-server.review.comments-width", "99999");
    });
    await page.reload();
    await expect(cardsHandle).toHaveAttribute("aria-valuenow", "300");
    await expect(commentsHandle).toHaveAttribute("aria-valuenow", "360");

    const blocked = await fixture.page.context().newPage();
    await blocked.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("Storage is disabled", "SecurityError");
        },
      });
    });
    await blocked.setViewportSize({width: 1600, height: 1000});
    await blocked.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    await expect(blocked.locator("iframe.as-artifact-frame")).toBeVisible();
    // Without storage the interface starts in its default language, Traditional Chinese.
    await blocked.getByRole("button", {name: "標註", exact: true}).click();
    const blockedHandle = blocked.getByRole("separator", {name: "調整留言面板寬度"});
    await expect(blockedHandle).toHaveAttribute("aria-valuenow", "360");
    await dragBy(blocked, blockedHandle, -60);
    await expect(blockedHandle).toHaveAttribute("aria-valuenow", "420");
    await blocked.close();

    await page.setViewportSize({width: 390, height: 844});
    await expect(page.getByRole("separator", {name: "Resize board cards"})).toBeHidden();
    await expect(page.getByRole("separator", {name: "Resize comments panel"})).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
