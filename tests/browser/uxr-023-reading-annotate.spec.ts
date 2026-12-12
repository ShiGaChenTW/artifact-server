import {expect, test, type FrameLocator, type Page} from "@playwright/test";

import {publishNew, type PublishResponse} from "../support/publishing.js";
import {localLogin, openDrawer, startBrowserFixture, stopBrowserFixture, type BrowserFixture} from "./browser-fixture.js";
import {createThreadOverApi, listThreadsOverApi} from "./comment-api.js";

/*
 * UXR-023 browser proof: Review has one Reading/Annotate choice. Reading keeps
 * the artifact live and starts no comment; Annotate is the board with
 * annotation armed.
 */
const artifact = `<!doctype html><html lang="en"><title>Mode report</title><body>
<h1>Mode report</h1>
<p id="target">Target paragraph for review</p>
<button id="act" type="button" onclick="this.dataset.count = String(Number(this.dataset.count || 0) + 1)">Act</button>
<a id="first-link" href="#first" onclick="document.body.dataset.link = this.id; return false">First link</a>
<a id="second-link" href="#second" onclick="document.body.dataset.link = this.id; return false">Second link</a>
<section id="first" style="min-height:400px">First</section>
<section id="second" style="min-height:400px">Second</section>
</body></html>`;

async function publish(fixture: BrowserFixture): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: artifact,
    idempotencyKey: "uxr-023-mode-report",
    name: "Mode report",
  })).body;
}

/** The Review shell frame and, inside it, the sandboxed artifact document. */
interface ReviewFrames {
  readonly document: FrameLocator;
  readonly shell: FrameLocator;
}

function frames(page: Page): ReviewFrames {
  const shell = page.frameLocator(".as-artifact-frame");
  return {shell, document: shell.frameLocator("iframe")};
}

async function openReview(page: Page, published: PublishResponse, thread?: string): Promise<void> {
  const url = new URL(published.links.review);
  url.searchParams.delete("view");
  if (thread !== undefined) url.searchParams.set("thread", thread);
  await page.goto(url.href);
  await expect(frames(page).document.locator("#target")).toBeVisible();
}

const modeButton = (page: Page, name: "Reading" | "Annotate") =>
  page.getByRole("group", {name: "Review mode"}).getByRole("button", {name, exact: true});

