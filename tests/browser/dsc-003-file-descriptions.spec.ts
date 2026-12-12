import {expect, test} from "@playwright/test";

import {apiHeaders} from "../support/runtime-harness.js";
import {chooseAnnotate, localLogin, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";
import {
  infoPanel,
  infoTrigger,
  openReviewOn,
  publishNextPage,
  publishPage,
  readDescriptionOverApi,
  setDescriptionOverApi,
} from "./description-api.js";

/*
 * DSC-003 browser proof (file-descriptions-spec.md §5): file lists show the
 * short description under the name, and the Review information panel shows,
 * edits and confirms both descriptions.
 */
test.describe("DSC-003 file descriptions in the web application", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 900});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("DSC-003-B: Home and Files show the short description; Info and I open the panel with both texts, anchor and author; editing saves both with live counters; Still accurate clears a stale notice", async () => {
    const {page} = fixture;
    const fresh = await publishPage(fixture, {heading: "Fresh report", key: "browser-dsc-003-b-fresh", name: "Fresh report"});
    await setDescriptionOverApi(fixture, {
      artifactId: fresh.artifact.id, expectedCurrentVersionId: fresh.version.id, key: "browser-dsc-003-b-fresh-describe",
      short: "Revenue summary", long: "Why the quarter closed early.\nRead the second table first.",
    });
    const bare = await publishPage(fixture, {heading: "Bare report", key: "browser-dsc-003-b-bare", name: "Bare report"});
    const stale = await publishPage(fixture, {heading: "Stale report v1", key: "browser-dsc-003-b-stale", name: "Stale report"});
    await setDescriptionOverApi(fixture, {
      artifactId: stale.artifact.id, expectedCurrentVersionId: stale.version.id, key: "browser-dsc-003-b-stale-describe",
      short: "Launch checklist", long: "The steps before launch.",
    });
    const staleV2 = await publishNextPage(fixture, {
      artifactId: stale.artifact.id, expectedCurrentVersionId: stale.version.id, heading: "Stale report v2", key: "browser-dsc-003-b-stale-v2",
    });

    // Files: a muted second line under the name, nothing for a file without one, a mark when stale.
    await page.goto(`${fixture.server.baseUrl}/review/files?project=prj_default`);
    const filesRow = (name: string) => page.locator(".as-files-table tr").filter({hasText: name});
    await expect(filesRow("Fresh report").locator(".as-file-description__text")).toHaveText("Revenue summary");
    await expect(filesRow("Fresh report").locator(".as-file-description__stale")).toHaveCount(0);
    await expect(filesRow("Bare report").locator(".as-file-description")).toHaveCount(0);
    await expect(filesRow("Stale report").locator(".as-file-description__text")).toHaveText("Launch checklist");
    await expect(filesRow("Stale report").locator(".as-file-description__stale")).toHaveText("May be outdated");
    const line = await filesRow("Fresh report").locator(".as-file-description__text").evaluate((element) => {
      const style = getComputedStyle(element);
      return {overflow: style.overflow, textOverflow: style.textOverflow, whiteSpace: style.whiteSpace};
    });
    expect(line).toEqual({overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"});

    // Home overview lists the same line.
    await page.goto(`${fixture.server.baseUrl}/review/dashboard/overview?project=prj_default`);
    const homeFiles = page.locator("section[aria-labelledby='dashboard-project-files-title']");
    await expect(homeFiles.locator("tr").filter({hasText: "Fresh report"}).locator(".as-file-description__text"))
      .toHaveText("Revenue summary");
    await expect(homeFiles.locator("tr").filter({hasText: "Bare report"}).locator(".as-file-description")).toHaveCount(0);
    expect(bare.artifact.id).not.toBe(fresh.artifact.id);

    // Review: the Info button opens the panel without reloading the preview.
    await openReviewOn(page, fresh, "Fresh report");
    const frame = page.locator(".as-artifact-frame");
    await frame.evaluate((element) => element.setAttribute("data-dsc-probe", "kept"));
    const trigger = infoTrigger(page);
    await expect(trigger).toHaveAttribute("aria-keyshortcuts", "I");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.click();
    const panel = infoPanel(page);
    await expect(panel).toBeVisible();
    // The panel names the real file, not the artifact title.
    await expect(panel.locator(".as-info-panel__name")).toHaveText(/^[\w.-]+\.html$/u);
    await expect(panel.locator(".as-info-panel__short")).toHaveText("Revenue summary");
    await expect(panel.locator(".as-info-panel__long")).toHaveText("Why the quarter closed early.\nRead the second table first.");
    await expect(panel.locator(".as-info-panel__meta")).toContainText("Written for v1 by ");
    await expect(page.locator(".as-artifact-frame[data-dsc-probe='kept']")).toHaveCount(1);
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    // I opens it in Reading and in Annotate alike, focusing its heading.
    await page.keyboard.press("i");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#review-version-drawer-title")).toBeFocused();
    await chooseAnnotate(page);
    await expect(panel).toBeVisible();
    await expect(panel.locator(".as-info-panel__short")).toHaveText("Revenue summary");
    await expect(page.locator(".as-artifact-frame[data-dsc-probe='kept']")).toHaveCount(1);

    // Edit both with live counters, then save.
    await panel.getByRole("button", {name: "Edit"}).click();
    const shortField = panel.getByLabel("Short description");
    const longField = panel.getByLabel("Long description");
    await shortField.fill("Revenue and margin");
    await expect(panel.locator(".as-info-panel__count").first()).toContainText("18 / 30");
    await longField.fill("Read the margin chart first.");
    await expect(panel.locator(".as-info-panel__count").nth(1)).toContainText("28 / 200");
    await panel.getByRole("button", {name: "Save"}).click();
    await expect(panel.locator(".as-info-panel__short")).toHaveText("Revenue and margin");
    await expect(panel.locator(".as-info-panel__long")).toHaveText("Read the margin chart first.");
    expect(await readDescriptionOverApi(fixture, fresh.artifact.id)).toMatchObject({
      short: "Revenue and margin", long: "Read the margin chart first.", versionId: fresh.version.id, stale: false,
    });

    // A stale description shows the notice; Still accurate moves its anchor and clears it.
    await openReviewOn(page, stale, "Stale report v2");
    await page.keyboard.press("i");
    await expect(panel.locator(".as-info-panel__stale"))
      .toContainText("This description was written for v1; the current version is v2. It may be outdated.");
    await panel.getByRole("button", {name: "Still accurate"}).click();
    await expect(panel.locator(".as-info-panel__stale")).toHaveCount(0);
    await expect(panel.locator(".as-info-panel__meta")).toContainText("Written for v2 by ");
    expect(await readDescriptionOverApi(fixture, stale.artifact.id)).toMatchObject({
      short: "Launch checklist", versionId: staleV2, stale: false,
    });
  });

  test("DSC-003-F: over-limit input disables save; a version conflict shows the reload message and stores nothing; I typed into a field does nothing; a reader without management sees no edit, confirm or request buttons", async () => {
    const {page} = fixture;
    const published = await publishPage(fixture, {heading: "Guarded report", key: "browser-dsc-003-f-page", name: "Guarded report"});
    await setDescriptionOverApi(fixture, {
      artifactId: published.artifact.id, expectedCurrentVersionId: published.version.id, key: "browser-dsc-003-f-describe",
      short: "Original summary", long: "Original reason.",
    });
    await openReviewOn(page, published, "Guarded report");
    const trigger = infoTrigger(page);
    const panel = infoPanel(page);
    await page.keyboard.press("i");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");

    // Over the limit: the counter says so and Save is disabled; nothing is truncated.
    await panel.getByRole("button", {name: "Edit"}).click();
    const shortField = panel.getByLabel("Short description");
    const save = panel.getByRole("button", {name: "Save"});
    await shortField.fill("x".repeat(31));
    await expect(panel.locator(".as-info-panel__count").first()).toContainText("31 / 30");
    await expect(panel.getByText("Keep it to 30 characters or fewer.")).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(shortField).toHaveValue("x".repeat(31));
    await shortField.fill("Short enough");
    await expect(save).toBeEnabled();
    await panel.getByLabel("Long description").fill("y".repeat(201));
    await expect(panel.locator(".as-info-panel__count").nth(1)).toContainText("201 / 200");
    await expect(save).toBeDisabled();
    await panel.getByLabel("Long description").fill("Fits.");

    // I typed into a field is text, not a shortcut: the panel stays open.
    await shortField.fill("");
    await shortField.press("i");
    await expect(shortField).toHaveValue("i");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");

    // A new version lands while editing: the save is refused, the message shows and the stored text is unchanged.
    await publishNextPage(fixture, {
      artifactId: published.artifact.id, expectedCurrentVersionId: published.version.id, heading: "Guarded report v2", key: "browser-dsc-003-f-v2",
    });
    await shortField.fill("Conflicting text");
    await save.click();
    await expect(panel.getByText("This file has a new version. Reopen the info panel.")).toBeVisible();
    expect(await readDescriptionOverApi(fixture, published.artifact.id)).toMatchObject({
      short: "Original summary", long: "Original reason.", versionId: published.version.id, stale: true,
    });
    // The panel reloaded the stored description, now stale against v2.
    await expect(panel.locator(".as-info-panel__short")).toHaveText("Original summary");
    await expect(panel.locator(".as-info-panel__stale")).toBeVisible();

    // Modifier keys are not the shortcut either.
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await page.locator("body").press("Shift+I");
    await page.locator("body").press("Control+i");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    // A reader without management permission (an archived project) sees the text and the notice only.
    const archived = await fetch(`${fixture.server.baseUrl}/api/v1/projects/prj_default/archive`, {
      headers: apiHeaders(fixture.installation, "dsc-003-f-archive"), method: "POST",
    });
    expect(archived.status).toBe(200);
    await page.reload();
    await expect(trigger).toBeVisible();
    await page.keyboard.press("i");
    await expect(panel.locator(".as-info-panel__short")).toHaveText("Original summary");
    await expect(panel.locator(".as-info-panel__stale")).toBeVisible();
    for (const name of ["Edit", "Still accurate", "Ask an agent to update", "Ask an agent to describe", "Write it yourself"]) {
      // eslint-disable-next-line no-await-in-loop
      await expect(panel.getByRole("button", {name})).toHaveCount(0);
    }
  });

  test("Traditional Chinese: the information panel copy, the short description in the Review catalog, I in the shortcut sheet and the palette command", async () => {
    const {page} = fixture;
    const bare = await publishPage(fixture, {heading: "Bare report", key: "browser-dsc-003-zh-bare", name: "Bare report"});
    const stale = await publishPage(fixture, {heading: "Stale report v1", key: "browser-dsc-003-zh-stale", name: "Stale report"});
    await setDescriptionOverApi(fixture, {
      artifactId: stale.artifact.id, expectedCurrentVersionId: stale.version.id, key: "browser-dsc-003-zh-stale-describe",
      short: "Launch checklist", long: "The steps before launch.",
    });
    await publishNextPage(fixture, {
      artifactId: stale.artifact.id, expectedCurrentVersionId: stale.version.id, heading: "Stale report v2", key: "browser-dsc-003-zh-stale-v2",
    });

    // Runs after the fixture's English script, so every later document stores Traditional Chinese.
    await fixture.context.addInitScript(() => {
      if (window.top !== window) return;
      try {
        window.localStorage.setItem("artifact-review-locale", "zh-TW");
      } catch {
        // A document without storage keeps the default language, which is Traditional Chinese.
      }
    });

    // Empty state.
    await openReviewOn(page, bare, "Bare report");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant-TW");
    const trigger = infoTrigger(page);
    const panel = infoPanel(page);
    // The title-bar button and its panel are 檔案資訊; 說明 reads as Help in zh-TW (round 3, Q11).
    await expect(trigger).toContainText("檔案資訊");
    await page.keyboard.press("i");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByText("還沒有說明", {exact: true})).toBeVisible();
    await expect(panel.getByRole("button", {name: "請 Agent 補說明", exact: true})).toBeVisible();
    await expect(panel.getByRole("button", {name: "自己寫", exact: true})).toBeVisible();

    // The Review catalog: the short description under the name with the stale mark; nothing for a file without one.
    await page.keyboard.press("t");
    const catalog = page.locator("#review-catalog-drawer");
    const card = (name: string) => catalog.locator(".as-artifact-card").filter({hasText: name});
    await expect(card("Stale report").locator(".as-file-description__text")).toHaveText("Launch checklist");
    await expect(card("Stale report").locator(".as-file-description__stale")).toHaveText("可能過時");
    await expect(card("Bare report")).toBeVisible();
    await expect(card("Bare report").locator(".as-file-description")).toHaveCount(0);

    // The stale notice and its confirm button.
    await openReviewOn(page, stale, "Stale report v2");
    await page.keyboard.press("i");
    await expect(panel.locator(".as-info-panel__stale")).toContainText("這段說明寫於 v1，目前是 v2，可能已過時");
    await expect(panel.getByRole("button", {name: "仍然適用", exact: true})).toBeVisible();
    await page.keyboard.press("i");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    // The shortcut sheet lists I for the panel.
    await page.keyboard.press("?");
    const sheet = page.getByRole("dialog", {name: "鍵盤快捷鍵"});
    await expect(sheet).toBeVisible();
    const infoRow = sheet.locator("dl > div").filter({has: page.locator("dt", {hasText: /^檔案資訊$/u})});
    await expect(infoRow.locator("kbd")).toHaveText("I");
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);

    // The command palette opens the panel.
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", {name: "指令列"});
    const search = palette.getByRole("searchbox");
    await search.fill("開啟資訊面板");
    await search.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(panel.locator(".as-info-panel__stale")).toContainText("這段說明寫於 v1，目前是 v2，可能已過時");
  });
});
