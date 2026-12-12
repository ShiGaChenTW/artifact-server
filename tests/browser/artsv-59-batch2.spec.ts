import {expect, type Locator, type Page, test} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {
  chooseAnnotate,
  localLogin,
  openDrawer,
  startBrowserFixture,
  stopBrowserFixture,
  type BrowserFixture,
} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * Batch 2 of the 21st component decisions (ARTSV-59.10 to 59.15): what the
 * existing journeys do not already prove about the shared select, segmented
 * control, underline tabs and comment thread.
 */

async function publishWithComment(fixture: BrowserFixture) {
  const published = (await publishNew(fixture.server, fixture.installation, {
    content: "<!doctype html><html lang=\"en\"><title>Batch two</title><body><main><h1>Batch two</h1><p id=\"target\">Quoted passage for the thread</p></main></body></html>",
    accessSetting: "account_required",
    idempotencyKey: "artsv-59-batch2-publish",
    name: "Batch two",
  })).body;
  await createThreadOverApi(fixture, {
    anchor: {
      htmlAnchor: {selector: "#target", tagName: "P", text: "Quoted passage for the thread"},
      originalText: "Quoted passage for the thread",
    },
    artifactId: published.artifact.id,
    body: "Tighten this sentence",
    idempotencyKey: "artsv-59-batch2-comment",
    path: "index.html",
    versionId: published.version.id,
  });
  return published;
}

/** The sliding block sits exactly under the pressed segment. */
async function thumbUnderPressed(group: Locator): Promise<boolean> {
  return group.evaluate((track) => {
    const thumb = track.querySelector(".as-segmented__thumb");
    const pressed = track.querySelector("[aria-pressed=\"true\"]");
    if (thumb === null || pressed === null || !track.hasAttribute("data-thumb")) return false;
    const a = thumb.getBoundingClientRect();
    const b = pressed.getBoundingClientRect();
    return Math.abs(a.left - b.left) <= 1 && Math.abs(a.width - b.width) <= 1;
  });
}

/** The current page tab carries one emphasis: a 2px underline and no background wash. */
async function expectUnderlineOnly(page: Page, url: string): Promise<void> {
  await page.goto(url);
  const current = page.locator(".as-page-tabs [aria-current=page]");
  await expect(current).toHaveCount(1);
  const style = await current.evaluate((tab) => {
    const own = getComputedStyle(tab);
    const after = getComputedStyle(tab, "::after");
    return {
      background: own.backgroundColor,
      underline: after.content === "none" ? own.borderBottomWidth : after.height,
    };
  });
  expect(style.background, `${url} current tab has no wash`).toBe("rgba(0, 0, 0, 0)");
  expect(style.underline, `${url} current tab has a 2px underline`).toBe("2px");
}

async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
}

test.describe("ARTSV-59 batch 2 components", () => {
  test("ARTSV-59.11 ARTSV-59.14: the mode control slides its block and takes arrow keys; a thread quotes its passage and the filters keep one row", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const published = await publishWithComment(fixture);
      await localLogin(fixture);
      const {page} = fixture;
      const url = new URL(published.links.review);
      url.searchParams.delete("view");
      await page.goto(url.href);

      const mode = page.getByRole("group", {name: "Review mode"});
      await expect(mode).toHaveAttribute("data-slot", "toggle-group");
      await expect.poll(() => thumbUnderPressed(mode)).toBe(true);
      await chooseAnnotate(page);
      await expect.poll(() => thumbUnderPressed(mode)).toBe(true);

      // Arrow keys move between segments; the segment keeps its toggle semantics.
      await mode.getByRole("button", {name: "Annotate", exact: true}).focus();
      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => focusedName(page)).toBe("Reading");
      await page.keyboard.press("Space");
      await expect(mode.getByRole("button", {name: "Reading", exact: true})).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => thumbUnderPressed(mode)).toBe(true);

      await openDrawer(page, "comments");
      const card = page.locator(".as-comment-card").filter({hasText: "Tighten this sentence"});
      await expect(card.locator(".as-comment-card__quote")).toHaveText("Quoted passage for the thread");
      await expect(card.locator("header .as-comment-avatar")).toBeVisible();
      const filters = page.locator("#review-comments-drawer .as-comments__filters");
      await expect(filters).toBeVisible();
      // The tabs wrap instead of clipping: every one lies fully inside the panel.
      const panel = await page.locator("#review-comments-drawer").boundingBox();
      const boxes = await filters.getByRole("button").evaluateAll((buttons) =>
        buttons.map((button) => {
          const {left, right} = button.getBoundingClientRect();
          return {left, right};
        })
      );
      expect(boxes.length).toBeGreaterThan(3);
      expect(boxes.every(({left, right}) => left >= (panel?.x ?? 0) - 1 && right <= (panel?.x ?? 0) + (panel?.width ?? 0) + 1), "no comment filter is clipped").toBe(true);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("ARTSV-59.12: the current page tab is marked by its underline alone", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      await localLogin(fixture);
      const {page} = fixture;
      await expectUnderlineOnly(page, `${fixture.server.baseUrl}/review/dashboard`);
      await expectUnderlineOnly(page, `${fixture.server.baseUrl}/review/settings/mcp`);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("ARTSV-59.10: the select opens a keyboard list with a check on the chosen option, and a phone gets the native picker", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      await localLogin(fixture);
      const {page} = fixture;
      await page.goto(`${fixture.server.baseUrl}/review/files`);
      const kind = page.getByRole("combobox", {name: "Kind"});
      await expect(kind).toHaveAttribute("data-value", "");
      expect(await kind.evaluate((element) => element.tagName)).toBe("BUTTON");
      // The trigger is a field: the same 32px box and 6px corners as an input.
      const box = await kind.evaluate((element) => ({
        height: Math.round(element.getBoundingClientRect().height),
        radius: getComputedStyle(element).borderTopLeftRadius,
      }));
      expect(box).toEqual({height: 32, radius: "6px"});

      await kind.focus();
      await page.keyboard.press("Enter");
      const list = page.getByRole("listbox");
      await expect(list).toBeVisible();
      const chosen = list.getByRole("option", {selected: true});
      await expect(chosen).toHaveAttribute("data-value", "");
      await expect(chosen.locator(".as-select-item__indicator svg")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(list).toBeHidden();
      await expect(kind).toBeFocused();

      // Opening from the keyboard highlights the chosen option; the next arrow moves on.
      await page.keyboard.press("ArrowDown");
      await expect(list).toBeVisible();
      const highlighted = list.locator("[role=option][data-highlighted]");
      await expect(highlighted).toHaveAttribute("data-value", "");
      // The list takes focus a frame after it opens; an arrow pressed before
      // that reaches the closed trigger and is lost. Wait for the move first.
      await expect(highlighted).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(highlighted).not.toHaveAttribute("data-value", "");
      await page.keyboard.press("Enter");
      await expect(list).toBeHidden();
      await expect(kind).not.toHaveAttribute("data-value", "");
      await expect(page).toHaveURL(/kind=/u);

      await page.setViewportSize({height: 844, width: 390});
      await page.reload();
      // A phone keeps the advanced filters behind one toggle.
      await page.getByRole("button", {name: /^Filters/u}).click();
      const phoneKind = page.getByRole("combobox", {name: "Kind"});
      await expect(phoneKind).toBeVisible();
      expect(await phoneKind.evaluate((element) => element.tagName)).toBe("SELECT");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
