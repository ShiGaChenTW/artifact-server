import {expect, test, type Page, type Request} from "@playwright/test";
import {z} from "zod";

import {publishNew, type PublishResponse} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {localLogin, openDrawer, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";

/*
 * PST-001 Review's part (archive-spec.md section 8.2): Review records a view
 * when it shows an exact version, in Reading or Annotate. Loading the catalog,
 * hovering a card or switching modes records nothing, and the same version is
 * sent once per page. The project summary's awaiting-review count is the
 * observable result: a recorded view takes that file out of the count.
 */

const summarySchema = z.object({
  project: z.object({awaitingReviewArtifacts: z.number()}).loose(),
}).loose();

async function publish(fixture: BrowserFixture, name: string, key: string): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1></html>`,
    idempotencyKey: `${key}-0123456789`,
    name,
    projectId: "prj_default",
  })).body;
}

async function awaitingReview(fixture: BrowserFixture): Promise<number> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/projects/prj_default/summary`, {
    headers: apiHeaders(fixture.installation, "key-0123456789-pst-001-summary"),
  });
  expect(response.status).toBe(200);
  return summarySchema.parse(await response.json()).project.awaitingReviewArtifacts;
}

/** Every view record the page sends, by version id. */
function watchViews(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (request: Request) => {
    const match = /\/api\/v1\/artifacts\/[^/]+\/versions\/([^/?]+)\/views/u.exec(request.url());
    if (request.method() === "POST" && match?.[1] !== undefined) sent.push(decodeURIComponent(match[1]));
  });
  return sent;
}

async function openReview(page: Page, published: PublishResponse, heading: string): Promise<void> {
  const url = new URL(published.links.review);
  url.searchParams.delete("view");
  await page.goto(url.href);
  await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
    .getByRole("heading", {name: heading})).toBeVisible();
}

test.describe("PST-001 Review records version views", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
  });
  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("PST-001-B: showing a version records one view, which takes the file out of awaiting review; the catalog, hover and mode changes record nothing, and showing it again sends nothing", async () => {
    const {page} = fixture;
    const alpha = await publish(fixture, "Alpha plan", "pst-001-alpha");
    const beta = await publish(fixture, "Beta plan", "pst-001-beta");
    expect(await awaitingReview(fixture)).toBe(2);
    const sent = watchViews(page);

    // Opening Alpha shows its version: one record, for that version only.
    await openReview(page, alpha, "Alpha plan");
    await expect.poll(() => sent).toEqual([alpha.version.id]);
    await expect.poll(() => awaitingReview(fixture)).toBe(1);

    // Annotate and back to Reading keep the same version: nothing more is sent.
    await page.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(page.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", {name: "Reading", exact: true}).click();
    await expect(page.getByRole("button", {name: "Reading", exact: true})).toHaveAttribute("aria-pressed", "true");

    // The catalog lists Beta and a pointer rests on it: Beta is not shown, so not recorded.
    await openDrawer(page, "catalog");
    const betaCard = page.locator("#review-catalog-drawer .as-artifact-card").filter({hasText: "Beta plan"});
    await betaCard.hover();
    await page.waitForTimeout(500);
    expect(sent).toEqual([alpha.version.id]);
    expect(await awaitingReview(fixture)).toBe(1);

    // Choosing Beta shows it: one record for Beta.
    await betaCard.click();
    await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
      .getByRole("heading", {name: "Beta plan"})).toBeVisible();
    await expect.poll(() => sent).toEqual([alpha.version.id, beta.version.id]);
    await expect.poll(() => awaitingReview(fixture)).toBe(0);

    // Back to Alpha: shown again on this page, so nothing is sent again.
    await openDrawer(page, "catalog");
    await page.locator("#review-catalog-drawer .as-artifact-card").filter({hasText: "Alpha plan"}).click();
    await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
      .getByRole("heading", {name: "Alpha plan"})).toBeVisible();
    await page.waitForTimeout(500);
    expect(sent).toEqual([alpha.version.id, beta.version.id]);

    // A reload sends it once more; the server keeps one record, so nothing changes.
    await page.reload();
    await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
      .getByRole("heading", {name: "Alpha plan"})).toBeVisible();
    await expect.poll(() => sent.filter((id) => id === alpha.version.id)).toHaveLength(2);
    expect(await awaitingReview(fixture)).toBe(0);
  });

  test("PST-001-F: a session that is not a person's own sends no view, a refused or failed record leaves the preview readable, and the server refuses a bearer credential", async ({browser}) => {
    const {page, server} = fixture;
    const alpha = await publish(fixture, "Alpha plan", "pst-001-f-alpha");
    const beta = await publish(fixture, "Beta plan", "pst-001-f-beta");

    // A session acting for an agent or service records nothing.
    const context = await browser.newContext({viewport: {height: 900, width: 1440}});
    try {
      const cookies = await fixture.context.cookies();
      await context.addCookies(cookies);
      await context.addInitScript(() => window.localStorage.setItem("artifact-review-locale", "en"));
      await context.route("**/api/v1/session", async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({response});
          return;
        }
        const body = z.object({principal: z.object({}).loose()}).loose().parse(await response.json());
        await route.fulfill({response, json: {...body, principal: {...body.principal, kind: "service", capabilities: ["artifact:read"]}}});
      });
      const delegated = await context.newPage();
      const delegatedSent = watchViews(delegated);
      await openReview(delegated, alpha, "Alpha plan");
      await delegated.waitForTimeout(500);
      expect(delegatedSent).toEqual([]);
      expect(await awaitingReview(fixture)).toBe(2);
    } finally {
      await context.close();
    }

    // A failed record keeps the preview and says nothing; the next display tries again.
    let failures = 0;
    await page.route("**/api/v1/artifacts/*/versions/*/views*", async (route) => {
      failures += 1;
      await route.fulfill({status: 503, json: {error: {code: "SERVICE_UNAVAILABLE", message: "Try again."}}});
    });
    await openReview(page, beta, "Beta plan");
    await expect.poll(() => failures).toBe(1);
    await expect(page.locator(".as-preview-error")).toHaveCount(0);
    await page.unroute("**/api/v1/artifacts/*/versions/*/views*");
    expect(await awaitingReview(fixture)).toBe(2);
    const sent = watchViews(page);
    await openDrawer(page, "catalog");
    await page.locator("#review-catalog-drawer .as-artifact-card").filter({hasText: "Alpha plan"}).click();
    await expect.poll(() => sent).toEqual([alpha.version.id]);
    await openDrawer(page, "catalog");
    await page.locator("#review-catalog-drawer .as-artifact-card").filter({hasText: "Beta plan"}).click();
    await expect.poll(() => sent).toEqual([alpha.version.id, beta.version.id]);
    await expect.poll(() => awaitingReview(fixture)).toBe(0);

    // The route itself: a bearer credential is refused and no identity is unauthenticated.
    const viewUrl = `${server.baseUrl}/api/v1/artifacts/${alpha.artifact.id}/versions/${alpha.version.id}/views`;
    const bearer = await fetch(viewUrl, {
      body: JSON.stringify({projectId: "prj_default"}),
      headers: apiHeaders(fixture.installation, "key-0123456789-pst-001-bearer"),
      method: "POST",
    });
    expect(bearer.status).toBe(403);
    const anonymous = await fetch(viewUrl, {
      body: JSON.stringify({projectId: "prj_default"}),
      headers: {"Content-Type": "application/json"},
      method: "POST",
    });
    expect(anonymous.status).toBe(401);
  });
});
