import {expect, type Page, test} from "@playwright/test";
import {z} from "zod";

import {ApiClient, issueApiKey, signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {apiHeaders} from "../support/runtime-harness.js";
import {
  localLogin, openDrawer, startBrowserFixture, stopBrowserFixture, type BrowserFixture,
} from "./browser-fixture.js";

/*
 * Batch 3 of the 21st component decisions (ARTSV-59.16 to 59.18): what the
 * existing journeys do not already prove about the figure cards, the activity
 * timeline and the shared folder tree. Real server, SQLite and disk.
 */

const projectId = "prj_default";
const createdFolderSchema = z.object({folder: z.object({id: z.string()})});

async function publish(fixture: BrowserFixture, name: string, key: string) {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1></html>`,
    idempotencyKey: `artsv-59-batch3-${key}`,
    name,
    projectId,
  })).body;
}

async function createFolder(fixture: BrowserFixture, name: string, parentFolderId: string | null = null): Promise<string> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/projects/${projectId}/folders`, {
    body: JSON.stringify({name, parentFolderId}),
    headers: apiHeaders(fixture.installation, `artsv-59-batch3-folder-${name}`),
    method: "POST",
  });
  expect(response.status).toBe(201);
  return createdFolderSchema.parse(await response.json()).folder.id;
}

async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
}

