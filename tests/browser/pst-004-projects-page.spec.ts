import {AxeBuilder} from "@axe-core/playwright";
import {expect, test, type Page} from "@playwright/test";
import {z} from "zod";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew, type PublishResponse} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {type BrowserFixture, chooseOption, englishContext, localLogin, startBrowserFixture, stopBrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi} from "./comment-api.js";

/*
 * The projects page (ARTSV-18.5, archive-spec.md §10, prototype screen 13):
 * PST-004 status words and figures equal to the project summaries, DSH-008
 * rows and links, and the page's part of ARV-008 (archive from the selection
 * bar, plain-language batch failures, no archive affordance without the
 * capability or without management).
 */

const summarySchema = z.object({
  projectId: z.string(),
  name: z.string(),
  status: z.string(),
  artifactCount: z.number(),
  versionCount: z.number(),
  latestVersionAt: z.string().nullable(),
  logicalBytes: z.number(),
  openThreads: z.number(),
  awaitingReviewArtifacts: z.number(),
  inProgressDispatches: z.number(),
  failedDispatches: z.number(),
  archivedArtifacts: z.number(),
  gitHistory: z.object({state: z.string()}),
});
const summariesSchema = z.object({
  projects: z.array(summarySchema),
  totals: z.object({
    projects: z.number(),
    awaitingReviewProjects: z.number(),
    needsAttentionProjects: z.number(),
    archivedArtifacts: z.number(),
    openThreads: z.number(),
    logicalBytes: z.number(),
  }),
});
const createdProjectSchema = z.object({project: z.object({id: z.string()})});
const createdFolderSchema = z.object({folder: z.object({id: z.string(), revision: z.number()})});

/** Where screenshots go when a run asks for them; tests never depend on it. */
const screenshotDirectory = process.env["PST_004_SCREENSHOT_DIR"];

async function capture(page: Page, name: string): Promise<void> {
  if (screenshotDirectory === undefined || screenshotDirectory === "") return;
  await page.screenshot({fullPage: true, path: `${screenshotDirectory}/${name}.png`});
}

async function createProject(fixture: BrowserFixture, name: string, key: string): Promise<string> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/projects`, {
    body: JSON.stringify({name}), headers: apiHeaders(fixture.installation, key), method: "POST",
  });
  expect(response.status).toBe(201);
  return createdProjectSchema.parse(await response.json()).project.id;
}

async function publish(fixture: BrowserFixture, name: string, key: string, projectId = "prj_default"): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1></html>`,
    idempotencyKey: `${key}-0123456789`,
    name,
    projectId,
  })).body;
}

