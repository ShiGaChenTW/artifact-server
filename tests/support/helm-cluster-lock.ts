import {randomBytes} from "node:crypto";
import {
  link,
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import {homedir, hostname} from "node:os";
import path from "node:path";

import {z} from "zod";

// Helm integration runs share one Docker daemon. Each run owns a private kind
// cluster, kubeconfig, namespace, release, and image tag, so they never touch
// each other's Kubernetes objects. The lock below serializes only the steps
// that contend for daemon-wide state: creating a kind cluster (shared `kind`
// Docker network and the burst of node bootstraps).

const lockFileName = "helm.lock";
const runsDirectoryName = "helm-runs";
const runIdPattern = /^[a-z0-9]{8,16}$/;
const defaultMaximumHoldMilliseconds = 15 * 60_000;
const unreadableLockGraceMilliseconds = 30_000;

const lockHolderSchema = z.object({
  acquiredAt: z.iso.datetime(),
  hostname: z.string().min(1),
  pid: z.number().int().positive(),
  purpose: z.string().min(1),
  runId: z.string().regex(runIdPattern),
  token: z.string().min(1),
});
const runRecordSchema = z.object({
  clusterName: z.string().min(1),
  containers: z.array(z.string().min(1)),
  hostname: z.string().min(1),
  images: z.array(z.string().min(1)),
  pid: z.number().int().positive(),
  runId: z.string().regex(runIdPattern),
  startedAt: z.iso.datetime(),
  volumes: z.array(z.string().min(1)),
  worktree: z.string().min(1),
});
const errnoSchema = z.object({code: z.string()});
const jsonValueSchema = z.json();

type JsonValue = z.infer<typeof jsonValueSchema>;

export type HelmLockHolder = z.infer<typeof lockHolderSchema>;
export type HelmRunRecord = z.infer<typeof runRecordSchema>;

export interface HelmRunStatus {
  readonly alive: boolean;
  readonly record: HelmRunRecord;
}

export interface HeldHelmLock {
  readonly holder: HelmLockHolder;
  readonly release: () => Promise<void>;
}

export interface HelmLockOptions {
  readonly maximumHoldMilliseconds?: number;
  readonly pollMilliseconds?: number;
  readonly purpose: string;
  readonly runId: string;
  readonly timeoutMilliseconds: number;
}

export function helmStateDirectory(): string {
  const configured = process.env["ARTIFACT_SERVER_HELM_STATE_DIRECTORY"];
  if (configured !== undefined && configured !== "") {
    return path.resolve(configured);
  }
  const cacheRoot = process.env["XDG_CACHE_HOME"];
  return path.join(
    cacheRoot !== undefined && cacheRoot !== "" ? cacheRoot : path.join(homedir(), ".cache"),
    "artifact-server",
  );
}

export function assertHelmRunId(runId: string): string {
  if (!runIdPattern.test(runId)) {
    throw new Error(`Helm run id must match ${runIdPattern.source}: ${runId}`);
  }
  return runId;
}

export function helmRunKubeconfigPath(stateDirectory: string, runId: string): string {
  return path.join(stateDirectory, runsDirectoryName, `${assertHelmRunId(runId)}.kubeconfig`);
}

export async function acquireHelmClusterLock(
  stateDirectory: string,
  options: HelmLockOptions,
): Promise<HeldHelmLock> {
  assertHelmRunId(options.runId);
  await mkdir(stateDirectory, {recursive: true});
  const lockPath = path.join(stateDirectory, lockFileName);
  const maximumHold = options.maximumHoldMilliseconds ?? defaultMaximumHoldMilliseconds;
  const poll = options.pollMilliseconds ?? 1_000;
  const deadline = Date.now() + options.timeoutMilliseconds;
  const holder: HelmLockHolder = {
    acquiredAt: new Date().toISOString(),
    hostname: hostname(),
    pid: process.pid,
    purpose: options.purpose,
    runId: options.runId,
    token: randomBytes(16).toString("hex"),
  };

  const attempt = async (): Promise<HeldHelmLock> => {
    const candidate: HelmLockHolder = {...holder, acquiredAt: new Date().toISOString()};
    if (await createExclusively(lockPath, `${JSON.stringify(candidate)}\n`)) {
      return {
        holder: candidate,
        release: () => releaseHelmClusterLock(stateDirectory, candidate.token),
      };
    }
    await reclaimIfStale(lockPath, maximumHold);
    if (Date.now() >= deadline) {
      const current = await readHelmLock(stateDirectory);
      throw new Error(
        `Timed out waiting for the Helm cluster lock at ${lockPath}; held by ${
          current === null ? "an unreadable holder" : describeHolder(current)
        }`,
      );
    }
    await delay(poll);
    return attempt();
  };
  return attempt();
}

export async function withHelmClusterLock<T>(
  stateDirectory: string,
  options: HelmLockOptions,
  work: () => Promise<T>,
): Promise<T> {
  const lock = await acquireHelmClusterLock(stateDirectory, options);
  try {
    return await work();
  } finally {
    await lock.release();
  }
}

export async function readHelmLock(stateDirectory: string): Promise<HelmLockHolder | null> {
  const contents = await readOptional(path.join(stateDirectory, lockFileName));
  return contents === null ? null : parseHolder(contents);
}

export function helmLockHolderIsStale(
  holder: HelmLockHolder,
  now: number,
  maximumHoldMilliseconds = defaultMaximumHoldMilliseconds,
): boolean {
  if (now - Date.parse(holder.acquiredAt) > maximumHoldMilliseconds) {
    return true;
  }
  return holder.hostname === hostname() && !processIsAlive(holder.pid);
}

export async function registerHelmRun(
  stateDirectory: string,
  record: HelmRunRecord,
): Promise<void> {
  const parsed = runRecordSchema.parse(record);
  const directory = path.join(stateDirectory, runsDirectoryName);
  await mkdir(directory, {recursive: true});
  await writeFile(
    path.join(directory, `${parsed.runId}.json`),
    `${JSON.stringify(parsed, null, 2)}\n`,
  );
}

export async function unregisterHelmRun(stateDirectory: string, runId: string): Promise<void> {
  const directory = path.join(stateDirectory, runsDirectoryName);
  await Promise.all([
    unlinkOptional(path.join(directory, `${assertHelmRunId(runId)}.json`)),
    unlinkOptional(helmRunKubeconfigPath(stateDirectory, runId)),
  ]);
}

export async function listHelmRuns(stateDirectory: string): Promise<readonly HelmRunStatus[]> {
  const directory = path.join(stateDirectory, runsDirectoryName);
  let entries: readonly string[];
  try {
    entries = await readdir(directory);
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return [];
    }
    throw error;
  }
  const records = await Promise.all(entries
    .filter((name) => name.endsWith(".json"))
    .toSorted()
    .map(async (entry) => {
      const contents = await readOptional(path.join(directory, entry));
      const parsed = runRecordSchema.safeParse(
        contents === null ? null : parseJson(contents),
      );
      return parsed.success ? parsed.data : null;
    }));
  return records
    .filter((record) => record !== null)
    .map((record) => ({
      alive: record.hostname !== hostname() || processIsAlive(record.pid),
      record,
    }));
}