test.describe("ARTSV-59 batch 3 components", () => {
  test("ARTSV-59.16 ARTSV-59.17: figures show the window's change and line; activity reads as a day-grouped timeline", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      await publish(fixture, "Timeline one", "one");
      await publish(fixture, "Timeline two", "two");
      await localLogin(fixture);
      const {page} = fixture;
      await page.goto(`${fixture.server.baseUrl}/review/dashboard`);

      // Readings: the window's change beside the figure, a line where the window has a series.
      const readings = page.getByRole("region", {name: "Readings"});
      const artifacts = readings.locator(".as-stat").filter({has: page.locator("dt").getByText("Artifacts", {exact: true})});
      await expect(artifacts.locator(".as-stat__value")).toHaveText("2");
      await expect(artifacts.locator(".as-stat__change")).toContainText("+2");
      await expect(artifacts.locator(".as-stat__change")).toHaveAttribute("title", "2 new versions in this window");
      await expect(artifacts.locator("[data-slot=sparkline]")).toHaveCount(1);
      const threads = readings.locator(".as-stat").filter({has: page.locator("dt").getByText("Open threads", {exact: true})});
      await expect(threads.locator(".as-stat__change")).toContainText("±0");
      // A figure without a series in the window draws no line rather than a made-up one.
      const dispatches = readings.locator(".as-stat").filter({has: page.locator("dt").getByText("Dispatches", {exact: true})});
      await expect(dispatches.locator(".as-stat__change, [data-slot=sparkline]")).toHaveCount(0);

      // Activity: today's events under a Today heading, each row led by the actor's disc.
      const trail = page.getByRole("list", {name: "Activity trail"});
      await expect(trail.getByRole("heading", {level: 3, name: "Today"})).toBeVisible();
      await expect(trail.getByRole("heading", {name: "Yesterday"})).toHaveCount(0);
      const rows = trail.locator(".as-activity__row, .as-activity__summary");
      const rowCount = await rows.count();
      expect(rowCount).toBeGreaterThan(0);
      await expect(trail.locator(":is(.as-activity__row, .as-activity__summary) > .as-activity__avatar")).toHaveCount(rowCount);

      // All time has no start to compare against: the line stays, the change goes.
      await page.goto(`${fixture.server.baseUrl}/review/dashboard?window=all`);
      await expect(readings.locator(".as-stat__change")).toHaveCount(0);

      // Storage: the bytes across versions carry the window's change and line.
      await page.goto(`${fixture.server.baseUrl}/review/dashboard/storage`);
      const strip = page.getByRole("region", {name: "Storage readings"});
      await expect(strip.locator("[data-slot=stat-card]")).toHaveCount(4);
      await expect(strip.locator("[data-slot=sparkline]")).toHaveCount(1);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("ARTSV-59.18: one folder tree opens with the arrow keys in the Files column and in the move dialog", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const outer = await createFolder(fixture, "Outer");
      const inner = await createFolder(fixture, "Inner", outer);
      await createFolder(fixture, "Deep", inner);
      await publish(fixture, "Tree report", "tree");
      await localLogin(fixture);
      const {page} = fixture;
      await page.goto(`${fixture.server.baseUrl}/review/files?project=${projectId}`);
      const tree = page.getByRole("navigation", {name: "Folders"});

      // Right opens a folder, then steps into it; Left steps out, then closes it.
      await tree.getByRole("button", {name: "Outer", exact: true}).focus();
      await page.keyboard.press("ArrowRight");
      await expect(tree.getByRole("button", {name: "Hide folders in Outer"})).toHaveAttribute("aria-expanded", "true");
      await expect(tree.getByRole("button", {name: "Inner", exact: true})).toBeVisible();
      await expect.poll(() => focusedName(page)).toBe("Outer");
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => focusedName(page)).toBe("Inner");
      await page.keyboard.press("ArrowRight");
      await expect(tree.getByRole("button", {name: "Deep", exact: true})).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await expect.poll(() => focusedName(page)).toBe("Deep");
      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => focusedName(page)).toBe("Inner");
      await page.keyboard.press("ArrowLeft");
      await expect(tree.getByRole("button", {name: "Deep", exact: true})).toHaveCount(0);
      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => focusedName(page)).toBe("Outer");
      await page.keyboard.press("ArrowLeft");
      await expect(tree.getByRole("button", {name: "Inner", exact: true})).toHaveCount(0);
      await page.keyboard.press("Home");
      await expect.poll(() => focusedName(page)).toMatch(/Default/u);
      await page.keyboard.press("End");
      await expect.poll(() => focusedName(page)).toBe("Outer");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`folder=${outer}`, "u"));

      // The move dialog draws the same tree: a folder opens in place, choosing one moves there.
      await page.goto(`${fixture.server.baseUrl}/review/files?project=${projectId}`);
      await page.getByRole("checkbox", {name: "Select Tree report"}).click();
      await page.getByRole("toolbar", {name: "Selection actions"}).getByRole("button", {name: "Move…"}).click();
      const move = page.getByRole("dialog", {name: "Move 1 file"});
      await move.getByRole("button", {name: "Outer", exact: true}).focus();
      await page.keyboard.press("ArrowRight");
      await expect(move.getByRole("button", {name: "Inner", exact: true})).toBeVisible();
      await move.getByRole("button", {name: "Inner", exact: true}).click();
      await expect(move.getByRole("navigation", {name: "Location"})).toContainText("Inner");
      await expect(move.getByRole("button", {name: "Deep", exact: true})).toBeVisible();
      await move.getByRole("button", {name: "Move here"}).click();
      await expect(move).toBeHidden();
      await expect(page.getByText("Updated 1 file.")).toBeVisible();
    } finally {
      await stopBrowserFixture(fixture);
    }
  });

  test("ARTSV-59.22: many connected agents overlap as one group, and the ones past four are named on hover and focus", async ({browser}) => {
    const fixture = await startBrowserFixture(browser);
    try {
      const published = await publish(fixture, "Crowded review", "crowded");
      const cookies = await signInAdministrator(fixture.server, fixture.installation);
      const names = ["Ada", "Bea", "Cid", "Dee", "Eve", "Fay"];
      // One real bridge key and registration per agent, connected now.
      await Promise.all(names.map(async (name) => {
        const token = await issueApiKey(fixture.server, cookies, ["agent:connect"], `${name} bridge key`);
        await new ApiClient(fixture.server, token).registerAgent({
          agentSessionId: `session-${name}`,
          connectionKey: `artsv-59-batch3-${name}`,
          displayName: name,
          workingDirectory: `/work/${name}`,
        });
      }));
      await localLogin(fixture);
      const {page} = fixture;
      await page.goto(`${fixture.server.baseUrl}/review?project=${projectId}&artifact=${published.artifact.id}&version=${published.version.id}`);
      await openDrawer(page, "comments");
      const group = page.getByRole("group", {name: "Agent presence"});
      await expect(group).toHaveAttribute("data-overlap", "");
      // Four discs overlap; the rest fold into one +N control that names them.
      await expect(group.locator(":scope > button[aria-label]:not(.as-avatar-group__more)")).toHaveCount(4);
      const more = group.getByRole("button", {name: /^2 more: /u});
      await expect(more).toHaveText("+2");
      const overlap = await group.evaluate((element) => {
        const [first, second] = Array.from(element.children);
        if (first === undefined || second === undefined) return 0;
        return first.getBoundingClientRect().right - second.getBoundingClientRect().left;
      });
      expect(overlap).toBeGreaterThan(0);
      // The agents register concurrently, so which two fold into +2 depends on arrival order:
      // read the four shown discs and expect the control to name exactly the other two.
      const shownLabels = await group.locator(":scope > button[aria-label]:not(.as-avatar-group__more)")
        .evaluateAll((discs) => discs.map((disc) => disc.getAttribute("aria-label") ?? ""));
      const shown = names.filter((name) => shownLabels.some((label) => label.startsWith(name)));
      expect(shown).toHaveLength(4);
      const [hiddenA, hiddenB] = names.filter((name) => !shown.includes(name));
      const hiddenPair = new RegExp(`^(?:${hiddenA}, ${hiddenB}|${hiddenB}, ${hiddenA})$`, "u");
      // Hover shows the hidden names; the control's own name carries them for keyboard and screen readers.
      await more.hover();
      await expect(page.locator('[data-slot="tooltip"]')).toHaveText(hiddenPair);
      await expect(more).toHaveAccessibleName(new RegExp(`^2 more: (?:${hiddenA}, ${hiddenB}|${hiddenB}, ${hiddenA})$`, "u"));
      await page.mouse.move(0, 0);
      // A disc names its agent on keyboard focus, as it does on hover; the presence ring stays.
      const first = group.locator(":scope > button").first();
      await first.focus();
      await expect(page.getByRole("dialog").filter({hasText: new RegExp(shown.join("|"), "u")})).toBeVisible();
      await expect(first.locator("[data-presence-ring]")).toHaveCount(1);
    } finally {
      await stopBrowserFixture(fixture);
    }
  });
});
