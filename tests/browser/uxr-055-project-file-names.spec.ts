import {expect, test} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
} from "./browser-fixture.js";

const title = "Quarterly research <b>notes</b> on the readable width of the review sheet";

test.describe("UXR-055 file names and types on the project overview", () => {
  test("UXR-055-B: each row names its entry file and its type under a title that says neither", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1280}});
    try {
      await localLogin(fixture);
      const {page, server} = fixture;
      await publishNew(server, fixture.installation, {
        accessSetting: "account_required",
        content: "<!doctype html><title>Notes</title><h1>Notes</h1>",
        idempotencyKey: "uxr-055-notes-publish",
        name: title,
      });
      await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
      const row = page.locator(".as-projects__table tbody tr").first();
      // The title is text, never markup.
      await expect(row.getByRole("link", {name: title, exact: true})).toBeVisible();
      await expect(row.locator(".as-projects__file-path")).toHaveText("index.html");
      await expect(row.getByRole("cell", {name: "HTML", exact: true})).toBeVisible();
      await expect(page.getByRole("columnheader", {name: "Type", exact: true})).toBeVisible();
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-055-F: a title that already is the file name is not repeated, and a phone keeps the file name without sideways scroll", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 844, width: 390}});
    try {
      await localLogin(fixture);
      const {page, server} = fixture;
      await publishNew(server, fixture.installation, {
        accessSetting: "account_required",
        content: "<!doctype html><title>Same</title>",
        idempotencyKey: "uxr-055-same-publish",
        name: "index.html",
      });
      await publishNew(server, fixture.installation, {
        accessSetting: "account_required",
        content: "<!doctype html><title>Long</title>",
        idempotencyKey: "uxr-055-long-publish",
        name: title,
      });
      await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
      const rows = page.locator(".as-projects__table tbody tr");
      await expect(rows).toHaveCount(2);
      await expect(page.locator(".as-projects__file-path")).toHaveCount(1);
      await expect(rows.filter({hasText: title}).locator(".as-projects__file-path")).toBeVisible();
      await expect(page.getByRole("columnheader", {name: "Type", exact: true})).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(0);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
