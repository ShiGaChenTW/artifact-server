import {expect, test, type FrameLocator, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/*
 * UXR-021 browser proof. Every context here leaves the color-scheme media
 * feature un-emulated (`colorScheme: null`): Playwright's default emulation
 * forces `prefers-color-scheme` in every frame, which hides what a real browser
 * does, namely that a frame's preference follows its frame element's scheme.
 */
const unemulated = {colorScheme: null} as const;

const shellDark = "rgb(30, 30, 46)";
const shellLight = "rgb(250, 250, 250)";

/** An artifact that ships its own dark version through the media query. */
const authorDark = `<!doctype html><html><head><style>
  body { background: rgb(255, 255, 255); color: rgb(17, 17, 17); margin: 0; }
  @media (prefers-color-scheme: dark) { body { background: rgb(20, 20, 20); color: rgb(230, 230, 230); } }
</style></head><body><main id="content">Author dark</main></body></html>`;

/** An artifact that paints no background and declares no color scheme. */
const plain = `<!doctype html><html><head><title>Plain</title></head><body><main id="content">Plain text on the canvas</main></body></html>`;

/** Hostile: the author's dark query makes text light but leaves the canvas to the browser. */
const lightTextNoBackground = `<!doctype html><html><head><style>
  @media (prefers-color-scheme: dark) { body { color: rgb(230, 230, 230); } }
</style></head><body><main id="content">Light text, no background</main></body></html>`;

/** Hostile: dark-capable by declaration, with text hard-coded dark. */
const declaredDarkWithDarkText = `<!doctype html><html><head><meta name="color-scheme" content="light dark">
<style>body { color: rgb(34, 34, 34); }</style></head><body><main id="content">Declared dark, dark text</main></body></html>`;

/** Hosts /review-frame on a page that stands in for the shell in one theme. */
function harness(html: string, isLight: boolean, holdInit: boolean): string {
  const background = isLight ? shellLight : shellDark;
  const init = {
    annotateModeActive: false,
    annotations: [],
    baseHref: null,
    entryPath: "index.html",
    html,
    isLight,
    readOnly: true,
    themeTokens: {"--background": background, "--foreground": isLight ? "rgb(31, 35, 40)" : "rgb(220, 220, 230)"},
    type: "as-review-init",
    v: 1,
  };
  return `<!doctype html><style>
    :root{color-scheme:${isLight ? "light" : "dark"}}
    html,body{margin:0;background:${background}}
    iframe{width:800px;height:600px;border:0;display:block;background:transparent;color-scheme:inherit}
  </style>
  <iframe id="reader" src="/review-frame"></iframe>
  <script>
  const reader = document.getElementById('reader');
  const init = ${JSON.stringify(init).replaceAll("<", "\\u003c")};
  window.sendInit = () => reader.contentWindow.postMessage(init, location.origin);
  window.frameReady = new Promise(resolve => addEventListener('message', event => {
    if (event.source !== reader.contentWindow || event.origin !== location.origin) return;
    if (event.data.type === 'as-review-ready') resolve(true);
  }));
  ${holdInit ? "" : "window.frameReady.then(window.sendInit);"}
  </script>`;
}

async function openHarness(fixture: BrowserFixture, html: string, isLight: boolean, holdInit = false): Promise<void> {
  await fixture.page.route("**/dark-frame-harness", (route) => route.fulfill({contentType: "text/html", body: harness(html, isLight, holdInit)}));
  await fixture.page.goto(`${fixture.server.baseUrl}/dark-frame-harness`);
}

/** The color actually painted at one point of the page, as `rgb(r, g, b)`. */
async function pixel(page: Page, x: number, y: number): Promise<string> {
  const shot = await page.screenshot({clip: {x, y, width: 1, height: 1}});
  const decoder = await page.context().newPage();
  try {
    return await decoder.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d");
      if (context === null) return "no canvas";
      context.drawImage(image, 0, 0);
      const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
      return `rgb(${red}, ${green}, ${blue})`;
    }, shot.toString("base64"));
  } finally {
    await decoder.close();
  }
}

/** The mean channel value of an `rgb(r, g, b)` string, 0 to 255. */
function brightness(rgb: string): number {
  const channels = (rgb.match(/\d+/gu) ?? []).map(Number);
  return channels.reduce((sum, channel) => sum + channel, 0) / Math.max(1, channels.length);
}

function frames(page: Page) {
  const reader = page.frameLocator("#reader");
  return {artifact: reader.frameLocator("iframe"), reader};
}

async function computed(locator: ReturnType<FrameLocator["locator"]>, property: string): Promise<string> {
  return locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
}

/** A blank point inside the artifact, away from its text. */
const blank = {x: 700, y: 500} as const;

