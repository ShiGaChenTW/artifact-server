import {expect, test} from "@playwright/test";

import {startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";

/** An artifact written for a host that supplies design tokens, plus one token it defines itself. */
const artifact = `<!doctype html><html><head><style>
  :root { --primary: rgb(1, 2, 3); }
  .box { border: 1px solid var(--border); background: var(--card); }
  .pill { background: var(--primary); }
  .own { color: var(--muted-foreground, rgb(4, 5, 6)); }
  .unknown { border: 2px solid var(--brand-line); }
</style></head><body><div class="box">Box</div><span class="pill">Pill</span><p class="own">Own</p><p class="unknown">Unknown</p></body></html>`;

function harness(): string {
  const init = {
    annotateModeActive: false,
    annotations: [],
    baseHref: null,
    entryPath: "index.html",
    html: artifact,
    isLight: true,
    readOnly: true,
    themeTokens: {},
    type: "as-review-init",
    v: 1,
  };
  return `<!doctype html><style>html,body{margin:0}iframe{width:800px;height:600px;border:0}</style>
  <iframe id="reader" src="/review-frame"></iframe>
  <script>
  const reader = document.getElementById('reader');
  addEventListener('message', event => {
    if (event.source !== reader.contentWindow || event.origin !== location.origin) return;
    if (event.data.type === 'as-review-ready') reader.contentWindow.postMessage(${JSON.stringify(init)}, location.origin);
  });
  </script>`;
}

test("UXR-020-B UXR-020-F: Review supplies undefined host tokens without overriding the author's own values", async ({browser}) => {
  const fixture = await startBrowserFixture(browser);
  try {
    await fixture.page.route("**/fallback-harness", (route) => route.fulfill({contentType: "text/html", body: harness()}));
    await fixture.page.goto(`${fixture.server.baseUrl}/fallback-harness`);
    const inner = fixture.page.frameLocator("#reader").frameLocator("iframe");
    const style = (selector: string, property: string) => inner.locator(selector).evaluate(
      (element, name) => getComputedStyle(element).getPropertyValue(name),
      property,
    );
    await expect(inner.locator(".box")).toBeVisible();
    // UXR-020-B: the undefined border and card tokens now draw.
    expect(await style(".box", "border-top-width")).toBe("1px");
    expect(await style(".box", "border-top-color")).toBe("rgb(208, 215, 222)");
    expect(await style(".box", "background-color")).toBe("rgb(246, 248, 250)");
    // UXR-020-F: the author's definition and the author's fallback win; unknown names stay undefined.
    expect(await style(".pill", "background-color")).toBe("rgb(1, 2, 3)");
    expect(await style(".own", "color")).toBe("rgb(4, 5, 6)");
    expect(await style(".unknown", "border-top-width")).toBe("0px");
  } finally {
    await stopBrowserFixture(fixture);
  }
});
