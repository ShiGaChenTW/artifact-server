import {expect, test, type Page, type Route} from "@playwright/test";

import {publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import {localLogin, openVersionTab, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/*
 * UXR-025 browser proof: the catalog trigger opens from the Review action bar's
 * far left, before the artifact name, and Make current reads as an underlined
 * text button that still makes a version current.
 */
async function publishTwoVersions(fixture: BrowserFixture): Promise<PublishResponse> {
  const first = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: "<!doctype html><html lang=\"en\"><title>Action bar report</title><h1>First saved version</h1></html>",
    idempotencyKey: "uxr-025-action-bar-v1",
    name: "Action bar report",
  });
  await publishVersion(fixture.server, fixture.installation, {
    artifactId: first.body.artifact.id,
    content: "<!doctype html><html lang=\"en\"><title>Action bar report</title><h1>Second saved version</h1></html>",
    expectedCurrentVersionId: first.body.version.id,
    idempotencyKey: "uxr-025-action-bar-v2",
  });
  return first.body;
}

async function openReview(page: Page, published: PublishResponse): Promise<void> {
  // The review link opens full screen; drop the view to reach the action bar.
  const url = new URL(published.links.review);
  url.searchParams.delete("view");
  await page.goto(url.href);
  await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
    .getByRole("heading", {name: "First saved version"})).toBeVisible();
}

const catalogTrigger = (page: Page) => page.getByRole("button", {name: /^(?:Catalog|目錄)(?: \d|$)/u});

