import {AxeBuilder} from "@axe-core/playwright";
import {expect, type Page, test} from "@playwright/test";
import {z} from "zod";

import {browserLoginKinds, privateTeamBrowserAccess} from "../../src/core/browser-access.js";
import {OidcIdentityProvider} from "../../src/identity/oidc-identity-provider.js";
import {publishNew, publishVersion} from "../support/publishing.js";
import {
  apiHeaders, createTestInstallation, removeTestInstallation, reserveLoopbackPort, startTestServer,
  type RunningTestServer, type TestInstallation,
} from "../support/runtime-harness.js";
import {startStubOidcProvider} from "../support/stub-oidc-provider.js";
import {
  chooseOption,
  englishContext,
  expectChosen,
  localLogin,
  openDrawer,
  startBrowserFixture,
  stopBrowserFixture,
} from "./browser-fixture.js";

const folderResult = z.object({folder: z.object({id: z.string()})});
const fileList = z.object({items: z.array(z.object({id: z.string(), name: z.string(), folderId: z.string().nullable()}).loose())});

test.describe("Files page", () => {
  test("FOV-004-B: filter, reload, select a range, move, trash with Undo, purge, and drill into a folder in Review", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const {server, installation} = fixture;
      const reports = await createFolder(server, installation, "Reports");
      await publish(server, installation, "Alpha notes", "text/markdown", "alpha.md");
      await publish(server, installation, "Beta notes", "text/markdown", "beta.md");
      await publish(server, installation, "Gamma notes", "text/markdown", "gamma.md");
      await publish(server, installation, "Website draft", "text/html; charset=utf-8", "index.html");
      await localLogin(fixture);
      const {page} = fixture;

      await page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Files"}).click();
      await expect(page).toHaveURL(/\/review\/files/u);
      await expect(page.getByRole("heading", {name: "Files", exact: true, level: 1})).toBeVisible();
      await expect(page.getByRole("navigation", {name: "Files sections"}).getByRole("link", {name: /^All/u})).toHaveAttribute("aria-current", "page");
      await expect(rows(page)).toHaveCount(4);
      await chooseOption(page.getByRole("combobox", {name: "Kind"}), "markdown");
      await page.getByRole("searchbox", {name: "Search names and tags"}).fill("notes");
      await expect(page).toHaveURL(/kind=markdown.*search=notes|search=notes.*kind=markdown/u);
      await expect(rows(page)).toHaveCount(3);
      await page.reload();
      await expectChosen(page.getByRole("combobox", {name: "Kind"}), "markdown");
      await expect(page.getByRole("searchbox", {name: "Search names and tags"})).toHaveValue("notes");
      await expect(rows(page)).toHaveCount(3);
      const accessibility = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(accessibility.violations).toEqual([]);

      const selectAll = page.getByRole("checkbox", {name: "Select all loaded files"});
      await page.getByRole("checkbox", {name: "Select Alpha notes"}).click();
      // Some rows picked: the header box says mixed, not on or off.
      await expect(selectAll).toHaveAttribute("aria-checked", "mixed");
      await page.getByRole("checkbox", {name: "Select Gamma notes"}).click({modifiers: ["Shift"]});
      const selection = page.getByRole("toolbar", {name: "Selection actions"});
      await expect(selection).toContainText("3 selected");
      await expect(selectAll).toBeChecked();
      // Space toggles a focused row box from the keyboard.
      const beta = page.getByRole("checkbox", {name: "Select Beta notes"});
      await beta.focus();
      await page.keyboard.press("Space");
      await expect(beta).not.toBeChecked();
      await expect(selection).toContainText("2 selected");
      await expect(selectAll).toHaveAttribute("aria-checked", "mixed");
      await page.keyboard.press("Space");
      await expect(selection).toContainText("3 selected");
      await selection.getByRole("button", {name: "Move…"}).click();
      const dialog = page.getByRole("dialog", {name: "Move 3 files"});
      await dialog.getByRole("button", {name: "Reports", exact: true}).click();
      await expect(dialog.getByRole("navigation", {name: "Location"})).toContainText("Reports");
      const dialogAccessibility = await new AxeBuilder({page}).include("[role=dialog]").withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(dialogAccessibility.violations).toEqual([]);
      await dialog.getByRole("button", {name: "Move here"}).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Updated 3 files.")).toBeVisible();
      expect((await listFiles(server, installation, `folderId=${reports}`)).map(({name}) => name).toSorted())
        .toEqual(["Alpha notes", "Beta notes", "Gamma notes"]);

      await expectChosen(page.getByRole("combobox", {name: "Project"}), "prj_default");
      await page.getByRole("navigation", {name: "Folders"}).getByRole("button", {name: "Reports", exact: true}).click();
      await expect(page).toHaveURL(new RegExp(`folder=${reports}`, "u"));
      await expect(rows(page)).toHaveCount(3);
      await page.getByRole("checkbox", {name: "Select all loaded files"}).check();
      await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "More actions"}).click();
      await page.getByRole("menuitem", {name: "Move to Trash"}).click();
      await expect(page.getByText("Moved 3 files to the trash.")).toBeVisible();
      await expect(page.getByRole("heading", {name: "No files match these filters"})).toBeVisible();
      await page.getByRole("button", {name: "Undo"}).click();
      await expect(page.getByText("Recovered 3 files.")).toBeVisible();
      await expect(rows(page)).toHaveCount(3);

      await page.getByRole("checkbox", {name: "Select Beta notes"}).click();
      await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "More actions"}).click();
      await page.getByRole("menuitem", {name: "Move to Trash"}).click();
      await expect(rows(page)).toHaveCount(2);
      await page.getByRole("navigation", {name: "Files sections"}).getByRole("link", {name: /^Trash/u}).click();
      await expect(page).toHaveURL(/\/review\/files\/trash(?:\?project=[^&]+)?$/u);
      const trashed = page.getByRole("row").filter({hasText: "Beta notes"});
      await trashed.getByRole("button", {name: "Purge Beta notes"}).click();
      const purge = page.getByRole("dialog", {name: "Purge Beta notes?"});
      await purge.getByRole("textbox", {name: "Type the exact name to confirm"}).fill("Beta notes");
      await purge.getByRole("button", {name: "Purge", exact: true}).click();
      await expect(page.getByText("Purged Beta notes.")).toBeVisible();

      await page.goto(`${server.baseUrl}/review`);
      await openDrawer(page, "catalog");
      const catalog = page.getByRole("complementary", {name: "Artifact catalog"});
      await expect(page.getByRole("navigation", {name: "Folders"})).toHaveCount(0);
      await catalog.getByRole("button", {name: "Reports", exact: true}).press("Enter");
      await expect(page).toHaveURL(new RegExp(`folder=${reports}`, "u"));
      await expect(catalog.getByRole("button", {name: /Alpha notes/u})).toBeVisible();
      await expect(catalog.getByRole("button", {name: /Website draft/u})).toHaveCount(0);
      await catalog.getByRole("navigation", {name: "Location"}).getByRole("button", {name: "Project root"}).click();
      await expect(catalog.getByRole("button", {name: /Website draft/u})).toBeVisible();

      const zhContext = await browser.newContext();
      try {
        const zh = await zhContext.newPage();
        await zh.goto(`${server.baseUrl}/review/files`);
        await expect(zh.getByRole("heading", {name: "檔案", exact: true, level: 1})).toBeVisible();
        await expect(zh.getByRole("navigation", {name: "檔案分頁"}).getByRole("link", {name: /^全部/u})).toHaveAttribute("aria-current", "page");
        await expect(zh.getByRole("combobox", {name: "類型"})).toBeVisible();
      } finally {
        await zhContext.close();
      }
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("FOV-004-F: per-item failures show reasons with retry, narrow screens keep the page width, and Review stays sidebar-free", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const {server, installation} = fixture;
      const archive = await createFolder(server, installation, "Archive");
      await publish(server, installation, "Steady report", "text/html; charset=utf-8", "index.html");
      const racing = await publish(server, installation, "Racing report", "text/html; charset=utf-8", "index.html");
      await localLogin(fixture);
      const {page} = fixture;
      await page.goto(`${server.baseUrl}/review/files`);
      await expect(rows(page)).toHaveCount(2);
      await page.getByRole("checkbox", {name: "Select all loaded files"}).check();
      const changed = await publishVersion(server, installation, {
        artifactId: racing.artifactId, expectedCurrentVersionId: racing.versionId, content: "<main>Changed elsewhere</main>",
        idempotencyKey: "files-browser-race",
      });
      expect(changed.response.status).toBe(201);
      await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "Move…"}).click();
      const move = page.getByRole("dialog", {name: "Move 2 files"});
      await move.getByRole("button", {name: "Archive", exact: true}).click();
      await move.getByRole("button", {name: "Move here"}).click();
      const result = page.getByRole("dialog", {name: "1 item did not change"});
      await expect(result).toContainText("Racing report");
      await expect(result).toContainText("Changed elsewhere");
      expect((await listFiles(server, installation, `folderId=${archive}`)).map(({name}) => name)).toEqual(["Steady report"]);
      await result.getByRole("button", {name: "Retry Racing report"}).click();
      await expect(result.getByText("Racing report")).toHaveCount(0);
      expect((await listFiles(server, installation, `folderId=${archive}`)).map(({name}) => name).toSorted())
        .toEqual(["Racing report", "Steady report"]);
      await result.getByRole("button", {name: "Close"}).last().click();

      await page.setViewportSize({width: 375, height: 800});
      await page.reload();
      await expect(rows(page)).toHaveCount(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await expect(page.getByRole("navigation", {name: "Folders"})).toBeHidden();
      await page.getByText("Folder", {exact: true}).click();
      await expect(page.getByRole("navigation", {name: "Folders"})).toBeVisible();

      await page.setViewportSize({width: 1280, height: 800});
      await page.goto(`${server.baseUrl}/review`);
      await expect(page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Home"})).toBeVisible();
      await expect(page.getByRole("navigation", {name: "Folders"})).toHaveCount(0);
    } finally {
      await stopBrowserFixture(fixture);
    }

    const installation = await createTestInstallation();
    const provider = await startStubOidcProvider();
    const context = await englishContext(browser);
    provider.claims.email = "administrator@example.test";
    try {
      const port = await reserveLoopbackPort();
      const applicationOrigin = `http://127.0.0.1:${port}`;
      const server = await startTestServer(installation, {
        applicationOrigin,
        port,
        browserAccess: privateTeamBrowserAccess(browserLoginKinds.oidc),
        // Stands in for a deployment with no file-management port (file-management-spec.md section 3).
        fileManagement: "absent",
        interactiveIdentityProvider: new OidcIdentityProvider({
          clientId: provider.clientId, clientSecret: null, issuer: provider.issuer,
          redirectUri: `${applicationOrigin}/auth/callback`, scopes: "openid email profile",
        }),
      });
      try {
        await publish(server, installation, "Remote fixture", "text/html; charset=utf-8", "index.html");
        const session = await fetch(`${applicationOrigin}/api/v1/session`, {headers: apiHeaders(installation, "files-disabled-session")});
        await expect(session.json()).resolves.toMatchObject({capabilities: {fileOverview: false, batch: false}});
        const page = await context.newPage();
        await page.goto(`${applicationOrigin}/auth/login?returnTo=%2Freview`);
        await expect(page.getByRole("heading", {name: "Remote fixture", exact: true})).toBeVisible();
        // Home opens on its Activity tab; without the file overview there is no Files area.
        await expect(page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Home"})).toHaveAttribute("href", /^\/review\/dashboard(?:\?|$)/u);
        await expect(page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Files"})).toHaveCount(0);
        await page.goto(`${applicationOrigin}/review/files`);
        await expect(page.getByRole("heading", {name: "Remote fixture", exact: true})).toBeVisible();
        await expect(page.getByRole("heading", {name: "Files", exact: true, level: 1})).toHaveCount(0);
        await expect(page.getByRole("checkbox", {name: /^Select /u})).toHaveCount(0);
      } finally {
        await server.stop();
      }
    } finally {
      await context.close();
      await provider.stop();
      await removeTestInstallation(installation);
    }
  });

  test("FOV-005-B: a private-team server shows Files and Trash in the top bar and keeps Linked folders out", async ({browser}) => {
    const installation = await createTestInstallation();
    const provider = await startStubOidcProvider();
    const context = await englishContext(browser);
    provider.claims.email = "administrator@example.test";
    try {
      const port = await reserveLoopbackPort();
      const applicationOrigin = `http://127.0.0.1:${port}`;
      const server = await startTestServer(installation, {
        applicationOrigin,
        port,
        browserAccess: privateTeamBrowserAccess(browserLoginKinds.oidc),
        interactiveIdentityProvider: new OidcIdentityProvider({
          clientId: provider.clientId, clientSecret: null, issuer: provider.issuer,
          redirectUri: `${applicationOrigin}/auth/callback`, scopes: "openid email profile",
        }),
      });
      try {
        await publish(server, installation, "Team notes", "text/markdown", "team.md");
        const page = await context.newPage();
        await page.goto(`${applicationOrigin}/auth/login?returnTo=%2Freview`);
        await expect(page.getByRole("heading", {name: "Team notes", exact: true})).toBeVisible();
        const files = page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Files"});
        await expect(files).toBeVisible();
        await files.click();
        await expect(page.getByRole("heading", {name: "Files", exact: true, level: 1})).toBeVisible();
        await expect(rows(page).filter({hasText: "Team notes"})).toHaveCount(1);
        await expect(page.getByRole("link", {name: "Trash", exact: true})).toBeVisible();
        await expect(page.getByRole("link", {name: "Linked folders", exact: true})).toHaveCount(0);
      } finally {
        await server.stop();
      }
    } finally {
      await context.close();
      await provider.stop();
      await removeTestInstallation(installation);
    }
  });
  test("FOV-004-B: the empty result can reset narrowing filters and the batch menu keeps secondary actions accessible", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      await publish(fixture.server, fixture.installation, "Filter report", "text/markdown", "report.md");
      await localLogin(fixture);
      const {page} = fixture;
      await page.goto(`${fixture.server.baseUrl}/review/files?project=prj_default&search=missing&archived=include`);
      await expect(page.getByRole("heading", {name: "No files match these filters"})).toBeVisible();
      await page.getByRole("button", {name: "Reset these filters"}).click();
      await expect(page.getByRole("row").filter({hasText: "Filter report"})).toBeVisible();
      const query = new URL(page.url()).searchParams;
      expect(query.get("project")).toBe("prj_default");
      expect(query.has("search")).toBe(false);
      expect(query.get("archived")).toBe("include");
      await page.getByRole("checkbox", {name: "Select Filter report"}).check();
      const selection = page.getByRole("toolbar", {name: "Selection actions"});
      await expect(selection.getByRole("button")).toHaveCount(3);
      await selection.getByRole("button", {name: "More actions"}).click();
      await expect(page.getByRole("menuitem", {name: "Remove tag"})).toBeVisible();
      await expect(page.getByRole("menuitem", {name: "Move to Trash"})).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(selection.getByRole("button", {name: "More actions"})).toBeFocused();
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});

