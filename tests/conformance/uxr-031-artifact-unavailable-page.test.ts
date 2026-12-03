import {request} from "node:http";

import {afterEach, beforeEach, describe, expect, test} from "vitest";

import {browserLoginKinds, privateTeamBrowserAccess} from "../../src/core/browser-access.js";
import {OidcIdentityProvider} from "../../src/identity/oidc-identity-provider.js";
import {publishNew} from "../support/publishing.js";
import {
  createTestInstallation,
  removeTestInstallation,
  reserveLoopbackPort,
  startTestServer,
  type RunningTestServer,
  type TestInstallation,
} from "../support/runtime-harness.js";
import {startStubOidcProvider} from "../support/stub-oidc-provider.js";

const privateName = "Quarterly secrets UXR031";
const unknownArtifactId = "art_000000000000000000000000";
const browserAccept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

interface RawResponse {
  readonly body: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly status: number;
}

/**
 * Send a request with exactly these headers. Node's fetch rewrites
 * Sec-Fetch-Mode to cors, so a real top-level navigation needs node:http.
 */
function rawGet(url: string, headers: Readonly<Record<string, string>>): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const outgoing = request(url, {headers, method: "GET"}, (incoming) => {
      const chunks: Buffer[] = [];
      incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
      incoming.on("error", reject);
      incoming.on("end", () => resolve({
        body: Buffer.concat(chunks).toString("utf8"),
        headers: incoming.headers,
        status: incoming.statusCode ?? 0,
      }));
    });
    outgoing.on("error", reject);
    outgoing.end();
  });
}

function navigate(url: string, acceptLanguage?: string): Promise<RawResponse> {
  const navigation = {
    Accept: browserAccept,
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
  };
  if (acceptLanguage === undefined) return rawGet(url, navigation);
  return rawGet(url, {...navigation, "Accept-Language": acceptLanguage});
}

async function publishPrivate(
  server: RunningTestServer,
  installation: TestInstallation,
  idempotencyKey: string,
) {
  const published = await publishNew(server, installation, {
    accessSetting: "account_required",
    content: "<!doctype html><title>Private</title><h1>Private body</h1>",
    idempotencyKey,
    name: privateName,
  });
  expect(published.response.status).toBe(201);
  return published.body;
}

