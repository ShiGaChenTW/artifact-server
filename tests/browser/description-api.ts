import {expect, type Locator, type Page} from "@playwright/test";
import {z} from "zod";

import {apiHeaders} from "../support/runtime-harness.js";
import {publishNew, publishVersion, type PublishResponse} from "../support/publishing.js";
import type {BrowserFixture} from "./browser-fixture.js";

/** One description as every artifact read carries it (file-descriptions-spec.md §2). */
export const descriptionSchema = z.object({
  short: z.string().nullable(),
  long: z.string().nullable(),
  versionId: z.string(),
  authorPrincipalId: z.string(),
  updatedAt: z.string(),
  stale: z.boolean(),
}).nullable();
export type Description = z.infer<typeof descriptionSchema>;

const detailSchema = z.object({artifact: z.object({description: descriptionSchema})});

/** Publish one HTML page as a new artifact in the default project. */
export async function publishPage(
  fixture: BrowserFixture,
  input: {readonly heading: string; readonly key: string; readonly name: string},
): Promise<PublishResponse> {
  return (await publishNew(fixture.server, fixture.installation, {
    accessSetting: "account_required",
    content: `<!doctype html><html lang="en"><title>${input.name}</title><h1>${input.heading}</h1></html>`,
    idempotencyKey: input.key,
    name: input.name,
  })).body;
}

/** Publish the next version of a page; returns the new version id. */
export async function publishNextPage(
  fixture: BrowserFixture,
  input: {readonly artifactId: string; readonly expectedCurrentVersionId: string; readonly heading: string; readonly key: string},
): Promise<string> {
  const next = await publishVersion(fixture.server, fixture.installation, {
    artifactId: input.artifactId,
    content: `<!doctype html><html lang="en"><title>Next</title><h1>${input.heading}</h1></html>`,
    expectedCurrentVersionId: input.expectedCurrentVersionId,
    idempotencyKey: input.key,
  });
  return next.body.version.id;
}

/** Write both descriptions over HTTP, the way an agent or the CLI does. */
export async function setDescriptionOverApi(
  fixture: BrowserFixture,
  input: {
    readonly artifactId: string;
    readonly expectedCurrentVersionId: string;
    readonly key: string;
    readonly long: string | null;
    readonly short: string | null;
  },
): Promise<Description> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/artifacts/${input.artifactId}/description`, {
    body: JSON.stringify({
      projectId: "prj_default",
      expectedCurrentVersionId: input.expectedCurrentVersionId,
      idempotencyKey: input.key,
      short: input.short,
      long: input.long,
    }),
    headers: apiHeaders(fixture.installation, input.key),
    method: "PUT",
  });
  expect(response.status).toBe(200);
  return z.object({description: descriptionSchema}).parse(await response.json()).description;
}

/** The stored description, read straight from the artifact detail route. */
export async function readDescriptionOverApi(fixture: BrowserFixture, artifactId: string): Promise<Description> {
  const response = await fetch(`${fixture.server.baseUrl}/api/v1/artifacts/${artifactId}?projectId=prj_default`, {
    headers: {Authorization: `Bearer ${fixture.installation.apiToken}`},
  });
  expect(response.status).toBe(200);
  return detailSchema.parse(await response.json()).artifact.description;
}

/**
 * Open Review on an artifact's current version with the action bar shown, and
 * wait for its page to render.
 */
export async function openReviewOn(page: Page, published: PublishResponse, heading: string): Promise<void> {
  const url = new URL(published.links.review);
  url.searchParams.delete("view");
  url.searchParams.delete("version");
  await page.goto(url.href);
  await expect(page.frameLocator(".as-artifact-frame").frameLocator("iframe")
    .getByRole("heading", {name: heading})).toBeVisible();
}

/** The information panel's trigger in the Review action bar. */
export const infoTrigger = (page: Page): Locator => page.locator(".as-titlebar .as-info-trigger");

/** The information panel: the inspector drawer, on its Info tab. */
export const infoPanel = (page: Page): Locator => page.locator("#review-version-drawer");