export function describeHolder(holder: HelmLockHolder): string {
  return `run ${holder.runId} (pid ${holder.pid} on ${holder.hostname}, ${holder.purpose}, since ${holder.acquiredAt})`;
}

export function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) === "EPERM";
  }
}

async function releaseHelmClusterLock(stateDirectory: string, token: string): Promise<void> {
  const current = await readHelmLock(stateDirectory);
  if (current?.token === token) {
    await unlinkOptional(path.join(stateDirectory, lockFileName));
  }
}

// Writes the holder to a private file first and then hard-links it into place,
// so the lock path never exists with partial contents and creation is atomic.
async function createExclusively(lockPath: string, contents: string): Promise<boolean> {
  const staging = `${lockPath}.${process.pid}.${randomBytes(6).toString("hex")}`;
  await writeFile(staging, contents, {flag: "wx", mode: 0o600});
  try {
    await link(staging, lockPath);
    return true;
  } catch (error) {
    if (errorCode(error) === "EEXIST") {
      return false;
    }
    throw error;
  } finally {
    await unlinkOptional(staging);
  }
}

async function reclaimIfStale(lockPath: string, maximumHold: number): Promise<void> {
  const contents = await readOptional(lockPath);
  if (contents === null) {
    return;
  }
  const observed = parseHolder(contents);
  if (observed === null) {
    const modified = await stat(lockPath).catch(() => null);
    if (modified !== null && Date.now() - modified.mtimeMs > unreadableLockGraceMilliseconds) {
      await unlinkOptional(lockPath);
    }
    return;
  }
  if (!helmLockHolderIsStale(observed, Date.now(), maximumHold)) {
    return;
  }
  // Move the file aside before deleting it, then confirm the moved file is the
  // stale holder we inspected. If another process replaced the lock between
  // the read and the rename, put its lock back instead of deleting it.
  const aside = `${lockPath}.stale.${randomBytes(6).toString("hex")}`;
  try {
    await rename(lockPath, aside);
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return;
    }
    throw error;
  }
  const moved = parseHolder((await readOptional(aside)) ?? "");
  if (moved !== null && moved.token !== observed.token) {
    await link(aside, lockPath).catch(() => undefined);
  }
  await unlinkOptional(aside);
}

function parseHolder(contents: string): HelmLockHolder | null {
  const parsed = lockHolderSchema.safeParse(parseJson(contents));
  return parsed.success ? parsed.data : null;
}

function parseJson(contents: string): JsonValue | null {
  try {
    return jsonValueSchema.parse(JSON.parse(contents));
  } catch {
    return null;
  }
}

async function readOptional(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function unlinkOptional(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch (error) {
    if (errorCode(error) !== "ENOENT") {
      throw error;
    }
  }
}

function errorCode(cause: unknown): string | undefined {
  const parsed = errnoSchema.safeParse(cause);
  return parsed.success ? parsed.data.code : undefined;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