describe("UXR-031 artifact unavailable page", () => {
  let installation: TestInstallation;
  let server: RunningTestServer;

  beforeEach(async () => {
    installation = await createTestInstallation();
    server = await startTestServer(installation);
  });

  afterEach(async () => {
    await server.stop();
    await removeTestInstallation(installation);
  });

  test("UXR-031-B: a browser opening a private artifact link gets the unavailable page in its language with the original status", async () => {
    const published = await publishPrivate(server, installation, "uxr-031-b-private");
    const link = `${server.baseUrl}/artifacts/${published.artifact.id}`;

    const chinese = await navigate(link, "zh-TW,zh;q=0.9,en;q=0.8");
    expect(chinese.status).toBe(401);
    expect(chinese.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(chinese.headers["cache-control"]).toBe("private, no-store");
    expect(chinese.headers["content-language"]).toBe("zh-Hant");
    expect(chinese.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(chinese.body).toContain('<html lang="zh-Hant">');
    expect(chinese.body).toContain('<h1 id="title">這個 Artifact 不公開</h1>');
    expect(chinese.body).toContain("只有專案成員可以開啟。請登入後再開一次這個連結；如果已經登入還是看不到，請向擁有者要求存取權。");
    expect(chinese.body).toContain(`href="/review?artifact=${published.artifact.id}">登入</a>`);
    expect(chinese.body).toContain('href="/">回到首頁</a>');
    expect(chinese.body).toContain("@media (prefers-color-scheme: dark)");

    const english = await navigate(link, "en-US,en;q=0.9");
    expect(english.status).toBe(401);
    expect(english.body).toContain('<html lang="en">');
    expect(english.body).toContain("This artifact isn&#39;t public");
    expect(english.body).toContain("Only project members can open it. Sign in and open this link again. If you&#39;re already signed in and still can&#39;t see it, ask the owner for access.");
    expect(english.body).toContain(">Sign in</a>");
    expect(english.body).toContain(">Go to home</a>");

    const ranked = await navigate(link, "fr-FR, en;q=0.5, zh-Hant;q=0.8");
    expect(ranked.body).toContain('<html lang="zh-Hant">');
    const fallbacks = await Promise.all(
      [undefined, "fr-FR,de;q=0.9", "zh;q=0, en;q=0"].map((fallback) => navigate(link, fallback)),
    );
    for (const response of fallbacks) {
      expect(response.status).toBe(401);
      expect(response.body).toContain('<html lang="en">');
    }

    const publicArtifact = await publishNew(server, installation, {
      accessSetting: "public_link",
      content: "<!doctype html><title>Public</title>",
      idempotencyKey: "uxr-031-b-public-link",
    });
    const publicLink = await navigate(
      `${server.baseUrl}/artifacts/${publicArtifact.body.artifact.id}`,
      "zh-TW",
    );
    expect(publicLink.status).toBe(302);

    // Private-team mode: Sign in starts the existing login with Review as the return path.
    const teamArtifact = await publishPrivate(server, installation, "uxr-031-b-team-mode");
    await server.stop();
    const provider = await startStubOidcProvider();
    try {
      const port = await reserveLoopbackPort();
      const applicationOrigin = `http://127.0.0.1:${port}`;
      server = await startTestServer(installation, {
        applicationOrigin,
        browserAccess: privateTeamBrowserAccess(browserLoginKinds.oidc),
        interactiveIdentityProvider: new OidcIdentityProvider({
          clientId: provider.clientId,
          clientSecret: null,
          issuer: provider.issuer,
          redirectUri: `${applicationOrigin}/auth/callback`,
          scopes: "openid email profile",
        }),
        port,
      });
      const team = await navigate(`${server.baseUrl}/artifacts/${teamArtifact.artifact.id}`, "en");
      expect(team.status).toBe(401);
      const returnTo = new URLSearchParams({returnTo: `/review?artifact=${teamArtifact.artifact.id}`});
      expect(team.body).toContain(`href="/auth/login?${returnTo.toString()}">Sign in</a>`);
    } finally {
      await provider.stop();
    }
  });

  test("UXR-031-F: API clients keep the JSON error, and the page reveals neither the artifact nor whether it exists", async () => {
    const published = await publishPrivate(server, installation, "uxr-031-f-private");
    const link = `${server.baseUrl}/artifacts/${published.artifact.id}`;

    const apiRequests: readonly Readonly<Record<string, string>>[] = [
      {},
      {Accept: "application/json"},
      {Accept: "*/*"},
      {Accept: "text/html", "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors"},
      {Accept: "text/html", "Sec-Fetch-Dest": "iframe", "Sec-Fetch-Mode": "navigate"},
      {Accept: "text/html;q=0, application/json"},
    ];
    const apiResponses = await Promise.all(apiRequests.map((headers) => rawGet(link, headers)));
    for (const response of apiResponses) {
      expect(response.status).toBe(401);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(JSON.parse(response.body)).toMatchObject({error: {code: "CONTENT_NOT_PUBLIC"}});
    }
    const fetched = await fetch(link, {headers: {Accept: "text/html"}});
    expect(fetched.status).toBe(401);
    await expect(fetched.json()).resolves.toMatchObject({error: {code: "CONTENT_NOT_PUBLIC"}});
    const missingJson = await rawGet(`${server.baseUrl}/artifacts/${unknownArtifactId}`, {Accept: "application/json"});
    expect(missingJson.status).toBe(404);
    expect(JSON.parse(missingJson.body)).toMatchObject({error: {code: "ARTIFACT_NOT_FOUND"}});

    const privatePage = await navigate(link, "en");
    const leaked = [
      privateName,
      published.version.id,
      published.version.contentToken,
      published.artifact.projectId,
      installation.apiToken,
      installation.browserBootstrapToken,
      "Private body",
      "CONTENT_NOT_PUBLIC",
    ];
    for (const secret of leaked) expect(privatePage.body).not.toContain(secret);
    expect(privatePage.body).not.toMatch(/<script|<link|<img|https?:\/\//iu);

    const missingPage = await navigate(`${server.baseUrl}/artifacts/${unknownArtifactId}`, "en");
    expect(missingPage.status).toBe(404);
    expect(missingPage.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(missingPage.body.replaceAll(unknownArtifactId, "<id>"))
      .toBe(privatePage.body.replaceAll(published.artifact.id, "<id>"));

    const hostileId = encodeURIComponent("\"><script>alert(1)</script>");
    const hostile = await navigate(`${server.baseUrl}/artifacts/${hostileId}`, "en");
    expect(hostile.status).toBe(404);
    expect(hostile.body).not.toContain("<script");
    expect(hostile.body).not.toContain("\"><");
  });
});