/** The catalog trigger is the action bar's first control and precedes the artifact name. */
async function expectCatalogLeadsActionBar(page: Page): Promise<void> {
  await expect(page.locator(".as-topbar .as-catalog-trigger")).toHaveCount(0);
  await expect(page.locator(".as-titlebar .as-catalog-trigger")).toHaveCount(1);
  expect(await page.locator(".as-titlebar").evaluate((bar) => {
    const trigger = bar.querySelector(".as-catalog-trigger");
    const name = bar.querySelector("h1");
    return trigger !== null && name !== null
      && bar.firstElementChild === trigger
      && (trigger.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  })).toBe(true);
}

test.describe("UXR-025 Review action bar", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 900});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-025-B: the catalog leads the action bar and toggles with T; Make current is an underlined text button that still makes a version current", async () => {
    const {page} = fixture;
    const published = await publishTwoVersions(fixture);
    await openReview(page, published);

    // The catalog trigger sits at the far left of the action bar, before the name, and not in the top bar.
    await expectCatalogLeadsActionBar(page);
    const catalog = catalogTrigger(page);
    await expect(catalog).toHaveAttribute("aria-controls", "review-catalog-drawer");
    await expect(catalog).toHaveAttribute("aria-keyshortcuts", "T [");
    // Since UXR-050 the bar prints no key: T is named in the tooltip.
    await expect(catalog.locator("kbd")).toHaveCount(0);
    await expect(catalog).toHaveAttribute("title", "Catalog (T or [)");
    await expect(catalog.locator(".as-bar-button__count")).toHaveText(/^\d+$/u);

    // T opens and closes the catalog drawer; so does a click.
    await expect(catalog).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("t");
    await expect(catalog).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#review-catalog-drawer-title")).toBeFocused();
    await page.keyboard.press("t");
    await expect(catalog).toHaveAttribute("aria-expanded", "false");
    await catalog.click();
    await expect(catalog).toHaveAttribute("aria-expanded", "true");
    await catalog.click();
    await expect(catalog).toHaveAttribute("aria-expanded", "false");

    // Make current is a real button styled as an underlined text link in the body color.
    await openVersionTab(page, /Versions/u);
    const firstRow = page.locator(".as-version-list li").filter({hasText: "Version 1"});
    const makeCurrent = firstRow.getByRole("button", {name: "Make current", exact: true});
    await expect(makeCurrent).toBeEnabled();
    expect(await makeCurrent.evaluate((element) => element.tagName)).toBe("BUTTON");
    const style = await makeCurrent.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        background: computed.backgroundColor,
        bodyColor: getComputedStyle(element.closest(".as-drawer") ?? document.body).color,
        borderWidth: computed.borderTopWidth,
        color: computed.color,
        decoration: computed.textDecorationLine,
        fontWeight: computed.fontWeight,
      };
    });
    expect(style.decoration).toContain("underline");
    expect(style.borderWidth).toBe("0px");
    expect(style.background).toBe("rgba(0, 0, 0, 0)");
    expect(style.fontWeight).toBe("400");
    expect(style.color).toBe(style.bodyColor);

    // Keyboard focus shows a visible ring.
    await makeCurrent.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(makeCurrent).toBeFocused();
    const outline = await makeCurrent.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {style: computed.outlineStyle, width: computed.outlineWidth};
    });
    expect(outline.style).toBe("solid");
    expect(outline.width).toBe("2px");

    // Behavior is unchanged: confirming makes Version 1 current.
    await makeCurrent.click();
    const confirmation = page.getByRole("dialog", {name: "Make Version 1 current?"});
    await confirmation.getByRole("button", {name: "Make current", exact: true}).click();
    await expect(confirmation).toHaveCount(0);
    await expect(firstRow.getByText("current", {exact: true})).toBeVisible();
  });

  test("UXR-025-F: a pending Make current reads disabled, and at 390 pixels the action bar keeps the catalog first without sideways scrolling", async () => {
    const {page} = fixture;
    const published = await publishTwoVersions(fixture);
    await openReview(page, published);

    // Hold the real restore request so the pending state can be read, then let it through.
    await openVersionTab(page, /Versions/u);
    const firstRow = page.locator(".as-version-list li").filter({hasText: "Version 1"});
    const makeCurrent = firstRow.getByRole("button", {name: "Make current", exact: true});
    const enabledColor = await makeCurrent.evaluate((element) => getComputedStyle(element).color);
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {release = resolve;});
    await page.route("**/api/v1/artifacts/*/restore?*", async (route: Route) => {
      await held;
      await route.continue();
    });
    await makeCurrent.click();
    const confirmation = page.getByRole("dialog", {name: "Make Version 1 current?"});
    await confirmation.getByRole("button", {name: "Make current", exact: true}).click();
    await expect(confirmation.getByRole("button", {name: "Making current…"})).toBeDisabled();
    // The modal hides the row from the accessibility tree, so read the trigger itself.
    const pendingTrigger = firstRow.locator(".as-version-list__make-current");
    await expect(pendingTrigger).toBeDisabled();
    const pendingStyle = await pendingTrigger.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {color: computed.color, decoration: computed.textDecorationStyle};
    });
    expect(pendingStyle.decoration).toBe("dotted");
    expect(pendingStyle.color).not.toBe(enabledColor);
    release?.();
    await expect(confirmation).toHaveCount(0);
    await expect(firstRow.getByText("current", {exact: true})).toBeVisible();
    // The current version offers no Make current; the other version's is live again.
    await expect(makeCurrent).toHaveCount(0);
    await expect(page.locator(".as-version-list li").filter({hasText: "Version 2"})
      .getByRole("button", {name: "Make current", exact: true})).toBeEnabled();
    await page.unroute("**/api/v1/artifacts/*/restore?*");

    // At 390 pixels the catalog still leads the action bar, fits on screen, and T still toggles it.
    await page.setViewportSize({width: 390, height: 844});
    await openReview(page, published);
    await expectCatalogLeadsActionBar(page);
    const catalog = catalogTrigger(page);
    await expect(catalog).toBeVisible();
    const box = await catalog.boundingBox();
    expect(box).not.toBeNull();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 390).toBe(true);
    await page.keyboard.press("t");
    await expect(catalog).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(catalog).toHaveAttribute("aria-expanded", "false");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
