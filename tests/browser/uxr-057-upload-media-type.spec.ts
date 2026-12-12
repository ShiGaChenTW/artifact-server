import {expect, test, type Page} from "@playwright/test";
import {z} from "zod";

import {apiHeaders} from "../support/runtime-harness.js";
import {
  type BrowserFixture,
  localLogin,
  startBrowserFixture,
  stopBrowserFixture,
} from "./browser-fixture.js";

const fileList = z.object({
  items: z.array(z.object({entryMediaType: z.string(), entryPath: z.string(), name: z.string()}).loose()),
}).loose();

async function upload(page: Page, file: {buffer: Buffer; mimeType: string; name: string}) {
  const files = page.getByRole("region", {name: "Files"});
  await files.getByRole("button", {name: /Add files/u}).click();
  const add = page.getByRole("dialog", {name: "Add files"});
  await add.getByRole("button", {name: "Upload"}).click();
  await add.getByLabel("Choose files").setInputFiles(file);
  await add.getByRole("button", {name: "Upload files"}).click();
  await expect(files.getByRole("status")).toContainText("Uploaded 1 file.");
}

async function declaredType(fixture: BrowserFixture, name: string): Promise<string> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/files?projectId=prj_default`, {
    headers: apiHeaders(fixture.installation, `key-0123456789-uxr-057-read-${name}`),
  });
  expect(response.status).toBe(200);
  const item = fileList.parse(await response.json()).items.find((file) => file.name === name);
  expect(item).toBeDefined();
  return item?.entryMediaType ?? "";
}

test.describe("UXR-057 browser uploads declare the type their file name's extension names", () => {
  test("UXR-057-B: a Markdown file the browser calls plain text is stored as Markdown and previews as Markdown", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await localLogin(fixture);
      const {page, server} = fixture;
      await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
      await upload(page, {buffer: Buffer.from("# Uploaded notes\n\nPlain words.\n"), mimeType: "text/plain", name: "notes.MD"});
      expect(await declaredType(fixture, "notes.MD")).toBe("text/markdown; charset=utf-8");
      const row = page.getByRole("region", {name: "Files"}).getByRole("row").filter({hasText: "notes.MD"});
      await expect(row.getByRole("cell", {name: "Markdown", exact: true})).toBeVisible();
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("UXR-057-F: an extension the table does not know keeps the browser's type, and no type at all stays opaque bytes", async ({browser}) => {
    const fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    try {
      await localLogin(fixture);
      const {page, server} = fixture;
      await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
      await upload(page, {buffer: Buffer.from("PK"), mimeType: "application/vnd.custom+zip", name: "bundle.custom"});
      expect(await declaredType(fixture, "bundle.custom")).toBe("application/vnd.custom+zip");
      await upload(page, {buffer: Buffer.from("all:\n\ttrue\n"), mimeType: "", name: "Makefile"});
      expect(await declaredType(fixture, "Makefile")).toBe("application/octet-stream");
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
