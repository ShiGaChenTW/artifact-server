import {AxeBuilder} from "@axe-core/playwright";
import {expect, test} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

test.describe("UXR-018 the one palette", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Palette fixture</title><main>Immutable artifact</main>",
      idempotencyKey: "palette-fixture-0001",
      name: "Palette fixture",
      path: "palette.html",
    });
    await localLogin(fixture);
    await fixture.page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  });
  test.afterEach(async () => { await stopBrowserFixture(fixture); });

  for (const mode of ["moon", "dawn"]) {
    test(`UXR-018-B: the Reader palette's text and focus ring meet AA in ${mode}`, async () => {
      const {page} = fixture;
      if (mode === "dawn") await page.getByRole("button", {name: "Use light theme", exact: true}).click();
      const pairs = await page.locator("html").evaluate((element) => {
        const style = getComputedStyle(element);
        const color = (token: string) => style.getPropertyValue(`--color-${token}`).trim();
        const luminance = (token: string) => {
          const hex = color(token);
          const full = hex.length === 4 ? hex.replace(/[0-9a-f]/giu, "$&$&") : hex;
          const values = [1, 3, 5].map((start) => {
            const channel = Number.parseInt(full.slice(start, start + 2), 16) / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          });
          return (values[0] ?? 0) * 0.2126 + (values[1] ?? 0) * 0.7152 + (values[2] ?? 0) * 0.0722;
        };
        const ratio = (a: string, b: string) => {
          const values = [luminance(a), luminance(b)].toSorted((left, right) => left - right);
          return ((values[1] ?? 0) + 0.05) / ((values[0] ?? 0) + 0.05);
        };
        const surfaces = ["paper", "paper-2", "paper-3", "panel", "hover"];
        return [
          ...surfaces.flatMap((background) => ["ink", "ink-2", "muted", "accent", "cool", "warn", "ok", "bad"].map((foreground) => ({
            foreground, background, ratio: ratio(foreground, background), minimum: 4.5,
          }))),
          ...surfaces.flatMap((background) => ["focus"].map((foreground) => ({
            foreground, background, ratio: ratio(foreground, background), minimum: 3,
          }))),
          ...[["accent-ink", "accent"], ["accent-ink", "accent-hover"], ["ok", "ok-soft"], ["bad", "bad-soft"]].map(([foreground = "", background = ""]) => ({
            foreground, background, ratio: ratio(foreground, background), minimum: 4.5,
          })),
        ];
      });
      for (const pair of pairs) {
        expect(pair.ratio, `${mode}: ${pair.foreground} on ${pair.background}`).toBeGreaterThanOrEqual(pair.minimum);
      }
      const accessibility = await new AxeBuilder({page}).exclude("iframe").withRules(["color-contrast"]).analyze();
      expect(accessibility.violations).toEqual([]);
      await page.getByRole("button", {name: "Annotate", exact: true}).click();
      const boardAccessibility = await new AxeBuilder({page}).exclude("iframe").withRules(["color-contrast"]).analyze();
      expect(boardAccessibility.violations).toEqual([]);
    });
  }

  test("UXR-018-F: an unknown or retired stored palette, Borderloop included, falls back to Reader and no palette choice is offered", async () => {
    const {page} = fixture;
    const fallsBack = async (stored: string): Promise<void> => {
      await page.evaluate((value) => localStorage.setItem("artifact-review-palette", value), stored);
      await page.reload();
      await expect(page.locator("html")).toHaveClass(/theme-reader/u);
      await expect(page.locator("html")).not.toHaveClass(/theme-borderloop/u);
      await expect(page.getByRole("button", {name: /^Color palette/u})).toHaveCount(0);
    };
    await fallsBack("unknown-palette");
    await fallsBack("borderloop");
  });

  test("UXR-018-B: the light and dark choice persists across reading, board and settings", async () => {
    const {page} = fixture;
    const paper = () => page.locator("html").evaluate((element) => getComputedStyle(element).getPropertyValue("--color-paper").trim().toUpperCase());
    const frame = page.locator("iframe.as-artifact-frame");
    await expect(frame).toBeVisible();
    const original = await frame.elementHandle();
    await page.getByRole("button", {name: "Use light theme", exact: true}).click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/u);
    const light = await paper();
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    expect(await frame.evaluate((element, previous) => element === previous, original)).toBe(true);
    await page.reload();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/u);
    await page.getByRole("button", {name: "Use dark theme", exact: true}).click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/u);
    expect(await paper()).not.toBe(light);
    await page.getByRole("link", {name: "Settings", exact: true}).click();
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/theme-reader/u);
    await expect(page.locator("html")).toHaveClass(/\bdark\b/u);
  });
});
