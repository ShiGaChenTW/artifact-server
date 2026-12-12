import {expect, test} from "@playwright/test";

import {publishNew} from "../support/publishing.js";
import {
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
} from "./browser-fixture.js";

const title = "Quarterly research <b>notes</b> on the readable width of the review sheet";

test.describe("UXR-056 file names on the Files page", () => {
  test("UXR-056-B: a row names its entry file under a title that does not, and the title stays text", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await localLogin(fixture);
      const {page, server} = fixture;
      await publishNew(server, fixture.installation, {
        accessSetting: "account_required",
        content: "<!doctype html><title>Notes</title><h1>Notes</h1>",
        idempotencyKey: "uxr-056-notes-publish",
        name: title,
      });
      await page.goto(`${server.baseUrl}/review/files`);
      const row = page.locator(".as-files-table tbody tr").filter({hasText: "Quarterly research"});
      await expect(row.getByRole("link", {name: title, exact: true})).toBeVisible();
      await expect(row.locator(".as-files-name__file")).toHaveText("index.html");
      await expect(row.locator(".as-files-name__file")).toHaveAttribute("title", "index.html");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-056-F: a title that already is the file name is not repeated, and a phone keeps the file name without sideways scroll", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 844, width: 390}});
    try {
      await localLogin(fixture);
      const {page, server} = fixture;
      await publishNew(server, fixture.installation, {
        accessSetting: "account_required",
        content: "<!doctype html><title>Same</title>",
        idempotencyKey: "uxr-056-same-publish",
        name: "index.html",
      });
      await publishNew(server, fixture.installation, {
        accessSetting: "account_required",
        content: "<!doctype html><title>Long</title>",
        idempotencyKey: "uxr-056-long-publish",
        name: title,
      });
      await page.goto(`${server.baseUrl}/review/files`);
      const rows = page.locator(".as-files-table tbody tr");
      await expect(rows).toHaveCount(2);
      await expect(page.locator(".as-files-name__file")).toHaveCount(1);
      await expect(rows.filter({hasText: "Quarterly research"}).locator(".as-files-name__file")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(0);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
