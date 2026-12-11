import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/** Make every request to one API path fail the way a broken server does. */
async function failRequests(page: Page, pattern: RegExp | string, method = "GET"): Promise<void> {
  await page.route(pattern, async (route) => {
    if (route.request().method() !== method) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      body: JSON.stringify({error: {code: "INTERNAL_ERROR", message: "Storage is temporarily unavailable."}}),
      contentType: "application/json",
      status: 500,
    });
  });
}

/** The screen's state cards, whichever state they show. */
function stateCards(page: Page) {
  return page.getByRole("main").locator("[data-slot=empty-state]");
}

/** Issue a key from the signed-in page, with its CSRF token, as the settings screen does. */
async function issueKey(fixture: BrowserFixture, name: string): Promise<void> {
  const status = await fixture.page.evaluate(async (keyName) => {
    const csrf = document.cookie.split(";").map((part) => part.trim().split("="))
      .find(([cookie]) => cookie?.endsWith("artifact_csrf"))?.[1] ?? "";
    const response = await fetch("/api/v1/api-keys", {
      body: JSON.stringify({capabilities: ["artifact:read"], expiresAt: "2099-01-01T00:00:00.000Z", name: keyName}),
      headers: {"Content-Type": "application/json", "X-CSRF-Token": decodeURIComponent(csrf)},
      method: "POST",
    });
    return response.status;
  }, name);
  expect(status).toBe(201);
}