function rows(page: Page) {
  return page.getByRole("table").getByRole("row").filter({has: page.getByRole("cell")});
}

async function publish(
  server: RunningTestServer, installation: TestInstallation, name: string, mediaType: string, path: string,
): Promise<{readonly artifactId: string; readonly versionId: string}> {
  const published = await publishNew(server, installation, {
    accessSetting: "account_required", content: `<main>${name}</main>`, idempotencyKey: `files-browser-${name}`,
    mediaType, name, path,
  });
  expect(published.response.status).toBe(201);
  return {artifactId: published.body.artifact.id, versionId: published.body.version.id};
}

async function createFolder(server: RunningTestServer, installation: TestInstallation, name: string): Promise<string> {
  const response = await fetch(`${server.baseUrl}/api/v1/projects/prj_default/folders`, {
    method: "POST",
    headers: apiHeaders(installation, `files-browser-folder-${name}`),
    body: JSON.stringify({name, parentFolderId: null}),
  });
  expect(response.status).toBe(201);
  return folderResult.parse(await response.json()).folder.id;
}

async function listFiles(server: RunningTestServer, installation: TestInstallation, query: string) {
  const response = await fetch(`${server.baseUrl}/api/v1/files?${query}`, {headers: apiHeaders(installation, "files-browser-read")});
  expect(response.status).toBe(200);
  return fileList.parse(await response.json()).items;
}
