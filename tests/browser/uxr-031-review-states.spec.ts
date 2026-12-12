import {expect, test, type Page} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {createThreadOverApi} from "./comment-api.js";
import {localLogin, openDrawer, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/*
 * UXR-031 browser proof (ARTSV-34.2): Review's states say what is true. A
 * whole-version comment is never reported as lost, a server failure reads as
 * an error with a retry instead of a missing target.
 */
const report = `<!doctype html><html lang="en"><title>States report</title><body>
<h1>States report</h1><p>The paragraph a reviewer anchors to.</p></body></html>`;

async function publishReport(fixture: BrowserFixture) {
  const {body} = await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required", content: report, idempotencyKey: "uxr-031-states-report", name: "States report",
  });
  return body;
}

async function openReview(page: Page, fixture: BrowserFixture): Promise<void> {
  await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
  await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
}

const artifactRead = /\/api\/v1\/artifacts\/[^/?]+(?:\?|$)/u;

test.describe("UXR-031 Review states tell the truth", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 900});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-031-B: a whole-version comment reads Whole version and is never marked as lost, while a text comment whose passage is gone is", async () => {
    const {page} = fixture;
    const published = await publishReport(fixture);
    await createThreadOverApi(fixture, {
      artifactId: published.artifact.id, body: "Whole version note", idempotencyKey: "uxr-031-page-thread", versionId: published.version.id,
    });
    await createThreadOverApi(fixture, {
      anchor: {htmlAnchor: null, originalText: "A passage this version does not contain"},
      artifactId: published.artifact.id, body: "Lost passage note", idempotencyKey: "uxr-031-lost-thread", versionId: published.version.id,
    });
    await openReview(page, fixture);
    await openDrawer(page, "comments");
    const drawer = page.locator("#review-comments-drawer");
    const pageCard = drawer.locator("article").filter({hasText: "Whole version note"});
    const lostCard = drawer.locator("article").filter({hasText: "Lost passage note"});
    await expect(pageCard.getByText("Whole version", {exact: true})).toBeVisible();
    // The frame reports the passage it cannot find; only that card says so.
    await expect(lostCard.getByText("Location unavailable in this version", {exact: true})).toBeVisible();
    await expect(pageCard.getByText("Location unavailable in this version", {exact: true})).toHaveCount(0);

    // A whole-version comment written from the panel stays whole-version too.
    await page.getByRole("group", {name: "Review mode"}).getByRole("button", {name: "Annotate", exact: true}).click();
    await openDrawer(page, "comments");
    await drawer.getByRole("button", {name: "Add a page comment", exact: true}).click();
    await drawer.getByLabel("Add a comment").fill("Panel whole version note");
    await drawer.getByRole("button", {name: "Post comment", exact: true}).click();
    const panelCard = drawer.locator("article").filter({hasText: "Panel whole version note"});
    await expect(panelCard.getByText("Whole version", {exact: true})).toBeVisible();
    await page.waitForTimeout(500);
    await expect(drawer.getByText("Location unavailable in this version", {exact: true})).toHaveCount(1);
  });

  test("UXR-031-F: a server failure reads as an error with Try again, recovers on retry, and only a missing target reads as unavailable", async () => {
    const {page} = fixture;
    const published = await publishReport(fixture);
    let failing = true;
    await page.route(artifactRead, async (route) => {
      if (!failing) return route.fallback();
      return route.fulfill({
        body: JSON.stringify({error: {code: "INTERNAL", message: "Internal server error"}}),
        contentType: "application/json", status: 500,
      });
    });
    await page.goto(`${fixture.server.baseUrl}/review?project=prj_default`);
    const preview = page.locator("#review-preview");
    await expect(preview.getByRole("heading", {name: "Could not load this artifact", exact: true})).toBeVisible();
    await expect(page.getByRole("heading", {name: "Review target unavailable"})).toHaveCount(0);
    // One message, not a banner repeating the card.
    await expect(preview.getByRole("alert")).toHaveCount(1);
    await expect(preview.getByText("Choose", {exact: false})).toHaveCount(0);
    await page.screenshot({animations: "disabled", path: "test-results/review-states/server-error-dark-1440.png"});
    failing = false;
    await preview.getByRole("button", {name: "Try again", exact: true}).click();
    await expect(page.locator("iframe.as-artifact-frame")).toBeVisible();
    await expect(preview.getByRole("heading", {name: "Could not load this artifact"})).toHaveCount(0);

    // A missing version is the only case that says the target is unavailable.
    const missing = new URL(published.links.review);
    missing.searchParams.set("version", "ver_missing-review-version");
    missing.searchParams.delete("focus");
    await page.goto(missing.toString());
    await expect(page.getByRole("heading", {name: "Review target unavailable"})).toBeVisible();
    await expect(preview.getByRole("heading", {name: "Could not load this artifact"})).toHaveCount(0);
  });

  test("UXR-031-F: a first local visit signs in without a session probe that answers 401, and an existing session is reused", async ({browser}) => {
    const fresh = await startBrowserFixture(browser);
    try {
      const unauthorized: string[] = [];
      fresh.page.on("response", (response) => {
        if (response.status() === 401) unauthorized.push(response.url());
      });
      const consoleErrors: string[] = [];
      fresh.page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      await localLogin(fresh);
      await expect(fresh.page.getByRole("link", {name: "Artifact Server"})).toBeVisible();
      expect(unauthorized).toEqual([]);
      expect(consoleErrors.filter((text) => text.includes("401"))).toEqual([]);
      // A reload keeps the session it already has and still reads no 401.
      await fresh.page.reload();
      await expect(fresh.page.getByRole("link", {name: "Artifact Server"})).toBeVisible();
      expect(unauthorized).toEqual([]);
    } finally {
      await stopBrowserFixture(fresh);
    }
  });
});
