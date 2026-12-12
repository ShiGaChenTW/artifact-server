import {expect, test} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

const textForegrounds = ["ink", "ink-2", "muted", "accent", "cool", "warn", "ok", "bad"] as const;
const surfaces = ["paper", "paper-2", "paper-3", "panel", "hover"] as const;

test.describe("Reader palette replica", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Reader fixture</title><main>Immutable artifact</main>",
      idempotencyKey: "reader-replica-0001",
      name: "閱讀器字體 Reader fixture",
      path: "reader.html",
    });
    await localLogin(fixture);
    await fixture.page.setViewportSize({width: 1440, height: 900});
  });
  test.afterEach(async () => { await stopBrowserFixture(fixture); });

  for (const mode of ["dawn", "moon"] as const) {
    test(`UXR-027-B: the Reader palette draws the comp's type, tabs and rail with AA text in ${mode}`, async () => {
      const {page, server} = fixture;
      await page.goto(`${server.baseUrl}/review/dashboard?project=prj_default`);
      // Reader is the one palette: it is applied, and the top bar has rendered before the theme is read.
      await expect(page.locator("html")).toHaveClass(/theme-reader/u);
      await expect(page.getByRole("link", {name: "Settings", exact: true})).toBeVisible();
      const toggle = page.getByRole("button", {name: mode === "moon" ? "Use dark theme" : "Use light theme", exact: true});
      if (await toggle.isVisible()) await toggle.click();
      await expect(page.locator("html")).toHaveClass(mode === "moon" ? /\bdark\b/u : /^(?!.*\bdark\b)/u);

      // Text pairs meet AA; the focus ring meets 3:1 on every surface.
      const pairs = await page.locator("html").evaluate((element, input) => {
        const style = getComputedStyle(element);
        const luminance = (token: string) => {
          const raw = style.getPropertyValue(`--color-${token}`).trim();
          // The build minifies #FFFFFF to #fff.
          const hex = raw.length === 4 ? raw.replace(/[0-9a-f]/giu, "$&$&") : raw;
          const values = [1, 3, 5].map((start) => {
            const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          });
          return (values[0] ?? 0) * 0.2126 + (values[1] ?? 0) * 0.7152 + (values[2] ?? 0) * 0.0722;
        };
        const ratio = (a: string, b: string) => {
          const values = [luminance(a), luminance(b)].toSorted((left, right) => left - right);
          return ((values[1] ?? 0) + 0.05) / ((values[0] ?? 0) + 0.05);
        };
        return [
          ...input.surfaces.flatMap((background) => input.text.map((foreground) => ({
            foreground, background, ratio: ratio(foreground, background), minimum: 4.5,
          }))),
          ...input.surfaces.map((background) => ({foreground: "focus", background, ratio: ratio("focus", background), minimum: 3})),
          ...[["accent-ink", "accent"], ["accent-ink", "accent-hover"], ["ok", "ok-soft"], ["bad", "bad-soft"]].map(([foreground = "", background = ""]) => ({
            foreground, background, ratio: ratio(foreground, background), minimum: 4.5,
          })),
        ];
      }, {surfaces: [...surfaces], text: [...textForegrounds]});
      for (const pair of pairs) {
        expect(pair.ratio, `${mode}: ${pair.foreground} on ${pair.background}`).toBeGreaterThanOrEqual(pair.minimum);
      }

      // Type: Source Sans 3 for text, Noticia Text for the page title, 14px at 1.45.
      const body = await page.locator("body").evaluate((node) => {
        const style = getComputedStyle(node);
        return {family: style.fontFamily, lineHeight: style.lineHeight, size: style.fontSize};
      });
      expect(body.family).toMatch(/^"Source Sans 3 Variable", "Noto Sans TC Variable"/u);
      expect(body.size).toBe("14px");
      const title = page.getByRole("heading", {level: 1}).first();
      await expect(title).toHaveCSS("font-family", /^"Noticia Text", "Noto Serif TC Variable"/u);
      await expect(title).toHaveCSS("font-size", "22px");
      await expect(title).toHaveCSS("font-weight", "700");

      // The current area carries a 2px rail-coloured underline, not a filled chip.
      const rail = await page.locator("html").evaluate((node) => getComputedStyle(node).getPropertyValue("--color-rail").trim());
      const current = page.getByRole("navigation", {name: "Primary"}).locator('a[aria-current="page"]');
      const underline = await current.evaluate((node) => {
        const after = getComputedStyle(node, "::after");
        return {background: getComputedStyle(node).backgroundColor, height: after.height, color: after.backgroundColor};
      });
      expect(underline.height).toBe("2px");
      expect(underline.background).toBe("rgba(0, 0, 0, 0)");
      expect(underline.color).toBe(await page.evaluate((hex) => {
        const probe = document.createElement("span");
        probe.style.color = hex;
        document.body.append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      }, rail));

      // The chosen time window is ink-filled: the fill is the sliding block
      // under the pressed segment (ARTSV-59.11), and the segment's words read on it.
      const segmented = page.locator(".as-segmented").filter({has: page.locator('[aria-pressed="true"]')}).first();
      const pressed = segmented.locator(".as-segmented__thumb");
      await expect(segmented).toHaveAttribute("data-thumb", "");
      const ink = await page.locator("html").evaluate((node) => getComputedStyle(node).getPropertyValue("--color-ink").trim());
      const inkRgb = await page.evaluate((hex) => {
        const probe = document.createElement("span");
        probe.style.color = hex;
        document.body.append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      }, ink);
      await expect(pressed).toHaveCSS("background-color", inkRgb);
    });
  }

  test("UXR-027-F: every Reader face is served by this origin, Han text gets its slice, and code stays monospace", async () => {
    const {page, server} = fixture;
    const fontRequests: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "font") fontRequests.push(request.url());
    });
    await page.goto(`${server.baseUrl}/review?project=prj_default`);
    await expect(page.getByText("閱讀器字體 Reader fixture").first()).toBeVisible();
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      const faces = [
        '600 14px "Source Sans 3 Variable"',
        '500 14px "Noto Sans TC Variable"',
        '700 22px "Noticia Text"',
        '700 22px "Noto Serif TC Variable"',
      ];
      await Promise.all(faces.map((face) => document.fonts.load(face, "閱讀器 Reader")));
      return faces.map((face) => ({face, ready: document.fonts.check(face, "閱讀器 Reader")}));
    });
    for (const face of loaded) expect(face, face.face).toEqual({face: face.face, ready: true});
    expect(fontRequests.length).toBeGreaterThan(0);
    const origin = new URL(server.baseUrl).origin;
    for (const url of fontRequests) expect(new URL(url).origin, url).toBe(origin);

    const code = await page.evaluate(() => {
      const node = document.createElement("code");
      node.textContent = "artifactserver doctor";
      document.body.append(node);
      const family = getComputedStyle(node).fontFamily;
      node.remove();
      return family;
    });
    expect(code).toMatch(/^ui-monospace/u);
  });
});