test.describe("UXR-021 Review frame follows the shell theme", () => {
  for (const isLight of [false, true]) {
    test(`UXR-021-B: in ${isLight ? "light" : "dark"} theme an artifact shows its own ${isLight ? "light" : "dark"} styles`, async ({browser}) => {
      const fixture = await startBrowserFixture(browser, unemulated);
      try {
        await openHarness(fixture, authorDark, isLight);
        const {artifact, reader} = frames(fixture.page);
        const sheet = reader.locator(".as-reader-frame");
        await expect(sheet).toHaveAttribute("data-painted", "true");
        await expect(sheet).toHaveAttribute("data-sheet", "theme");
        expect(await computed(reader.locator("iframe"), "color-scheme")).toBe(isLight ? "light" : "dark");
        expect(await artifact.locator("body").evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)).toBe(!isLight);
        expect(await computed(artifact.locator("body"), "color")).toBe(isLight ? "rgb(17, 17, 17)" : "rgb(230, 230, 230)");
        await expect.poll(() => pixel(fixture.page, blank.x, blank.y)).toBe(isLight ? "rgb(255, 255, 255)" : "rgb(20, 20, 20)");
      } finally {
        await stopBrowserFixture(fixture);
      }
    });
  }

  test("UXR-021-B: in dark theme an artifact with no background or color scheme reads on the white sheet", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, unemulated);
    try {
      await openHarness(fixture, plain, false);
      const {artifact, reader} = frames(fixture.page);
      await expect(reader.locator(".as-reader-frame")).toHaveAttribute("data-painted", "true");
      // The frame element is dark, but the browser paints this light-scheme
      // document on its own opaque canvas, and its text stays black.
      expect(await computed(reader.locator("iframe"), "color-scheme")).toBe("dark");
      expect(await computed(artifact.locator("#content"), "color")).toBe("rgb(0, 0, 0)");
      await expect.poll(() => pixel(fixture.page, blank.x, blank.y)).toBe("rgb(255, 255, 255)");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-021-B: dark theme shows the shell's background, never a white frame, until the artifact has painted", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, unemulated);
    const held = Promise.withResolvers<void>();
    try {
      // A parser-blocking script holds the artifact before it can paint.
      const slow = `<!doctype html><html><head><title>Slow</title></head><body><main id="content">Slow</main>
        <script src="http://slow.localhost:1/hold.js"></script></body></html>`;
      await fixture.page.route("http://slow.localhost:1/hold.js", async (route) => {
        await held.promise;
        await route.fulfill({contentType: "text/javascript", body: "document.body.dataset.released = 'yes';"});
      });
      await openHarness(fixture, slow, false, true);
      await fixture.page.evaluate("window.frameReady");
      // Before the artifact arrives, the review frame is dark too.
      await expect.poll(async () => brightness(await pixel(fixture.page, blank.x, blank.y))).toBeLessThan(80);
      await fixture.page.evaluate("window.sendInit()");
      const {artifact, reader} = frames(fixture.page);
      const sheet = reader.locator(".as-reader-frame");
      await expect(reader.locator("iframe")).toHaveCount(1);
      await expect(sheet).toHaveAttribute("data-painted", "false");
      expect(await computed(reader.locator("iframe"), "opacity")).toBe("0");
      expect(await pixel(fixture.page, blank.x, blank.y)).toBe(shellDark);
      held.resolve();
      await expect(artifact.locator("body")).toHaveAttribute("data-released", "yes");
      await expect(sheet).toHaveAttribute("data-painted", "true");
      await expect.poll(() => computed(reader.locator("iframe"), "opacity")).toBe("1");
      await expect.poll(() => pixel(fixture.page, blank.x, blank.y)).toBe("rgb(255, 255, 255)");
    } finally {
      held.resolve();
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-021-B: the real Review shell keeps the frame transparent in dark theme and follows a theme switch", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, unemulated);
    try {
      const published = await publishNew(fixture.server, fixture.installation, {
        accessSetting: "account_required",
        content: authorDark,
        idempotencyKey: "review-dark-frame-shell",
        mediaType: "text/html; charset=utf-8",
        name: "Dark frame",
        path: "index.html",
      });
      await localLogin(fixture);
      await fixture.page.goto(
        `${fixture.server.baseUrl}/review?project=prj_default&artifact=${published.body.artifact.id}&version=${published.body.version.id}`,
      );
      const outer = fixture.page.locator(".as-artifact-frame");
      await expect(outer).toBeVisible();
      expect(await computed(outer, "background-color")).toBe("rgba(0, 0, 0, 0)");
      expect(await computed(outer, "color-scheme")).toBe("dark");
      const reader = fixture.page.frameLocator(".as-artifact-frame");
      const artifact = reader.frameLocator("iframe");
      await expect(reader.locator(".as-reader-frame")).toHaveAttribute("data-painted", "true");
      await expect.poll(() => computed(artifact.locator("body"), "background-color")).toBe("rgb(20, 20, 20)");
      await fixture.page.getByRole("button", {name: "Use light theme", exact: true}).click();
      expect(await computed(outer, "color-scheme")).toBe("light");
      await expect.poll(() => computed(artifact.locator("body"), "background-color")).toBe("rgb(255, 255, 255)");
      await expect.poll(() => computed(artifact.locator("body"), "color")).toBe("rgb(17, 17, 17)");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  for (const [name, html, text] of [
    ["light text with no background", lightTextNoBackground, "rgb(0, 0, 0)"],
    ["declared dark scheme with dark text", declaredDarkWithDarkText, "rgb(34, 34, 34)"],
  ] as const) {
    test(`UXR-021-F: an artifact with ${name} falls back to its light version on the white sheet`, async ({browser}) => {
      const fixture = await startBrowserFixture(browser, unemulated);
      try {
        await openHarness(fixture, html, false);
        const {artifact, reader} = frames(fixture.page);
        const sheet = reader.locator(".as-reader-frame");
        await expect(sheet, name).toHaveAttribute("data-painted", "true");
        await expect(sheet, name).toHaveAttribute("data-sheet", "light");
        expect(await computed(reader.locator("iframe"), "color-scheme"), name).toBe("light");
        await expect.poll(() => computed(artifact.locator("#content"), "color"), {message: name}).toBe(text);
        await expect.poll(() => pixel(fixture.page, blank.x, blank.y), {message: name}).toBe("rgb(255, 255, 255)");
      } finally {
        await stopBrowserFixture(fixture);
      }
    });
  }
});
