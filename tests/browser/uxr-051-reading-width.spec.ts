import path from "node:path";

import {expect, test, type Browser, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {type BrowserFixture, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {boardZoom, chooseWidth, widthReadout} from "./board-controls.js";

/*
 * UXR-051 browser proof (ARTSV-56): the reading width. Wide lays out at
 * 1280px; under the three widths a Custom width slider takes any width from
 * 480 to 1600 on a 20px step, applied while it moves; the choice is kept in
 * this browser and survives a reload; storage that holds nonsense or refuses
 * to be read starts at Original 780px without an error; and a window
 * narrower than the chosen width shrinks the sheet to fit with no sideways
 * scroll. Everything runs against a real server and real pages, no mocks.
 */
const storageKey = "artifact-server.review.board-document-width";
const filler = "<p>Body text for the section, long enough to fill the sheet.</p>".repeat(24);
const content = `<!doctype html><title>Wide report</title><style>body{background:#fff;color:#1d2433;margin:40px}</style><h1>Wide report</h1><section><h2>Context</h2>${filler}</section>`;

// Screenshots for the pull request, written only when a directory is named.
const shotDirectory = process.env["UXR051_SHOT_DIR"];
async function shot(page: Page, name: string): Promise<void> {
  if (shotDirectory === undefined || shotDirectory === "") return;
  await page.screenshot({path: path.join(shotDirectory, `${name}.png`)});
}

interface ReviewOptions {
  readonly width: number;
  readonly height?: number;
  readonly locale?: "en" | "zh-TW";
  /** A raw value stored under the width key before every load. */
  readonly stored?: string;
  /** Make reading and writing the width key throw. */
  readonly brokenStorage?: boolean;
}

/** A signed-in Review page with its own context, recording every page and console error. */
async function reviewPage(browser: Browser, fixture: BrowserFixture, options: ReviewOptions) {
  const context = await browser.newContext({viewport: {width: options.width, height: options.height ?? 1000}});
  await context.addCookies(await fixture.context.cookies());
  await context.addInitScript((value) => {
    if (window.top !== window) return;
    localStorage.setItem("artifact-review-locale", value.locale ?? "en");
    if (value.stored !== undefined) localStorage.setItem(value.key, value.stored);
    if (value.brokenStorage === true) {
      // The page's storage, except that the width's key cannot be read or written.
      const real = window.localStorage;
      const refuse = (key: string) => {
        if (key === value.key) throw new DOMException("Storage is refused", "SecurityError");
      };
      const guarded = {
        clear: () => real.clear(),
        getItem: (key: string) => {refuse(key); return real.getItem(key);},
        key: (index: number) => real.key(index),
        get length() { return real.length; },
        removeItem: (key: string) => real.removeItem(key),
        setItem: (key: string, item: string) => {refuse(key); real.setItem(key, item);},
      };
      Object.defineProperty(window, "localStorage", {configurable: true, get: () => guarded});
    }
  }, {...options, key: storageKey});
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
  await expect(widthReadout(page)).toBeVisible();
  return {close: () => context.close(), errors, page};
}

const sheetWidth = (page: Page) => page.locator(".as-board__sheet").evaluate((element) => Math.round(element.getBoundingClientRect().width));
// The board's padding includes the width kept free for the comments drawer on a wide screen (round 3, R4 to R6).
const roomOnBoard = (page: Page) => page.locator(".as-board__viewport").evaluate((viewport) => {
  const style = getComputedStyle(viewport);
  return viewport.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
});
const widthTrigger = (page: Page) => page.locator(".as-board__controls .as-board__width-trigger");
const slider = (page: Page) => page.locator("#as-board-width-custom");

test.describe("UXR-051 reading width", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await localLogin(fixture);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required", content, idempotencyKey: "uxr051-publish-wide-report", name: "Wide report",
    });
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-051-B Wide is 1280px and a labelled slider sets any width that a reload keeps", async ({browser}) => {
    // At 1440 the cards column leaves the board less than 1280px, so Wide
    // lays out at the board's width and zooms up to its 1280px display cap.
    const desk = await reviewPage(browser, fixture, {width: 1440});
    await expect(widthReadout(desk.page)).toHaveText("Original 780px");
    await chooseWidth(desk.page, 1280);
    await expect(widthReadout(desk.page)).toHaveText("Wide 1280px");
    const room1440 = await roomOnBoard(desk.page);
    await expect.poll(() => sheetWidth(desk.page)).toBe(Math.min(1280, room1440));
    await boardZoom(desk.page, "in", 18);
    await expect.poll(() => sheetWidth(desk.page)).toBeGreaterThanOrEqual(1279);
    expect(await sheetWidth(desk.page)).toBeLessThanOrEqual(1281);
    expect(await desk.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(desk.errors).toEqual([]);
    await desk.close();

    // Where the board has room, Wide lays out at 1280px at 100%.
    // 2400 wide: the board keeps the comments drawer's width free (round 3).
    const {close, errors, page} = await reviewPage(browser, fixture, {width: 2400});
    await chooseWidth(page, 1280);
    expect(await roomOnBoard(page)).toBeGreaterThanOrEqual(1360);
    await expect.poll(() => sheetWidth(page)).toBe(1280);

    // The slider sits under the three widths with a visible label and value.
    await widthTrigger(page).click();
    const menu = page.getByRole("dialog", {name: "Document width", exact: true});
    await expect(menu.getByRole("button")).toHaveText(["Narrow 560px", "Original 780px", "Wide 1280px"]);
    const range = menu.getByRole("slider", {name: "Custom width", exact: true});
    await expect(range).toHaveAttribute("min", "480");
    await expect(range).toHaveAttribute("max", "1600");
    await expect(range).toHaveAttribute("step", "20");
    await expect(range).toHaveAttribute("aria-valuetext", "1280px");
    await expect(menu.locator(".as-board-menu__custom-value")).toHaveText("1280px");

    // Arrow keys move it 20px at a time and the sheet follows at once.
    await range.focus();
    await page.keyboard.press("ArrowRight");
    await expect(range).toHaveAttribute("aria-valuetext", "1300px");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(range).toHaveAttribute("aria-valuetext", "1360px");
    await expect(menu.locator(".as-board-menu__custom-value")).toHaveText("1360px");
    await expect(menu.getByRole("button", {pressed: true})).toHaveCount(0);
    await expect(widthReadout(page)).toHaveText("Custom width 1360px");
    await expect.poll(() => sheetWidth(page)).toBe(1360);

    // A custom width that lands on a preset is that preset.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(menu.getByRole("button", {name: "Wide 1280px", exact: true})).toHaveAttribute("aria-pressed", "true");
    await expect(widthReadout(page)).toHaveText("Wide 1280px");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(widthReadout(page)).toHaveText("Custom width 1360px");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    // A reload keeps the custom width.
    await page.reload();
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await expect(widthReadout(page)).toHaveText("Custom width 1360px");
    await expect.poll(() => sheetWidth(page)).toBe(1360);
    expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe("1360");
    expect(errors).toEqual([]);
    await close();

    // The label reads in Traditional Chinese too.
    const zh = await reviewPage(browser, fixture, {width: 1440, locale: "zh-TW", stored: "1360"});
    await expect(widthReadout(zh.page)).toHaveText("自訂寬度 1360px");
    await widthTrigger(zh.page).click();
    const zhRange = zh.page.getByRole("dialog", {name: "文件寬度", exact: true}).getByRole("slider", {name: "自訂寬度", exact: true});
    await expect(zhRange).toHaveAttribute("aria-valuetext", "1360px");
    await expect(zh.page.getByRole("dialog", {name: "文件寬度", exact: true}).locator(".as-board-menu__label")).toHaveText(["窄版寬度 560px", "原始寬度 780px", "寬版寬度 1280px"]);
    await zh.close();
  });

  test("UXR-051-F nonsense or refused storage starts at Original and a narrow window never scrolls sideways", async ({browser}) => {
    // Not a number: Original.
    const word = await reviewPage(browser, fixture, {width: 1440, stored: "abc"});
    await expect(widthReadout(word.page)).toHaveText("Original 780px");
    await expect.poll(() => sheetWidth(word.page)).toBe(780);
    expect(word.errors).toEqual([]);
    await word.close();

    // Past the range: held at 1600. Off the step: the nearest 20px.
    const huge = await reviewPage(browser, fixture, {width: 1440, stored: "99999"});
    await expect(widthReadout(huge.page)).toHaveText("Custom width 1600px");
    expect(huge.errors).toEqual([]);
    await huge.close();
    const offStep = await reviewPage(browser, fixture, {width: 1440, stored: "1371"});
    await expect(widthReadout(offStep.page)).toHaveText("Custom width 1380px");
    await offStep.close();
    const tiny = await reviewPage(browser, fixture, {width: 1440, stored: "-5"});
    await expect(widthReadout(tiny.page)).toHaveText("Custom width 480px");
    await tiny.close();

    // Storage that throws on reading and writing the width: Original, and a
    // choice still applies for this tab without an error.
    const broken = await reviewPage(browser, fixture, {width: 1440, brokenStorage: true});
    expect(await broken.page.evaluate((key) => {
      try { localStorage.getItem(key); return "read"; } catch { return "refused"; }
    }, storageKey)).toBe("refused");
    await expect(widthReadout(broken.page)).toHaveText("Original 780px");
    await chooseWidth(broken.page, 1280);
    await expect(widthReadout(broken.page)).toHaveText("Wide 1280px");
    const brokenRoom = await roomOnBoard(broken.page);
    await expect.poll(() => sheetWidth(broken.page)).toBe(Math.min(1280, brokenRoom));
    expect(broken.errors).toEqual([]);
    await broken.close();

    // A 1024px window with the widest custom width: the sheet fits the board
    // and the page never scrolls sideways.
    const small = await reviewPage(browser, fixture, {width: 1024});
    await widthTrigger(small.page).click();
    await slider(small.page).focus();
    await small.page.keyboard.press("End");
    await expect(slider(small.page)).toHaveAttribute("aria-valuetext", "1600px");
    await expect(widthReadout(small.page)).toHaveText("Custom width 1600px");
    const room = await roomOnBoard(small.page);
    await expect.poll(() => sheetWidth(small.page)).toBe(room);
    expect(room).toBeLessThan(1600);
    await small.page.keyboard.press("Escape");
    expect(await small.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(small.errors).toEqual([]);
    await small.close();

    // At 760 pixels and below a custom width wider than the board says so.
    const phone = await reviewPage(browser, fixture, {width: 390, height: 844, stored: "1600"});
    const room390 = await roomOnBoard(phone.page);
    // On a phone the width lives in the one View menu, whose title carries the note.
    await expect(phone.page.locator(".as-board__controls .as-board__view-trigger")).toHaveAttribute("title", new RegExp(`Wider than the window: shown at ${room390}px`, "u"));
    await expect.poll(() => sheetWidth(phone.page)).toBe(room390);
    expect(await phone.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(phone.errors).toEqual([]);
    await phone.close();
  });

  // The pull request's screenshots: Wide at 1440, the widest custom width
  // with its menu open, and Wide on a phone. Skipped unless a directory is named.
  test("UXR-051 screenshots", async ({browser}) => {
    test.skip(shotDirectory === undefined || shotDirectory === "", "UXR051_SHOT_DIR names no directory");
    const desk = await reviewPage(browser, fixture, {width: 1440, height: 900});
    await chooseWidth(desk.page, 1280);
    await expect.poll(async () => await sheetWidth(desk.page) === Math.min(1280, await roomOnBoard(desk.page))).toBe(true);
    await shot(desk.page, "1440-wide");
    await widthTrigger(desk.page).click();
    await slider(desk.page).focus();
    await desk.page.keyboard.press("End");
    await expect(widthReadout(desk.page)).toHaveText("Custom width 1600px");
    await shot(desk.page, "1440-custom-1600-menu");
    const themes = [["reader", false], ["reader", true], ["borderloop", false], ["borderloop", true], ["plannotator", false], ["plannotator", true]] as const;
    await themes.reduce<Promise<void>>(async (previous, [palette, dark]) => {
      await previous;
      await desk.page.evaluate(([name, isDark]) => {
        const root = document.documentElement;
        root.classList.remove("theme-reader", "theme-borderloop", "theme-plannotator");
        root.classList.add(`theme-${name}`);
        root.classList.toggle("dark", isDark);
        root.classList.toggle("light", !isDark);
      }, [palette, dark] as const);
      const menu = desk.page.getByRole("dialog", {name: "Document width", exact: true});
      if (shotDirectory !== undefined) await menu.screenshot({path: path.join(shotDirectory, `menu-${palette}-${dark ? "dark" : "light"}.png`)});
    }, Promise.resolve());
    await desk.close();
    const phone = await reviewPage(browser, fixture, {width: 390, height: 844});
    await chooseWidth(phone.page, 1280);
    await shot(phone.page, "390-wide");
    await phone.close();
  });
});
