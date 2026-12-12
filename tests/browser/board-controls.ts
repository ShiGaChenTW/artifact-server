import {expect, type Page} from "@playwright/test";

/*
 * The board's zoom and width live in popover menus (UXR-042). These helpers
 * open the menu, act, and close it again, so a test reads like the controls
 * were still on the row; they find controls by role-neutral hooks so they work
 * in either language. On a phone (600px and below) the width and zoom controls
 * live inside one View menu, so the same hooks open that menu instead.
 */

/** The zoom percentage shown on the zoom menu's button. */
export const zoomReadout = (page: Page) => page.locator(".as-board__controls .as-board__zoom-value");

/** The current width choice, as the width menu's button shows it. */
export const widthReadout = (page: Page) => page.locator("#as-board-width-current");

type ZoomAction = "fit" | "in" | "out" | "reset";

/** Opens the zoom menu, presses one of its controls `times` times, and closes it. */
export async function boardZoom(page: Page, action: ZoomAction, times = 1, gesture: "click" | "tap" = "click"): Promise<void> {
  await page.locator(".as-board__controls :is(.as-board__zoom-trigger, .as-board__view-trigger)")[gesture]();
  const control = page.locator(`[data-board-zoom="${action}"]`);
  await expect(control).toBeVisible();
  // Presses run one after another: each reads the zoom the last one left.
  await Array.from({length: times}).reduce<Promise<void>>(async (previous) => {
    await previous;
    await control[gesture]();
  }, Promise.resolve());
  await page.keyboard.press("Escape");
  await expect(control).toBeHidden();
}

/** Chooses a document width from the width menu, which closes on the choice. */
export async function chooseWidth(page: Page, width: 560 | 780 | 1280): Promise<void> {
  await page.locator(".as-board__controls :is(.as-board__width-trigger, .as-board__view-trigger)").click();
  const option = page.locator(`[data-board-width="${width}"]`);
  await option.click();
  await expect(option).toBeHidden();
}

/**
 * A status row's count in the board's status card. A status that holds no
 * comment has no row, so it reads 0; the count is polled until it settles.
 */
export async function expectStatusCount(page: Page, label: string, expected: number): Promise<void> {
  const count = page.locator(".as-board-status button").filter({has: page.locator(".as-board-status__label", {hasText: new RegExp(`^${label}$`, "u")})}).locator(".as-board-status__count");
  await expect.poll(() => count.evaluateAll((nodes) => nodes.length === 0 ? 0 : Number(nodes[0]?.textContent))).toBe(expected);
}