async function readSummaries(fixture: BrowserFixture): Promise<z.infer<typeof summariesSchema>> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/project-summaries`, {
    headers: apiHeaders(fixture.installation, "key-0123456789-pst-004-read-summaries"),
  });
  expect(response.status).toBe(200);
  return summariesSchema.parse(await response.json());
}

function formatBytes(value: number): string {
  if (value < 1_000) return `${value} B`;
  if (value < 1_000_000) return `${(value / 1_000).toFixed(1)} kB`;
  return `${(value / 1_000_000).toFixed(1)} MB`;
}

/** A figure as the page shows it: a zero that is not a link reads as a quiet dash (UXR-061, S12). */
function shown(value: number): string {
  return value === 0 ? "—" : String(value);
}

function figure(page: Page, group: string, label: string) {
  return page.locator(`dl[aria-label="${group}"] > div`)
    .filter({has: page.getByRole("term").filter({hasText: new RegExp(`^${label}$`, "u")})})
    .getByRole("definition");
}

/** Axe reads blended colors, so it runs once entrance and theme transitions finish. */
async function accessibilityViolations(page: Page, include: string) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  return (await new AxeBuilder({page}).include(include).withTags(["wcag2a", "wcag2aa"]).analyze()).violations;
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.locator(".as-page__scroll").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
}

/** Four projects, one in each status, plus two with the same name. */
async function seed(fixture: BrowserFixture) {
  const quarterly = await publish(fixture, "Quarterly report", "pst-004-quarterly");
  await publish(fixture, "Held report", "pst-004-held");
  await createThreadOverApi(fixture, {
    artifactId: quarterly.artifact.id, body: "Check the totals.", idempotencyKey: "pst-004-thread-0123456789", versionId: quarterly.version.id,
  });
  const beta = await createProject(fixture, "Beta", "pst-004-beta");
  await publish(fixture, "Beta draft", "pst-004-beta-draft", beta);
  const gamma = await createProject(fixture, "Gamma", "pst-004-gamma");
  // Gamma's only file is archived, so the project is Normal and counts one archived file.
  const gammaFile = await publish(fixture, "Gamma notes", "pst-004-gamma-notes", gamma);
  const archived = await fetch(`${fixture.server.baseUrl}/api/v1/artifacts/${gammaFile.artifact.id}/archive`, {
    body: JSON.stringify({projectId: gamma, expectedCurrentVersionId: gammaFile.version.id}),
    headers: apiHeaders(fixture.installation, "key-0123456789-pst-004-gamma-archive"),
    method: "POST",
  });
  expect(archived.status).toBe(200);
  const old = await createProject(fixture, "Old", "pst-004-old");
  const closed = await fetch(`${fixture.server.baseUrl}/api/v1/projects/${old}/archive`, {
    headers: apiHeaders(fixture.installation, "key-0123456789-pst-004-old-archive"), method: "POST",
  });
  expect(closed.ok).toBe(true);
  const twinOne = await createProject(fixture, "Twin", "pst-004-twin-one");
  const twinTwo = await createProject(fixture, "Twin", "pst-004-twin-two");
  return {beta, gamma, old, quarterly, twinOne, twinTwo};
}

test.describe("PST-004 the projects page", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser, {viewport: {height: 900, width: 1440}});
    await localLogin(fixture);
  });
  test.afterEach(async () => {
    await stopBrowserFixture(fixture);
  });

  test("PST-004-B, DSH-008-B: every project shows its status word with the reason on hover or focus, and the chosen project's figures equal the summary in both languages, both themes and at 390 pixels", async ({browser}) => {
    const {page, server} = fixture;
    const seeded = await seed(fixture);
    const summaries = await readSummaries(fixture);
    const byId = new Map(summaries.projects.map((summary) => [summary.projectId, summary]));
    expect(byId.get("prj_default")?.status).toBe("needs_attention");
    expect(byId.get(seeded.beta)?.status).toBe("awaiting_review");
    expect(byId.get(seeded.gamma)?.status).toBe("normal");
    expect(byId.get(seeded.old)?.status).toBe("archived");

    // The top bar's Projects area opens this page, keeping the chosen project.
    await page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Projects"}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=prj_default`);
    await expect(page.getByRole("heading", {level: 1, name: "Projects", exact: true})).toBeVisible();
    await expect(page.getByRole("navigation", {name: "Primary"}).getByRole("link", {name: "Projects"})).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".as-topbar").getByRole("link", {name: "Settings", exact: true})).not.toHaveAttribute("aria-current", /.+/u);

    // Totals at the top equal the summary totals.
    const totals = page.locator('dl[aria-label="All projects"]');
    const total = (label: string) => totals.locator("div").filter({has: page.getByRole("term").filter({hasText: new RegExp(`^${label}$`, "u")})}).getByRole("definition");
    await expect(total("Projects")).toHaveText(String(summaries.totals.projects));
    // What needs the reader is one figure, counted as Home counts it, and it links to Home's list (Q12).
    const needsYou = summaries.projects.reduce((sum, project) => sum + project.openThreads + project.awaitingReviewArtifacts + project.failedDispatches, 0);
    await expect(total("Needs you")).toHaveText(String(needsYou));
    await expect(totals.getByRole("link", {name: String(needsYou), exact: true})).toHaveAttribute("href", "/review/dashboard#home-attention-title");
    await expect(total("Archived files")).toHaveText(shown(summaries.totals.archivedArtifacts));
    await expect(total("Open threads")).toHaveText(shown(summaries.totals.openThreads));
    await expect(total("Stored")).toHaveText(formatBytes(summaries.totals.logicalBytes));

    // Each row carries its status word; the reason shows on hover and on keyboard focus.
    const list = page.getByRole("navigation", {name: "Projects", exact: true});
    const row = (name: string) => list.getByRole("listitem").filter({has: page.getByRole("link", {name: new RegExp(`^${name}`, "u")})});
    await expect(row("Default").locator(".as-projects__status")).toHaveText("Open threads");
    await expect(row("Beta").locator(".as-projects__status")).toHaveText("Awaiting review");
    await expect(row("Gamma").locator(".as-projects__status")).toHaveText("Normal");
    await expect(row("Old").locator(".as-projects__status")).toHaveText("Archived");
    const betaReason = row("Beta").getByRole("tooltip");
    await expect(betaReason).toBeHidden();
    await row("Beta").getByRole("link").hover();
    await expect(betaReason).toBeVisible();
    await expect(betaReason).toHaveText("1 artifact has a new version from the last 7 days that nobody has opened or commented on.");
    await page.mouse.move(0, 0);
    await row("Default").getByRole("link").focus();
    await expect(row("Default").getByRole("tooltip")).toHaveText("1 open comment thread.");
    await expect(row("Default").getByRole("link")).toHaveAccessibleDescription("1 open comment thread.");
    // Projects with the same name show their IDs.
    await expect(list.getByText(`ID ${seeded.twinOne}`)).toBeVisible();
    await expect(list.getByText(`ID ${seeded.twinTwo}`)).toBeVisible();

    // The chosen project's figures equal its summary.
    const expectFigures = async (projectId: string) => {
      const summary = byId.get(projectId);
      if (summary === undefined) throw new Error(`No summary for ${projectId}.`);
      await expect(figure(page, "Status", "Artifacts / versions")).toHaveText(`${summary.artifactCount} / ${summary.versionCount}`);
      await expect(figure(page, "Status", "Open threads")).toHaveText(shown(summary.openThreads));
      await expect(figure(page, "Status", "Stored")).toHaveText(formatBytes(summary.logicalBytes));
      await expect(figure(page, "Status", "Dispatches in progress")).toHaveText(shown(summary.inProgressDispatches));
      await expect(figure(page, "Status", "Failed dispatches")).toHaveText(shown(summary.failedDispatches));
      await expect(figure(page, "Status", "Git history")).toHaveText(summary.gitHistory.state === "disabled" ? "Off" : /.+/u);
      await expect(figure(page, "Status", "Archived files")).toHaveText(shown(summary.archivedArtifacts));
      if (summary.latestVersionAt === null) await expect(figure(page, "Status", "Last published")).toHaveText("None");
      else await expect(figure(page, "Status", "Last published")).toHaveAttribute("title", /\d/u);
    };
    await expectFigures("prj_default");
    await row("Gamma").getByRole("link").click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=${seeded.gamma}`);
    await expect(page.getByRole("heading", {level: 2, name: "Gamma"})).toBeVisible();
    await expectFigures(seeded.gamma);
    await page.reload();
    await expect(page.getByRole("heading", {level: 2, name: "Gamma"})).toBeVisible();
    await expectFigures(seeded.gamma);
    await page.goBack();
    await expect(page.getByRole("heading", {level: 2, name: "Default"})).toBeVisible();

    // Keyboard-reached links open the project's dashboard and its Files list, and keep the scope.
    const actions = page.getByRole("navigation", {name: "Project actions"});
    await expect(actions.getByRole("link", {name: "Open in Home"})).toHaveAttribute("href", "/review/dashboard?project=prj_default");
    await expect(actions.getByRole("link", {name: "Open in Files"})).toHaveAttribute("href", "/review/files?project=prj_default");
    await expect(actions.getByRole("link", {name: "Project settings"})).toHaveAttribute("href", "/review/settings/projects/prj_default");
    await actions.getByRole("link", {name: "Open in Home"}).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${server.baseUrl}/review/dashboard?project=prj_default`);
    await page.reload();
    await expect(page).toHaveURL(`${server.baseUrl}/review/dashboard?project=prj_default`);
    // Home opens at its own default window: the projects page's figures are whole-history.
    await expect(page.getByRole("button", {name: "30 days"})).toHaveAttribute("aria-pressed", "true");
    await page.goBack();
    await actions.getByRole("link", {name: "Open in Files"}).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${server.baseUrl}/review/files?project=prj_default`);
    await page.reload();
    await expect(page.getByRole("row").filter({hasText: "Quarterly report"})).toBeVisible();
    await expect(page).toHaveURL(`${server.baseUrl}/review/files?project=prj_default`);
    await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
    await expect(page.getByRole("heading", {level: 2, name: "Default"})).toBeVisible();

    expect(await accessibilityViolations(page, "main")).toEqual([]);
    await capture(page, "projects-en-dark-1440");
    await page.locator(".as-topbar").getByRole("button", {name: "Use light theme"}).click();
    await expect(page.locator("html")).toHaveAttribute("data-review-theme", "dawn");
    expect(await accessibilityViolations(page, "main")).toEqual([]);
    await capture(page, "projects-en-light-1440");

    // Traditional Chinese, both themes, at 1440 and 390 pixels.
    for (const theme of ["dawn", "moon"] as const) {
      for (const width of [1440, 390]) {
        // eslint-disable-next-line no-await-in-loop
        const context = await browser.newContext({viewport: {height: 900, width}});
        try {
          // eslint-disable-next-line no-await-in-loop
          await context.addInitScript((value) => window.localStorage.setItem("artifact-review-theme", value), theme);
          // eslint-disable-next-line no-await-in-loop
          const zh = await context.newPage();
          // eslint-disable-next-line no-await-in-loop
          await zh.goto(`${server.baseUrl}/review/projects?project=prj_default`);
          // eslint-disable-next-line no-await-in-loop
          await expect(zh.getByRole("heading", {level: 1, name: "專案", exact: true})).toBeVisible();
          const zhList = zh.getByRole("navigation", {name: "專案", exact: true});
          // eslint-disable-next-line no-await-in-loop
          await expect(zhList.locator(".as-projects__status")).toContainText(["有未解決留言", "待審閱", "正常", "已歸檔"]);
          for (const label of ["Artifact／版本", "最後發布", "未解決留言串", "已儲存", "進行中派工", "失敗派工", "Git 歷史", "已歸檔檔案"]) {
            // eslint-disable-next-line no-await-in-loop
            await expect(zh.locator('dl[aria-label="狀態條件"]').getByRole("term").filter({hasText: new RegExp(`^${label}$`, "u")})).toHaveCount(1);
          }
          // eslint-disable-next-line no-await-in-loop
          await expect(figure(zh, "狀態條件", "未解決留言串")).toHaveText(String(byId.get("prj_default")?.openThreads));
          // eslint-disable-next-line no-await-in-loop
          await expectNoSidewaysScroll(zh);
          // eslint-disable-next-line no-await-in-loop
          expect(await accessibilityViolations(zh, "main")).toEqual([]);
          // eslint-disable-next-line no-await-in-loop
          await capture(zh, `projects-zh-${theme === "dawn" ? "light" : "dark"}-${width}`);
        } finally {
          // eslint-disable-next-line no-await-in-loop
          await context.close();
        }
      }
    }
    for (const theme of ["dawn", "moon"] as const) {
      // eslint-disable-next-line no-await-in-loop
      const context = await englishContext(browser, {viewport: {height: 844, width: 390}});
      try {
        // eslint-disable-next-line no-await-in-loop
        await context.addInitScript((value) => window.localStorage.setItem("artifact-review-theme", value), theme);
        // eslint-disable-next-line no-await-in-loop
        const narrow = await context.newPage();
        // eslint-disable-next-line no-await-in-loop
        await narrow.goto(`${server.baseUrl}/review/projects?project=prj_default`);
        // eslint-disable-next-line no-await-in-loop
        await expect(narrow.getByRole("heading", {level: 2, name: "Default"})).toBeVisible();
        // eslint-disable-next-line no-await-in-loop
        await expectNoSidewaysScroll(narrow);
        // eslint-disable-next-line no-await-in-loop
        await capture(narrow, `projects-en-${theme === "dawn" ? "light" : "dark"}-390`);
      } finally {
        // eslint-disable-next-line no-await-in-loop
        await context.close();
      }
    }
  });

  test("PST-004-F, DSH-008-F: loading shows no figures or status, a failed read offers retry, no projects and an unknown project have their own states, and without the capability no status words appear", async ({browser}) => {
    const {page, server} = fixture;
    await publish(fixture, "Loading report", "pst-004-f-loading");

    // While the summaries load, the page is busy and shows no figure and no status word.
    const {promise: held, resolve: release} = Promise.withResolvers<void>();
    await page.route("**/api/v1/project-summaries", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`${server.baseUrl}/review/projects`);
    await expect(page.getByRole("heading", {name: "Loading projects…"})).toBeVisible();
    await expect(page.locator("[aria-busy=true]")).toHaveCount(1);
    await expect(page.locator(".as-projects__status, .as-projects__totals, .as-projects__figures")).toHaveCount(0);
    await capture(page, "projects-en-dark-1440-loading");
    release();
    await expect(page.locator(".as-projects__figures")).toBeVisible();
    await page.unroute("**/api/v1/project-summaries");

    // A failed read shows an error with retry, never zeros; retry reads again.
    let failures = 1;
    await page.route("**/api/v1/project-summaries", async (route) => {
      if (failures > 0) {
        failures -= 1;
        await route.fulfill({json: {error: {code: "INTERNAL_ERROR", message: "Summaries failed."}}, status: 500});
        return;
      }
      await route.continue();
    });
    await page.reload();
    await expect(page.getByRole("heading", {name: "Request failed"})).toBeVisible();
    await expect(page.locator(".as-projects__status, .as-projects__totals, .as-projects__figures")).toHaveCount(0);
    await capture(page, "projects-en-dark-1440-error");
    await page.getByRole("button", {name: "Try again"}).click();
    await expect(page.locator(".as-projects__figures")).toBeVisible();
    await page.unroute("**/api/v1/project-summaries");

    // An unknown project in the address says Project not found and shows no other project's figures.
    await page.goto(`${server.baseUrl}/review/projects?project=prj_missing`);
    await expect(page.getByRole("heading", {name: "Project not found"})).toBeVisible();
    await expect(page.locator(".as-projects__figures")).toHaveCount(0);

    // An installation without projects shows its own empty state.
    await page.route("**/api/v1/project-summaries", (route) => route.fulfill({json: {
      generatedAt: new Date().toISOString(),
      projects: [],
      totals: {projects: 0, awaitingReviewProjects: 0, needsAttentionProjects: 0, archivedArtifacts: 0, openThreads: 0, logicalBytes: 0},
    }}));
    await page.goto(`${server.baseUrl}/review/projects`);
    await expect(page.getByRole("heading", {name: "No projects yet"})).toBeVisible();
    await expect(page.locator(".as-projects__totals, .as-projects__figures")).toHaveCount(0);
    await capture(page, "projects-en-dark-1440-empty");
    await page.unroute("**/api/v1/project-summaries");

    // A deployment without project summaries lists projects with no status word and no figure.
    const context = await englishContext(browser, {viewport: {height: 900, width: 1440}});
    try {
      await context.route("**/api/v1/session", async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({response});
          return;
        }
        const body = z.object({capabilities: z.object({}).loose()}).loose().parse(await response.json());
        await route.fulfill({response, json: {...body, capabilities: {...body.capabilities, projectSummaries: false, archive: false}}});
      });
      const bare = await context.newPage();
      await bare.goto(`${server.baseUrl}/review/projects`);
      await expect(bare.getByText("Project status unavailable")).toBeVisible();
      await expect(bare.getByRole("navigation", {name: "Projects", exact: true}).getByRole("link", {name: /^Default/u})).toBeVisible();
      await expect(bare.locator(".as-projects__status, .as-projects__totals, .as-projects__figures")).toHaveCount(0);
      await expect(bare.getByRole("row").filter({hasText: "Loading report"})).toBeVisible();
      await bare.getByRole("checkbox", {name: "Select Loading report"}).check();
      await expect(bare.getByRole("toolbar", {name: "Selected files"})).toBeVisible();
      // No archive capability: no archive affordance.
      await expect(bare.getByRole("button", {name: "Archive", exact: true})).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("ARV-008-F (projects page part): archive leaves with Undo, a batch lists each failure in plain words, and a reader without management sees no archive action", async ({browser}) => {
    const {page, server} = fixture;
    const kept = await publish(fixture, "Kept report", "arv-008-kept");
    const held = await publish(fixture, "Held report", "arv-008-held");
    const filed = await publish(fixture, "Filed report", "arv-008-filed");
    const beta = await createProject(fixture, "Beta", "arv-008-beta");
    const incoming = await publish(fixture, "Incoming report", "arv-008-incoming", beta);

    // A queued dispatch holds Held report's thread.
    const thread = await createThreadOverApi(fixture, {
      artifactId: held.artifact.id, body: "Agent, look.", idempotencyKey: "arv-008-thread-0123456789", versionId: held.version.id,
    });
    const cookies = await signInAdministrator(server, fixture.installation);
    const token = await issueApiKey(server, cookies, ["agent:connect"], "ARV-008 bridge key");
    const agent = await new ApiClient(server, token).registerAgent({
      agentSessionId: "arv-008-session", connectionKey: "arv-008-connection-key", displayName: "Helper", workingDirectory: "/work/helper",
    });
    const dispatched = await fetch(`${server.baseUrl}/api/v1/agent-dispatches`, {
      body: JSON.stringify({agentId: agent.id, projectId: "prj_default", threadIds: [thread.id]}),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-dispatch"),
      method: "POST",
    });
    expect(dispatched.status).toBe(201);

    // Filed report sits in a folder that is archived after the page loads.
    const foldersUrl = `${server.baseUrl}/api/v1/projects/prj_default/folders`;
    const folderResponse = await fetch(foldersUrl, {
      body: JSON.stringify({name: "Done"}), headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-folder"), method: "POST",
    });
    const {folder} = createdFolderSchema.parse(await folderResponse.json());
    const moved = await fetch(`${server.baseUrl}/api/v1/batch`, {
      body: JSON.stringify({
        operation: "move", idempotencyKey: "arv-008-into-folder-0123456789", params: {toFolderId: folder.id},
        items: [{kind: "artifact", projectId: "prj_default", artifactId: filed.artifact.id, expectedCurrentVersionId: filed.version.id}],
      }),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-into-folder"),
      method: "POST",
    });
    expect(moved.status).toBe(200);

    await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
    const files = page.getByRole("region", {name: "Files"});
    await expect(files.getByRole("row").filter({hasText: "Kept report"})).toBeVisible();

    // Archive one file: it leaves the list with an Undo notice, and Undo brings it back.
    await files.getByRole("checkbox", {name: "Select Kept report"}).check();
    await files.getByRole("toolbar", {name: "Selected files"}).getByRole("button", {name: "Archive", exact: true}).click();
    const notice = files.getByRole("status").filter({hasText: "Archived 1 file."});
    await expect(notice).toBeVisible();
    await expect(files.getByRole("row").filter({hasText: "Kept report"})).toHaveCount(0);
    await expect(page.locator('dl[aria-label="Status"] > div').filter({hasText: "Archived files"}).getByRole("definition")).toHaveText("1");
    await notice.getByRole("button", {name: "Undo"}).click();
    await expect(files.getByRole("status")).toContainText("Returned 1 file.");
    await expect(files.getByRole("row").filter({hasText: "Kept report"})).toBeVisible();
    const keptRead = await fetch(`${server.baseUrl}/api/v1/artifacts/${kept.artifact.id}?projectId=prj_default`, {headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-kept-read")});
    expect(z.object({artifact: z.object({archive: z.unknown().optional()}).loose()}).parse(await keptRead.json()).artifact.archive).toBeUndefined();

    // The folder is archived while the page still lists Filed report.
    const archivedFolder = await fetch(`${foldersUrl}/${folder.id}/archive`, {
      body: JSON.stringify({expectedRevision: folder.revision + 1}),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-folder-archive"),
      method: "POST",
    });
    if (archivedFolder.status !== 200) {
      const retried = await fetch(`${foldersUrl}/${folder.id}/archive`, {
        body: JSON.stringify({expectedRevision: folder.revision}),
        headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-folder-archive-2"),
        method: "POST",
      });
      expect(retried.status).toBe(200);
    }

    // A batch with a dispatch-held item and an item below an archived folder names each failure in plain words.
    await files.getByRole("checkbox", {name: "Select Held report"}).check();
    await files.getByRole("checkbox", {name: "Select Filed report"}).check();
    await files.getByRole("toolbar", {name: "Selected files"}).getByRole("button", {name: "Move to project"}).click();
    const move = page.getByRole("dialog", {name: "Move to project"});
    await chooseOption(move.getByRole("combobox", {name: "Destination project"}), {label: "Beta"});
    await move.getByRole("button", {name: "Move", exact: true}).click();
    const result = page.getByRole("dialog", {name: "2 files could not be changed"});
    await expect(result).toBeVisible();
    await expect(result.getByRole("listitem").filter({hasText: "Held report"})).toContainText("An agent is working on its comments.");
    await expect(result.getByRole("listitem").filter({hasText: "Filed report"})).toContainText(/archived/u);
    expect(await accessibilityViolations(page, "[role=dialog]")).toEqual([]);
    await result.getByRole("button", {name: "Close", exact: true}).first().click();

    // Add files: move Incoming report here from Beta; versions and comments come with it.
    await files.getByRole("button", {name: /Add files/u}).click();
    const add = page.getByRole("dialog", {name: "Add files"});
    await chooseOption(add.getByRole("combobox", {name: "Source project"}), {label: "Beta"});
    await add.getByRole("checkbox", {name: "Incoming report"}).check();
    await add.getByRole("button", {name: "Move here"}).click();
    await expect(files.getByRole("status")).toContainText("Added 1 file to this project.");
    await expect(files.getByRole("row").filter({hasText: "Incoming report"})).toBeVisible();
    const incomingRead = await fetch(`${server.baseUrl}/api/v1/artifacts/${incoming.artifact.id}?projectId=prj_default`, {
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-incoming-read"),
    });
    expect(incomingRead.status).toBe(200);

    // Upload adds a new artifact to this project.
    await files.getByRole("button", {name: /Add files/u}).click();
    await add.getByRole("button", {name: "Upload"}).click();
    await add.getByLabel("Choose files").setInputFiles({buffer: Buffer.from("<h1>Uploaded</h1>"), mimeType: "text/html", name: "uploaded.html"});
    await add.getByRole("button", {name: "Upload files"}).click();
    await expect(files.getByRole("status")).toContainText("Uploaded 1 file.");
    await expect(files.getByRole("row").filter({hasText: "uploaded.html"})).toBeVisible();

    // At 390 pixels the page and its file table do not scroll sideways.
    await page.setViewportSize({height: 844, width: 390});
    await expectNoSidewaysScroll(page);

    // A reader without artifact management sees no archive, move or trash action.
    const context = await englishContext(browser, {viewport: {height: 900, width: 1440}});
    try {
      await context.route("**/api/v1/session", async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({response});
          return;
        }
        const body = z.object({principal: z.object({}).loose()}).loose().parse(await response.json());
        await route.fulfill({response, json: {...body, principal: {...body.principal, kind: "service", capabilities: ["artifact:read"]}}});
      });
      const reader = await context.newPage();
      await reader.goto(`${server.baseUrl}/review/projects?project=prj_default`);
      await expect(reader.getByRole("row").filter({hasText: "Kept report"})).toBeVisible();
      await expect(reader.getByRole("checkbox")).toHaveCount(0);
      await expect(reader.getByRole("button", {name: "Archive", exact: true})).toHaveCount(0);
      await expect(reader.getByRole("button", {name: /Add files/u})).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("ARV-008-B (projects page part): 顯示已歸檔 lists archived files with their mark, kept in the address across a reload, 只看已歸檔 narrows to them, and unarchive returns one", async ({browser}) => {
    const {page, server} = fixture;
    await publish(fixture, "Kept report", "arv-008-b-kept");
    const old = await publish(fixture, "Old notes", "arv-008-b-old");
    const archived = await fetch(`${server.baseUrl}/api/v1/artifacts/${old.artifact.id}/archive`, {
      body: JSON.stringify({projectId: "prj_default", expectedCurrentVersionId: old.version.id}),
      headers: apiHeaders(fixture.installation, "key-0123456789-arv-008-b-archive"),
      method: "POST",
    });
    expect(archived.status).toBe(200);
    const beta = await createProject(fixture, "Beta", "arv-008-b-beta");

    await page.goto(`${server.baseUrl}/review/projects?project=prj_default`);
    const files = page.getByRole("region", {name: "Files"});
    const archivedGroup = files.getByRole("group", {name: "Archived files"});
    const showArchived = archivedGroup.getByRole("button", {name: "Show archived", exact: true});
    const onlyArchived = archivedGroup.getByRole("button", {name: "Archived only", exact: true});
    const row = (name: string) => files.getByRole("row").filter({hasText: name});

    // Archived files stay out until asked for.
    await expect(row("Kept report")).toBeVisible();
    await expect(row("Old notes")).toHaveCount(0);
    await expect(showArchived).toHaveAttribute("aria-pressed", "false");
    await expect(onlyArchived).toHaveCount(0);

    // 顯示已歸檔: archived rows join the list with their mark, kept in the address.
    await showArchived.click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=prj_default&archived=include`);
    await expect(row("Old notes")).toBeVisible();
    await expect(row("Old notes").locator(".as-files-archived-mark")).toHaveText("Archived");
    await expect(row("Kept report").locator(".as-files-archived-mark")).toHaveCount(0);
    await page.reload();
    await expect(showArchived).toHaveAttribute("aria-pressed", "true");
    await expect(row("Old notes")).toBeVisible();

    // Choosing another project keeps the choice.
    await page.getByRole("navigation", {name: "Projects", exact: true}).getByRole("link", {name: /^Beta/u}).click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=${beta}&archived=include`);
    await page.goBack();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=prj_default&archived=include`);
    await expect(row("Old notes")).toBeVisible();

    // 只看已歸檔 narrows to archived files; with every selected row archived the bar offers Unarchive only.
    await onlyArchived.click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=prj_default&archived=only`);
    await expect(row("Kept report")).toHaveCount(0);
    await files.getByRole("checkbox", {name: "Select Old notes"}).check();
    const selection = files.getByRole("toolbar", {name: "Selected files"});
    await expect(selection.getByRole("button", {name: "Archive", exact: true})).toHaveCount(0);
    await selection.getByRole("button", {name: "Unarchive", exact: true}).click();
    await expect(files.getByRole("status")).toContainText("Returned 1 file.");
    await expect(row("Old notes")).toHaveCount(0);

    // Turning the toggle off drops both filters from the address.
    await showArchived.click();
    await expect(page).toHaveURL(`${server.baseUrl}/review/projects?project=prj_default`);
    await expect(row("Old notes")).toBeVisible();
    await expect(row("Old notes").locator(".as-files-archived-mark")).toHaveCount(0);

    // The Chinese interface names the toggle 顯示已歸檔 and the filter 只看已歸檔.
    const chinese = await browser.newContext({viewport: {height: 900, width: 1440}});
    try {
      const reader = await chinese.newPage();
      await reader.goto(`${server.baseUrl}/review/projects?project=prj_default`);
      const group = reader.getByRole("group", {name: "已歸檔的檔案"});
      await group.getByRole("button", {name: "顯示已歸檔", exact: true}).click();
      await expect(group.getByRole("button", {name: "只看已歸檔", exact: true})).toBeVisible();
    } finally {
      await chinese.close();
    }

    // Without the archive capability there is no toggle and the address is ignored.
    const context = await englishContext(browser, {viewport: {height: 900, width: 1440}});
    try {
      await context.route("**/api/v1/session", async (route) => {
        const response = await route.fetch();
        const body = z.object({capabilities: z.object({}).loose()}).loose().parse(await response.json());
        await route.fulfill({response, json: {...body, capabilities: {...body.capabilities, archive: false}}});
      });
      const reader = await context.newPage();
      await reader.goto(`${server.baseUrl}/review/projects?project=prj_default&archived=only`);
      await expect(reader.getByRole("row").filter({hasText: "Kept report"})).toBeVisible();
      await expect(reader.getByRole("button", {name: "Show archived", exact: true})).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
