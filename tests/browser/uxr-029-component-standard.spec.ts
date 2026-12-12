import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/** Every product page that renders shared components (ARTSV-32). */
const pages = [
  "/review",
  "/review/dashboard",
  "/review/dashboard/overview",
  "/review/dashboard/storage",
  "/review/files",
  "/review/files/trash",
  "/review/settings/projects",
  "/review/settings/projects/prj_default",
  "/review/settings/mcp",
  "/review/settings/webmcp",
  "/review/settings/members",
  "/review/settings/api-keys",
  "/review/settings/public-links",
] as const;

interface ComponentSample {
  readonly kind: string;
  readonly signature: string;
  readonly where: string;
}

/**
 * The allowed signatures per component kind (review-refinements-spec section 14).
 * A signature is the measured height, corner radius and type that a person sees.
 */
const standard = {
  badge: ["h20 r4px 12px/500"],
  button: ["h28 r6px 13px/500", "h32 r6px 13px/500"],
  card: ["r6px b1px"],
  // The drawn box is 16px inside a 24px target (N9); a native checkbox stays 16px.
  checkbox: ["h16", "h24"],
  field: ["h32 r6px 13px"],
  heading: ["14.5px/600", "15.5px/600"],
  segment: ["h26 r4px 13px/500"],
  "table-header": ["h36 13px/400"],
} as const satisfies Readonly<Record<string, readonly string[]>>;

async function sampleComponents(page: Page, path: string): Promise<readonly ComponentSample[]> {
  await page.goto(path);
  await expect(page.locator(".as-page-head, .as-titlebar")).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  return page.evaluate((where) => {
    interface Measure {readonly border: string; readonly height: number; readonly radius: string; readonly size: string; readonly type: string}
    const out: {kind: string; signature: string; where: string}[] = [];
    const seen = new Set<Element>();
    const take = (selector: string, kind: string, signature: (measure: Measure) => string) => {
      for (const element of document.querySelectorAll(selector)) {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const hidden = box.width === 0 || box.height === 0 || style.visibility === "hidden";
        if (seen.has(element) || element.closest(".as-topbar, .as-page-head") !== null || hidden) continue;
        seen.add(element);
        out.push({
          kind,
          signature: signature({
            border: style.borderTopWidth,
            height: Math.round(box.height),
            radius: style.borderTopLeftRadius,
            size: style.fontSize,
            type: `${style.fontSize}/${style.fontWeight}`,
          }),
          where: `${where} ${element.tagName.toLowerCase()} "${(element.textContent ?? "").trim().slice(0, 30)}"`,
        });
      }
    };
    take(".as-segmented button, [data-slot=toggle-group-item]", "segment", (m) => `h${m.height} r${m.radius} ${m.type}`);
    // ui/select (ARTSV-59.10) is a field: its desktop trigger is a button and,
    // at phone width, its box wraps the native select. Hidden form inputs are not fields.
    take("[data-slot=select], select:not(.as-select__native), :is(input[type=text], input[type=search], input[type=url], input[type=email], input:not([type])):not([aria-hidden=true])", "field", (m) => `h${m.height} r${m.radius} ${m.size}`);
    take("input[type=checkbox]:not([aria-hidden=true]), [data-slot=checkbox]", "checkbox", (m) => `h${m.height}`);
    // Controls drawn inside another component belong to that component.
    // A board card's close is a borderless 24px icon by design (UXR-042).
    for (const inner of document.querySelectorAll("[data-slot=input-group] button, .as-folder-tree__node, .as-board-cards__close")) seen.add(inner);
    take("button, a[data-slot=button-link], a.as-button, a.as-bar-button", "button", (m) => `h${m.height} r${m.radius} ${m.type}`);
    take("[data-slot=badge], .as-files-tag, .as-version-trigger__tag", "badge", (m) => `h${m.height} r${m.radius} ${m.type}`);
    take("thead th", "table-header", (m) => `h${m.height} ${m.type}`);
    take("[data-slot=card], [data-slot=empty-state], .as-paper-card, .as-rail-panel, .as-files-tree", "card", (m) => `r${m.radius} b${m.border}`);
    take("main h2, main h3", "heading", (m) => m.type);
    return out;
  }, new URL(path).pathname);
}

function outliers(samples: readonly ComponentSample[]): readonly string[] {
  const allowed = new Map<string, readonly string[]>(Object.entries(standard));
  return samples
    .filter((sample) => !(allowed.get(sample.kind) ?? []).includes(sample.signature))
    .map((sample) => `${sample.kind} ${sample.signature} at ${sample.where}`);
}

/** Each page opens in its own tab of the signed-in context, at the same size and theme. */
async function auditEveryPage(page: Page, origin: string): Promise<readonly ComponentSample[]> {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("The audit needs a fixed viewport.");
  const perPage = await Promise.all(pages.map(async (path) => {
    const tab = await page.context().newPage();
    try {
      await tab.setViewportSize(viewport);
      return await sampleComponents(tab, origin + path);
    } finally {
      await tab.close();
    }
  }));
  return perPage.flat();
}

test.describe("UXR-029 Component standard", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await publishNew(fixture.server, fixture.installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Standard report</title><h1>Standard report</h1>",
      idempotencyKey: "uxr-029-component-standard-report",
      name: "Standard report",
    });
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-029-B every page draws each component kind in one standard size and shape", async () => {
    test.setTimeout(120_000);
    const page = fixture.page;
    await page.setViewportSize({height: 900, width: 1440});
    await page.evaluate(() => localStorage.setItem("artifact-review-theme", "dawn"));
    const samples = await auditEveryPage(page, fixture.server.baseUrl);
    const kinds = new Set(samples.map((sample) => sample.kind));
    for (const kind of Object.keys(standard)) expect(kinds, `no ${kind} was sampled`).toContain(kind);
    expect(outliers(samples)).toEqual([]);
  });

  test("UXR-029-F the dark theme and a 390px screen keep the same component standard", async () => {
    test.setTimeout(120_000);
    const page = fixture.page;
    await page.setViewportSize({height: 844, width: 390});
    await page.evaluate(() => localStorage.setItem("artifact-review-theme", "moon"));
    const samples = await auditEveryPage(page, fixture.server.baseUrl);
    expect(samples.length).toBeGreaterThan(40);
    expect(outliers(samples)).toEqual([]);
  });
});
