import {execFile} from "node:child_process";
import {createHash, randomUUID} from "node:crypto";
import {promisify} from "node:util";

import {
  CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import {z} from "zod";

import type {RunningTestServer} from "./runtime-harness.js";

type Json = z.infer<ReturnType<typeof z.json>>;

const run = promisify(execFile);
const protocol = "2026-07-28";
const rpcResult = z.object({result: z.json()});
const toolEnvelope = z.object({isError: z.boolean().optional(), structuredContent: z.json().optional()});
const toolList = z.object({tools: z.array(z.object({name: z.string()}).loose())}).loose();
const uploadPlan = z.object({
  commitUrl: z.url(),
  files: z.array(z.object({path: z.string(), uploadUrl: z.url()}).loose()),
  uploadId: z.string(),
}).loose();
const failureOutput = z.object({stderr: z.string()});

/** The description fields a read or write returns (file-descriptions-spec.md section 2). */
export const descriptionSchema = z.object({
  short: z.string().nullable(),
  long: z.string().nullable(),
  versionId: z.string(),
  authorPrincipalId: z.string(),
  updatedAt: z.string(),
  stale: z.boolean(),
}).strict();

/** One JSON-RPC request to the stateless modern MCP endpoint. */
export async function mcpCall(server: RunningTestServer, token: string, method: string, params: Json, name?: string) {
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": protocol,
    "Mcp-Method": method,
  });
  if (name !== undefined) headers.set("Mcp-Name", name);
  const response = await fetch(`${server.baseUrl}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      id: randomUUID(), jsonrpc: "2.0", method,
      params: {
        ...z.record(z.string(), z.json()).parse(params),
        _meta: {
          [CLIENT_CAPABILITIES_META_KEY]: {},
          [CLIENT_INFO_META_KEY]: {name: "description-tests", version: "1"},
          [PROTOCOL_VERSION_META_KEY]: protocol,
        },
      },
    }),
  });
  if (response.status !== 200) throw new Error(`MCP ${method} answered HTTP ${response.status}.`);
  return rpcResult.parse(await response.json()).result;
}

export async function callTool(server: RunningTestServer, token: string, name: string, args: Json) {
  return toolEnvelope.parse(await mcpCall(server, token, "tools/call", {name, arguments: args}, name));
}

export async function listToolNames(server: RunningTestServer, token: string) {
  return toolList.parse(await mcpCall(server, token, "tools/list", {})).tools.map(({name}) => name);
}

/** Run the CLI from source against the fixture server and parse its JSON output. */
export async function runCli(server: RunningTestServer, tokenFile: string, args: readonly string[]): Promise<Json> {
  const {stdout} = await run(process.execPath, [
    "--import", "tsx", "src/cli/main.ts", ...args, "--server", server.baseUrl, "--token-file", tokenFile,
  ]);
  return z.json().parse(JSON.parse(stdout));
}

/** Run the CLI expecting a refusal and return what it printed on standard error. */
export async function runCliFailure(server: RunningTestServer, tokenFile: string, args: readonly string[]) {
  try {
    await runCli(server, tokenFile, args);
  } catch (cause) {
    return failureOutput.parse(cause).stderr;
  }
  throw new Error(`The CLI accepted ${args.join(" ")}.`);
}

/** Stage one HTML file with the caller's own credential; returns the commit URL and upload ID. */
export async function stageHtml(server: RunningTestServer, token: string, content: string, projectId: string) {
  const bytes = new TextEncoder().encode(content);
  const planned = await fetch(`${server.baseUrl}/api/v1/uploads`, {
    method: "POST",
    headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
    body: JSON.stringify({
      entryPath: "index.html", projectId, routingMode: "static",
      files: [{
        mediaType: "text/html; charset=utf-8", path: "index.html",
        sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength,
      }],
    }),
  });
  if (planned.status !== 201) throw new Error(`Creating an upload answered HTTP ${planned.status}.`);
  const plan = uploadPlan.parse(await planned.json());
  for (const file of plan.files) {
    // One file per plan; the loop only names the planned URL.
    // eslint-disable-next-line no-await-in-loop
    const uploaded = await fetch(file.uploadUrl, {method: "PUT", headers: {Authorization: `Bearer ${token}`}, body: bytes});
    if (!uploaded.ok) throw new Error(`Uploading ${file.path} answered HTTP ${uploaded.status}.`);
  }
  return {commitUrl: plan.commitUrl, uploadId: plan.uploadId};
}

/** Commit a staged upload over HTTP with an optional description. */
export async function commitOverHttp(token: string, commitUrl: string, idempotencyKey: string, body: Json) {
  return fetch(commitUrl, {
    method: "POST",
    headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey},
    body: JSON.stringify(body),
  });
}
