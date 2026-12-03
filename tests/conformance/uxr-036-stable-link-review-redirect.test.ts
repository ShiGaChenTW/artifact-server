import {randomUUID} from "node:crypto";
import {request} from "node:http";

import {afterEach, beforeEach, describe, expect, test} from "vitest";

import {signInAdministrator} from "../support/agent-dispatch.js";
import {publishNew} from "../support/publishing.js";
import {
  apiHeaders,
  createTestInstallation,
  removeTestInstallation,
  startTestServer,
  type RunningTestServer,
  type TestInstallation,
} from "../support/runtime-harness.js";

const unknownArtifactId = "art_000000000000000000000000";
const browserAccept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const navigation = {
  Accept: browserAccept,
  "Accept-Language": "en",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
} as const;

interface RawResponse {
  readonly body: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly status: number;
}

/** Node's fetch rewrites Sec-Fetch-Mode, so a real navigation needs node:http. */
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

describe("UXR-036 stable link sends signed-in readers to Review", () => {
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

  async function publishPrivate(idempotencyKey: string, name = "Signed-in redirect UXR036") {
    const published = await publishNew(server, installation, {
      accessSetting: "account_required",
      content: "<!doctype html><title>Private</title><h1>Private body</h1>",
      idempotencyKey,
      name,
    });
    expect(published.response.status).toBe(201);
    return published.body;
  }

  test("UXR-036-B: a signed-in reader opening a private artifact's stable link goes straight to its Review", async () => {
    const published = await publishPrivate("uxr-036-b-private");
    const cookies = await signInAdministrator(server, installation);
    const link = `${server.baseUrl}/artifacts/${published.artifact.id}`;

    const signedIn = await rawGet(link, {...navigation, Cookie: cookies.header});
    expect(signedIn.status).toBe(302);
    expect(signedIn.headers["location"]).toBe(`/review?artifact=${published.artifact.id}`);
    expect(signedIn.headers["cache-control"]).toBe("private, no-store");
    expect(signedIn.headers["vary"]).toContain("Cookie");
    expect(signedIn.body).toBe("");

    // Navigation without Fetch Metadata (older browsers) is still a navigation.
    const legacy = await rawGet(link, {Accept: browserAccept, Cookie: cookies.header});
    expect(legacy.status).toBe(302);
    expect(legacy.headers["location"]).toBe(`/review?artifact=${published.artifact.id}`);

    // The same browser without its session still gets the unavailable page.
    const signedOut = await rawGet(link, navigation);
    expect(signedOut.status).toBe(401);
    expect(signedOut.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(signedOut.headers["vary"]).toContain("Cookie");

    // A public artifact keeps its redirect to the immutable version, signed in or not.
    const publicArtifact = await publishNew(server, installation, {
      accessSetting: "public_link",
      content: "<!doctype html><title>Public</title>",
      idempotencyKey: "uxr-036-b-public",
    });
    const publicLink = await rawGet(
      `${server.baseUrl}/artifacts/${publicArtifact.body.artifact.id}`,
      {...navigation, Cookie: cookies.header},
    );
    expect(publicLink.status).toBe(302);
    expect(publicLink.headers["location"]).not.toContain("/review");
  });

  test("UXR-036-F: no, forged or revoked sessions and unreadable artifacts keep the page, and API requests are unchanged", async () => {
    const published = await publishPrivate("uxr-036-f-private");
    const trashed = await publishPrivate("uxr-036-f-trashed", "Trashed UXR036");
    const link = `${server.baseUrl}/artifacts/${published.artifact.id}`;
    const unknownLink = `${server.baseUrl}/artifacts/${unknownArtifactId}`;
    const cookies = await signInAdministrator(server, installation);
    const deletion = await fetch(`${server.baseUrl}/api/v1/artifacts/${trashed.artifact.id}?projectId=${trashed.artifact.projectId}`, {
      body: JSON.stringify({expectedCurrentVersionId: trashed.version.id}),
      headers: apiHeaders(installation, randomUUID()),
      method: "DELETE",
    });
    expect(deletion.status).toBe(200);

    const signedOut = await rawGet(link, navigation);
    const signedOutMissing = await rawGet(unknownLink, navigation);
    expect(signedOut.status).toBe(401);
    expect(signedOutMissing.status).toBe(404);

    // A session cannot be forged, borrowed from another cookie name, or replaced by a key, a query or a host.
    const forged = "a".repeat(43);
    const pretenders: readonly Readonly<Record<string, string>>[] = [
      {...navigation, Cookie: `artifact_session=${forged}`},
      {...navigation, Cookie: "artifact_session=short"},
      {...navigation, Cookie: cookies.header.replace("artifact_session=", "artifact_sessions=")},
      {...navigation, Authorization: `Bearer ${installation.apiToken}`},
    ];
    const pretended = await Promise.all(pretenders.map((headers) => rawGet(link, headers)));
    for (const response of pretended) {
      expect(response.status).toBe(401);
      expect(response.headers["content-type"]).toBe("text/html; charset=utf-8");
      expect(response.body).toBe(signedOut.body);
    }
    const queried = await rawGet(`${link}?artifact=${published.artifact.id}&session=${forged}`, navigation);
    expect(queried.status).toBe(401);
    expect(queried.body).toBe(signedOut.body);

    // A signed-in reader still cannot tell an unknown artifact from one it cannot read.
    const signedInMissing = await rawGet(unknownLink, {...navigation, Cookie: cookies.header});
    expect(signedInMissing.status).toBe(404);
    expect(signedInMissing.body).toBe(signedOutMissing.body);
    const signedInTrashed = await rawGet(
      `${server.baseUrl}/artifacts/${trashed.artifact.id}`,
      {...navigation, Cookie: cookies.header},
    );
    expect(signedInTrashed.status).toBe(404);
    expect(signedInTrashed.body.replaceAll(trashed.artifact.id, "<id>"))
      .toBe(signedOutMissing.body.replaceAll(unknownArtifactId, "<id>"));

    // Fetch, frame, JSON and no-Accept requests keep the JSON error even with a valid session.
    const apiRequests: readonly Readonly<Record<string, string>>[] = [
      {},
      {Accept: "application/json"},
      {Accept: "*/*"},
      {Accept: "text/html", "Sec-Fetch-Dest": "empty", "Sec-Fetch-Mode": "cors"},
      {Accept: "text/html", "Sec-Fetch-Dest": "iframe", "Sec-Fetch-Mode": "navigate"},
      {Accept: "text/html;q=0, application/json"},
    ];
    const apiResponses = await Promise.all(
      apiRequests.map((headers) => rawGet(link, {...headers, Cookie: cookies.header})),
    );
    for (const response of apiResponses) {
      expect(response.status).toBe(401);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(JSON.parse(response.body)).toMatchObject({error: {code: "CONTENT_NOT_PUBLIC"}});
    }

    // A signed-out session is revoked, so the stable link shows the page again.
    const logout = await fetch(`${server.baseUrl}/api/v1/session/logout`, {
      headers: {
        Cookie: cookies.header,
        Origin: server.baseUrl,
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-origin",
        "X-CSRF-Token": cookies.csrf,
      },
      method: "POST",
    });
    expect(logout.status).toBe(204);
    const revoked = await rawGet(link, {...navigation, Cookie: cookies.header});
    expect(revoked.status).toBe(401);
    expect(revoked.body).toBe(signedOut.body);
  });
});
