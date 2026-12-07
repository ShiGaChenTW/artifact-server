import {expect, type Page} from "@playwright/test";

/*
 * The board's zoom and width live in popover menus (UXR-042). These helpers
 * open the menu, act, and close it again, so a test reads like the controls
 * were still on the row; they find controls by role-neutral hooks so they work
 * in either language.
 */

/** The zoom percentage shown on the zoom menu's button. */
export const zoomReadout = (page: Page) => page.locator(".as-board__controls .as-board__zoom-value");

/** The current width choice, as the width menu's button shows it. */
export const widthReadout = (page: Page) => page.locator("#as-board-width-current");

type ZoomAction = "fit" | "in" | "out" | "reset";

/** Opens the zoom menu, presses one of its controls `times` times, and closes it. */
export async function boardZoom(page: Page, action: ZoomAction, times = 1, gesture: "click" | "tap" = "click"): Promise<void> {
  await page.locator(".as-board__controls .as-board__zoom-trigger")[gesture]();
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
  await page.locator(".as-board__controls .as-board__width-trigger").click();
  const option = page.locator(`[data-board-width="${width}"]`);
  await option.click();
  await expect(option).toBeHidden();
}