test.describe("UXR-023 Reading and Annotate", () => {
  let fixture: BrowserFixture;
  test.beforeEach(async ({browser}) => {
    fixture = await startBrowserFixture(browser);
    await fixture.page.setViewportSize({width: 1440, height: 900});
    await localLogin(fixture);
  });
  test.afterEach(async () => {await stopBrowserFixture(fixture);});

  test("UXR-023-B: one toggle; Reading is live and starts no comment, Annotate comments and holds links; Escape and reload", async () => {
    const {page} = fixture;
    const published = await publish(fixture);
    await openReview(page, published);
    const {shell, document} = frames(page);

    // One group, two choices; the older toggles are gone.
    await expect(page.getByRole("group", {name: "Review mode"}).getByRole("button")).toHaveCount(2);
    await expect(page.getByRole("button", {name: /^(?:Review board|Annotate mode|Interact mode)$/u})).toHaveCount(0);
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".as-app")).toHaveAttribute("data-board-mode", "false");

    // Reading: controls act and links navigate; nothing opens a composer.
    await document.locator("#act").click();
    await expect(document.locator("#act")).toHaveAttribute("data-count", "1");
    await document.locator("#first-link").click();
    await expect(document.locator("body")).toHaveAttribute("data-link", "first-link");
    await document.locator("#target").click();
    await document.locator("#target").selectText();
    await expect(shell.getByPlaceholder("Add a comment...")).toHaveCount(0);
    await openDrawer(page, "comments");
    const drawer = page.locator("#review-comments-drawer");
    await expect(drawer.locator("[data-new-thread-composer]")).toHaveCount(0);
    await expect(drawer.getByText("Comments can't be started while reading.", {exact: false})).toBeVisible();

    // The drawer's own switch goes to Annotate: the board with annotation armed.
    await drawer.getByRole("button", {name: "Switch to Annotate"}).click();
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".as-app")).toHaveAttribute("data-board-mode", "true");
    await expect(page.locator(".as-board__controls")).toBeVisible();
    await expect(drawer.locator("[data-new-thread-composer]")).toHaveCount(1);
    await document.locator("#act").click();
    await expect(shell.getByPlaceholder("Add a comment...")).toBeVisible();
    await expect(document.locator("#act")).toHaveAttribute("data-count", "1");
    await shell.getByPlaceholder("Add a comment...").press("Escape");
    await expect(shell.getByPlaceholder("Add a comment...")).toHaveCount(0);
    await document.locator("#second-link").click();
    await expect(shell.getByPlaceholder("Add a comment...")).toBeVisible();
    await expect(document.locator("body")).toHaveAttribute("data-link", "first-link");
    await shell.getByPlaceholder("Add a comment...").fill("Annotate starts a comment");
    await shell.getByRole("button", {name: "Save"}).click();
    await expect(drawer.getByRole("article").filter({hasText: "Annotate starts a comment"})).toBeVisible();

    // Escape: a dialog, then the open drawer, close first; Escape never switches
    // the mode, the A key does.
    await page.locator(".as-preview-panel").focus();
    await page.keyboard.press("?");
    const sheet = page.getByRole("dialog", {name: "Keyboard shortcuts"});
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator(".as-app")).toHaveAttribute("data-right-drawer", "none");
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("a");
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("a");
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");

    // The choice survives a reload.
    await page.reload();
    await expect(document.locator("#target")).toBeVisible();
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("artifact-review-mode"))).toBe("annotate");
    await modeButton(page, "Reading").click();
    await page.reload();
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");

    // A thread deep link opens that thread, in Reading, with replies available.
    const thread = await createThreadOverApi(fixture, {
      anchor: {htmlAnchor: {selector: "#target", tagName: "P", text: "Target paragraph for review"}, originalText: "Target paragraph for review"},
      artifactId: published.artifact.id,
      body: "Deep-linked thread",
      idempotencyKey: "uxr-023-deep-link",
      path: "index.html",
      versionId: published.version.id,
    });
    await openReview(page, published, thread.id);
    const linked = drawer.getByRole("article").filter({hasText: "Deep-linked thread"});
    await expect(linked).toBeVisible();
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");
    await linked.focus();
    await linked.getByRole("button", {name: "Reply", exact: true}).click();
    await expect(linked.getByRole("textbox", {name: "Reply", exact: true})).toBeVisible();
  });

  test("UXR-023-F: unreadable storage starts in Reading, an unstorable choice holds for the tab, and a frame submission while reading is refused", async () => {
    const {page} = fixture;
    const published = await publish(fixture);

    // An unknown stored value and the earlier board key both resolve sensibly.
    await page.evaluate(() => localStorage.setItem("artifact-review-mode", "board"));
    await openReview(page, published);
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => {
      localStorage.removeItem("artifact-review-mode");
      localStorage.setItem("artifact-review-board", "board");
    });
    await page.reload();
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    await modeButton(page, "Reading").click();
    expect(await page.evaluate(() => [localStorage.getItem("artifact-review-mode"), localStorage.getItem("artifact-review-board")]))
      .toEqual(["reading", null]);

    // Storage that throws on write: Annotate still applies for this tab.
    await page.evaluate(() => {Storage.prototype.setItem = () => {throw new Error("storage unavailable");};});
    await modeButton(page, "Annotate").click();
    await expect(modeButton(page, "Annotate")).toHaveAttribute("aria-pressed", "true");
    await modeButton(page, "Reading").click();
    await expect(modeButton(page, "Reading")).toHaveAttribute("aria-pressed", "true");

    // Storage that throws on every read and write: Reading, in the default
    // Traditional Chinese interface, since the stored language is unreadable too.
    await page.addInitScript(() => {
      if (window.top !== window) return;
      Object.defineProperty(window, "localStorage", {get: () => {throw new Error("Storage blocked");}});
    });
    await page.reload();
    await expect(frames(page).document.locator("#target")).toBeVisible();
    const blockedModes = page.getByRole("group", {name: "審閱模式"});
    await expect(blockedModes.getByRole("button", {name: "閱讀", exact: true})).toHaveAttribute("aria-pressed", "true");
    await blockedModes.getByRole("button", {name: "標註", exact: true}).click();
    await expect(blockedModes.getByRole("button", {name: "標註", exact: true})).toHaveAttribute("aria-pressed", "true");
    await blockedModes.getByRole("button", {name: "閱讀", exact: true}).click();
    await expect(blockedModes.getByRole("button", {name: "閱讀", exact: true})).toHaveAttribute("aria-pressed", "true");

    // A frame that submits a comment anyway while Reading creates no thread.
    const frame = page.frames().find((candidate) => candidate.url().endsWith("/review-frame"));
    if (frame === undefined) throw new Error("review frame is missing");
    // The shell answers a refused submission by repainting the frame's annotations.
    const refused = await frame.evaluate(() => new Promise<boolean>((resolve) => {
      window.addEventListener("message", (event) => {
        if (event.source === window.parent && JSON.stringify(event.data).includes('"type":"as-review-annotations"')) resolve(true);
      });
      window.parent.postMessage({
        anchor: null,
        body: "Forged while reading",
        originalText: "",
        type: "as-review-submit",
        v: 1,
      }, window.location.origin);
    }));
    expect(refused).toBe(true);
    await openDrawer(page, "comments");
    await expect(page.locator("#review-comments-drawer").getByText("閱讀時不能新增留言。", {exact: false})).toBeVisible();
    await expect(page.locator("#review-comments-drawer").getByRole("article")).toHaveCount(0);
    const threads = await listThreadsOverApi(fixture, published.artifact.id);
    expect(threads.map((thread) => thread.body)).not.toContain("Forged while reading");
  });

  test("UXR-023-F: a phone offers Reading only, says to annotate on a desktop, and keeps the stored Annotate choice for a wider window", async () => {
    const {page} = fixture;
    await openReview(page, await publish(fixture));
    const mode = page.getByRole("group", {name: "Review mode"});
    await mode.getByRole("button", {name: "Annotate", exact: true}).click();
    await expect(mode.getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");

    await page.setViewportSize({width: 390, height: 844});
    await expect(mode).toHaveCount(0);
    await expect(page.getByRole("note").filter({hasText: "Annotate on a desktop"})).toBeVisible();
    await expect(page.locator(".as-app")).toHaveAttribute("data-review-mode", "reading");
    await expect(page.getByRole("region", {name: "Document context"})).toHaveCount(0);
    // The reading board stays whole on a phone (UXR-030): grid, outline and a live artifact.
    await expect(page.locator(".as-board")).toHaveAttribute("data-enabled", "true");
    // Since UXR-046 the narrow outline opens from its trigger in the board controls.
    await page.locator(".as-board-outline__toggle").click();
    await expect(page.getByRole("navigation", {name: "Outline"})).toBeVisible();
    await page.keyboard.press("Escape");
    await frames(page).document.locator("#act").click();
    await expect(frames(page).document.locator("#act")).toHaveAttribute("data-count", "1");
    // Neither Escape nor A has a mode to switch to on a phone, and the comments drawer says why it has no composer.
    await page.keyboard.press("Escape");
    await page.keyboard.press("a");
    await expect(page.locator(".as-app")).toHaveAttribute("data-review-mode", "reading");
    await openDrawer(page, "comments");
    await expect(page.locator("#review-comments-drawer").getByText("Comments can't be started on a phone. Annotate on a desktop.")).toBeVisible();
    await expect(page.locator("#review-comments-drawer").getByRole("button", {name: "Switch to Annotate"})).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({animations: "disabled", path: "test-results/reading-annotate/phone-reading-dark-390.png"});

    // A wider window applies the stored choice again.
    await page.setViewportSize({width: 1440, height: 900});
    await expect(page.getByRole("group", {name: "Review mode"}).getByRole("button", {name: "Annotate", exact: true})).toHaveAttribute("aria-pressed", "true");
  });
});