test.describe("UXR-032 Screen states", () => {
  let fixture: BrowserFixture;

  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await localLogin(fixture);
  });

  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("UXR-032-B: a failed key list is one error card, rotate and revoke confirm with Cancel, and archive offers Undo instead of asking", async () => {
    const {page, server} = fixture;
    await issueKey(fixture, "State key");

    // The failed load shows one error card with a retry and never the empty state beside it.
    await failRequests(page, "**/api/v1/api-keys");
    await page.goto(`${server.baseUrl}/review/settings/api-keys`);
    await expect(page.getByRole("heading", {name: "Request failed"})).toBeVisible();
    await expect(stateCards(page)).toHaveCount(1);
    await expect(stateCards(page)).toHaveAttribute("data-state", "error");
    await expect(page.getByRole("heading", {name: "No managed API keys"})).toHaveCount(0);
    await expect(page.getByRole("table")).toHaveCount(0);

    await page.unroute("**/api/v1/api-keys");
    await page.getByRole("button", {name: "Try again"}).click();
    const keys = page.getByRole("table", {name: "Managed API keys"});
    const row = keys.getByRole("row").filter({hasText: "State key"});
    await expect(row.getByText("Active", {exact: true})).toBeVisible();
    await expect(stateCards(page)).toHaveCount(0);

    // Rotating ends the old key at once, so it asks first: Cancel rotates nothing, the confirmation rotates.
    await row.getByRole("button", {name: "Rotate"}).click();
    // ARTSV-59.20: an alert dialog whose title names the action and the key, focus on Cancel.
    const rotateDialog = page.getByRole("alertdialog");
    await expect(rotateDialog.getByRole("heading", {name: "Rotate the key “State key”?"})).toBeVisible();
    await expect(rotateDialog.getByRole("button", {name: "Cancel"})).toBeFocused();
    await rotateDialog.getByRole("button", {name: "Cancel"}).click();
    await expect(rotateDialog).toHaveCount(0);
    await expect(keys.getByRole("row").filter({hasText: "State key"})).toHaveCount(1);
    await expect(row.getByText("Active", {exact: true})).toBeVisible();
    await expect(page.locator("code").filter({hasText: "as_key_"})).toHaveCount(0);
    await row.getByRole("button", {name: "Rotate"}).click();
    await page.getByRole("alertdialog").getByRole("button", {name: "Rotate", exact: true}).click();
    await expect(page.locator("code").filter({hasText: "as_key_"})).toBeVisible();
    // ARTSV-59.23: the new secret is a banner on the page, not a dialog; it takes
    // focus, offers one Copy control, and the keys table dates each key.
    const banner = page.getByRole("region", {name: "Copy API key now"});
    await expect(banner).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(banner.getByRole("button", {name: "Copy API key"})).toBeVisible();
    await expect(keys.getByRole("columnheader", {name: "Created"})).toBeVisible();
    await page.getByRole("button", {name: "I stored it"}).click();
    await expect(banner).toHaveCount(0);
    const stateRows = keys.getByRole("row").filter({hasText: "State key"});
    await expect(stateRows).toHaveCount(2);
    await expect(stateRows.filter({hasText: "Revoked"})).toHaveCount(1);
    const activeRow = stateRows.filter({hasText: "Active"});

    // Revoking cannot be undone, so it asks in a centered dialog; Cancel keeps the key.
    await activeRow.getByRole("button", {name: "Revoke"}).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByRole("heading", {name: "Revoke the API key “State key”?"})).toBeVisible();
    const box = await dialog.boundingBox();
    const viewport = page.viewportSize();
    expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - (viewport?.width ?? 0) / 2)).toBeLessThanOrEqual(2);
    await dialog.getByRole("button", {name: "Cancel"}).click();
    await expect(dialog).toHaveCount(0);
    await expect(activeRow.getByText("Active", {exact: true})).toBeVisible();
    await activeRow.getByRole("button", {name: "Revoke"}).click();
    await page.getByRole("alertdialog").getByRole("button", {name: "Revoke API key"}).click();
    await expect(stateRows.filter({hasText: "Revoked"})).toHaveCount(2);

    // Archive is undone by unarchive: it acts at once and its notice offers Undo.
    await page.goto(`${server.baseUrl}/review/settings/projects/prj_default`);
    const lifecycle = page.getByLabel("Project lifecycle");
    await lifecycle.getByRole("button", {name: "Archive project"}).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(lifecycle.getByRole("button", {name: "Unarchive project"})).toBeVisible();
    const notice = page.locator("[data-slot=undo-notice]");
    await expect(notice).toContainText("Archived Default.");
    await notice.getByRole("button", {name: "Undo"}).click();
    await expect(lifecycle.getByRole("button", {name: "Archive project"})).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  test("UXR-032-F: failed member and public-link loads never read as empty, a refused admission keeps its input, and Make private waits for a selection", async () => {
    const {page, server} = fixture;

    await failRequests(page, "**/api/v1/members");
    await page.goto(`${server.baseUrl}/review/settings/members`);
    await expect(page.getByRole("heading", {name: "Request failed"})).toBeVisible();
    await expect(stateCards(page)).toHaveCount(1);
    await expect(page.getByRole("table")).toHaveCount(0);
    await page.unroute("**/api/v1/members");

    const publicLinkList = /\/api\/v1\/administration\/public-links\?/u;
    await failRequests(page, publicLinkList);
    await page.goto(`${server.baseUrl}/review/settings/public-links`);
    await expect(page.getByRole("heading", {name: "Request failed"})).toBeVisible();
    await expect(stateCards(page)).toHaveCount(1);
    await expect(page.getByRole("heading", {name: "No public links"})).toHaveCount(0);
    await page.unroute(publicLinkList);

    // A refused admission keeps the dialog, its Cancel, the entered name, and the error.
    await page.goto(`${server.baseUrl}/review/settings/members`);
    await failRequests(page, "**/api/v1/members", "POST");
    await page.getByRole("button", {name: "Admit member"}).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Display name").fill("Kept name");
    await dialog.getByLabel("Email").fill("kept@example.test");
    await dialog.getByRole("button", {name: "Admit member"}).click();
    await expect(dialog.getByRole("alert")).toContainText("Storage is temporarily unavailable.");
    await expect(dialog.getByLabel("Display name")).toHaveValue("Kept name");
    await dialog.getByRole("button", {name: "Cancel"}).click();
    await expect(dialog).toHaveCount(0);
    await page.unroute("**/api/v1/members");

    await publishNew(server, fixture.installation, {
      accessSetting: "public_link",
      content: "public state bytes",
      idempotencyKey: "uxr-031-public-link",
      name: "State public link",
    });
    await page.goto(`${server.baseUrl}/review/settings/public-links`);
    await expect(page.getByRole("link", {name: "State public link"})).toBeVisible();
    await expect(page.getByRole("button", {name: /^Make \d+ private$/u})).toHaveCount(0);
    await page.getByRole("checkbox", {name: "Select State public link"}).click();
    await expect(page.getByRole("button", {name: "Make 1 private"})).toBeVisible();
  });
});
