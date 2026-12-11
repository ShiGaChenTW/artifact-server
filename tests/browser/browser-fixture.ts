import {expect, type Browser, type BrowserContext, type Locator, type Page} from "@playwright/test";

import {
  createTestInstallation,
  removeTestInstallation,
  startTestServer,
  type RunningTestServer,
  type TestInstallation,
} from "../support/runtime-harness.js";

/**
 * A browser context whose interface language is English. The application
 * defaults to Traditional Chinese; these suites assert the English copy, so
 * each context stores the English choice before any page script runs.
 */
export async function englishContext(
  browser: Browser,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    // Only the application document: sandboxed artifact frames have no storage.
    if (window.top !== window) return;
    try {
      window.localStorage.setItem("artifact-review-locale", "en");
    } catch {
      // A document without storage keeps the default language.
    }
  });
  return context;
}

/** One browser test's own installation, server, and signed-in page. */
export interface BrowserFixture {
  readonly context: BrowserContext;
  readonly installation: TestInstallation;
  readonly page: Page;
  readonly server: RunningTestServer;
}

export async function startBrowserFixture(
  browser: Browser,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<BrowserFixture> {
  const installation = await createTestInstallation();
  const server = await startTestServer(installation);
  const context = await englishContext(browser, options);
  const page = await context.newPage();
  return {context, installation, page, server};
}

export async function stopBrowserFixture(fixture: BrowserFixture): Promise<void> {
  await fixture.context.close();
  await fixture.server.stop();
  await removeTestInstallation(fixture.installation);
}

export async function localLogin(
  fixture: BrowserFixture,
  waitForApplication = true,
): Promise<void> {
  await fixture.page.goto(fixture.server.baseUrl);
  if (waitForApplication) {
    await expect(fixture.page.getByRole("link", {name: "Artifact Server"})).toBeVisible();
    await expect(fixture.page).toHaveURL(/\/review\?project=prj_default/u);
  }
}

/**
 * Open one Review drawer (the catalog, comments, or version info) from its
 * always-visible trigger, unless it is already open. Review starts with every
 * drawer closed, and each navigation starts closed again.
 */
export async function openDrawer(
  page: Page,
  drawer: "catalog" | "comments" | "version",
): Promise<void> {
  const trigger = drawer === "version"
    ? page.locator(".as-version-trigger")
    : page.getByRole("button", {
      // In Annotate the Comments trigger carries no count (UXR-040).
      name: drawer === "catalog" ? /^(?:Catalog|目錄)(?: \d|$)/u : /^(?:Comments|留言)(?: \d+)?$/u,
    });
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
}

/** Open version info on one of its tabs: Versions, Details, Files, Activity, Compare. */
export async function openVersionTab(page: Page, tab: RegExp | string): Promise<void> {
  await openDrawer(page, "version");
  await page.locator("#review-version-drawer").getByRole("tab", {name: tab}).click();
}

export async function closeTopDialog(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
}

/** Everything this application is forbidden to keep in the browser. */
export async function browserStorage(page: Page): Promise<{
  readonly indexedDatabaseNames: readonly string[];
  readonly localStorageKeys: readonly string[];
  readonly sessionStorageKeys: readonly string[];
}> {
  return page.evaluate(async () => ({
    indexedDatabaseNames: (await indexedDB.databases())
      .map((database) => database.name)
      .filter((name): name is string => name !== undefined),
    // Sorted, so a comparison names the keys and never depends on the
    // browser's enumeration order.
    localStorageKeys: Object.keys(localStorage).toSorted(),
    sessionStorageKeys: Object.keys(sessionStorage).toSorted(),
  }));
}

/**
 * Switch Review to Annotate (UXR-023), unless it already is: Reading starts no
 * comment, so a test that writes a new thread chooses Annotate first, as a
 * reviewer does. Works in either interface language.
 */
export async function chooseAnnotate(page: Page): Promise<void> {
  const annotate = page.getByRole("group", {name: /^(?:Review mode|審閱模式)$/u})
    .getByRole("button", {name: /^(?:Annotate|標註)$/u});
  if (await annotate.getAttribute("aria-pressed") !== "true") await annotate.click();
  await expect(annotate).toHaveAttribute("aria-pressed", "true");
}

/**
 * Click one of the top bar's trailing controls (language, theme, Settings,
 * Sign out). Above phone width they sit in the bar; on a phone the bar keeps
 * one row and they sit in its More menu (ARTSV-34), which this opens first.
 */
export async function clickTopBarControl(
  page: Page,
  role: "button" | "link",
  name: string,
): Promise<void> {
  const direct = page.locator(".as-topbar").getByRole(role, {exact: true, name});
  const more = page.locator(".as-topbar .as-topbar__more").getByRole("button");
  // Wait until the bar has settled on one of the two: right after a language
  // switch the control is briefly still under its old name, and a one-shot
  // visibility check would then reach for a More button that a wide window
  // never shows.
  await expect(direct.or(more).first()).toBeVisible();
  if (await direct.isVisible()) {
    await direct.click();
    return;
  }
  await more.click();
  // Inside the menu every control is a menu item (ARTSV-59.3).
  await page.locator(".as-topbar-menu").getByRole("menuitem", {exact: true, name}).click();
}

/**
 * Choose an option in the product's ui/select (ARTSV-59.10). On a desktop it is
 * a base-ui listbox, so open it and click the option; at phone width it is a
 * native select. `choice` is an option value, or `{label}` for its visible text.
 */
export async function chooseOption(
  select: Locator,
  choice: string | {readonly label: string},
): Promise<void> {
  if (await select.evaluate((element) => element.tagName === "SELECT")) {
    await select.selectOption(choice);
    return;
  }
  await select.click();
  const listbox = select.page().getByRole("listbox");
  await expect(listbox).toBeVisible();
  const option = choice instanceof Object
    ? listbox.getByRole("option", {exact: true, name: choice.label})
    : listbox.locator(`[role="option"][data-value="${choice}"]`);
  await option.click();
  await expect(listbox).toBeHidden();
}

/** The chosen value of a ui/select, desktop or phone. */
export async function expectChosen(select: Locator, value: string): Promise<void> {
  await expect(select).toHaveAttribute("data-value", value);
}
