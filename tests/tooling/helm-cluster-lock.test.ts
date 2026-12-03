import {spawn} from "node:child_process";
import {mkdtemp, readFile, rm, utimes, writeFile} from "node:fs/promises";
import {hostname, tmpdir} from "node:os";
import path from "node:path";

import {afterEach, beforeEach, describe, expect, test} from "vitest";

import {
  acquireHelmClusterLock,
  listHelmRuns,
  readHelmLock,
  registerHelmRun,
  unregisterHelmRun,
} from "../support/helm-cluster-lock.ts";

const lockModule = path.resolve(import.meta.dirname, "../support/helm-cluster-lock.ts");

let stateDirectory: string;

beforeEach(async () => {
  stateDirectory = await mkdtemp(path.join(tmpdir(), "artifact-server-helm-lock-"));
});

afterEach(async () => {
  await rm(stateDirectory, {force: true, recursive: true});
});

describe("Helm cluster lock", () => {
  test("separate processes never hold the lock at the same time", async () => {
    const worker = path.join(stateDirectory, "worker.mts");
    const log = path.join(stateDirectory, "holders.log");
    await writeFile(worker, `
import {appendFile} from "node:fs/promises";
import {withHelmClusterLock} from ${JSON.stringify(lockModule)};
const [stateDirectory, runId, log] = process.argv.slice(2);
await withHelmClusterLock(stateDirectory, {
  pollMilliseconds: 20,
  purpose: "contention test",
  runId,
  timeoutMilliseconds: 20000,
}, async () => {
  await appendFile(log, "start " + runId + "\\n");
  await new Promise((resolve) => setTimeout(resolve, 150));
  await appendFile(log, "end " + runId + "\\n");
});
`);
    const runIds = ["aaaa0001", "aaaa0002", "aaaa0003", "aaaa0004"];
    const exitCodes = await Promise.all(runIds.map((runId) =>
      runNode([worker, stateDirectory, runId, log])
    ));
    expect(exitCodes).toEqual([0, 0, 0, 0]);
    const lines = (await readFile(log, "utf8")).trim().split("\n");
    expect(lines).toHaveLength(runIds.length * 2);
    for (let index = 0; index < lines.length; index += 2) {
      const holder = lines[index]?.replace("start ", "");
      expect(lines[index + 1]).toBe(`end ${holder}`);
    }
    expect(await readHelmLock(stateDirectory)).toBeNull();
  }, 60_000);

  test("a live holder blocks other runs until it releases", async () => {
    const held = await acquireHelmClusterLock(stateDirectory, {
      purpose: "holder",
      runId: "bbbb0001",
      timeoutMilliseconds: 1_000,
    });
    await expect(acquireHelmClusterLock(stateDirectory, {
      pollMilliseconds: 20,
      purpose: "waiter",
      runId: "bbbb0002",
      timeoutMilliseconds: 200,
    })).rejects.toThrow(/run bbbb0001/u);
    await held.release();
    const next = await acquireHelmClusterLock(stateDirectory, {
      purpose: "waiter",
      runId: "bbbb0002",
      timeoutMilliseconds: 1_000,
    });
    expect((await readHelmLock(stateDirectory))?.runId).toBe("bbbb0002");
    await next.release();
  });

  test("a lock left by a dead process is reclaimed", async () => {
    const deadPid = await exitedProcessId();
    await writeFile(path.join(stateDirectory, "helm.lock"), `${JSON.stringify({
      acquiredAt: new Date().toISOString(),
      hostname: hostname(),
      pid: deadPid,
      purpose: "crashed run",
      runId: "cccc0001",
      token: "crashed",
    })}\n`);
    const lock = await acquireHelmClusterLock(stateDirectory, {
      pollMilliseconds: 20,
      purpose: "recovery",
      runId: "cccc0002",
      timeoutMilliseconds: 2_000,
    });
    expect((await readHelmLock(stateDirectory))?.runId).toBe("cccc0002");
    await lock.release();
  });

  test("an unreadable lock is reclaimed only after its grace period", async () => {
    const lockPath = path.join(stateDirectory, "helm.lock");
    await writeFile(lockPath, "{");
    await expect(acquireHelmClusterLock(stateDirectory, {
      pollMilliseconds: 20,
      purpose: "early",
      runId: "dddd0001",
      timeoutMilliseconds: 200,
    })).rejects.toThrow(/unreadable holder/u);
    const old = new Date(Date.now() - 60_000);
    await utimes(lockPath, old, old);
    const lock = await acquireHelmClusterLock(stateDirectory, {
      pollMilliseconds: 20,
      purpose: "late",
      runId: "dddd0002",
      timeoutMilliseconds: 2_000,
    });
    await lock.release();
  });

  test("releasing an expired lock never removes the run that reclaimed it", async () => {
    const expired = await acquireHelmClusterLock(stateDirectory, {
      maximumHoldMilliseconds: 50,
      purpose: "slow holder",
      runId: "eeee0001",
      timeoutMilliseconds: 1_000,
    });
    await delay(100);
    const successor = await acquireHelmClusterLock(stateDirectory, {
      maximumHoldMilliseconds: 50,
      pollMilliseconds: 20,
      purpose: "successor",
      runId: "eeee0002",
      timeoutMilliseconds: 2_000,
    });
    await expired.release();
    expect((await readHelmLock(stateDirectory))?.runId).toBe("eeee0002");
    await successor.release();
    expect(await readHelmLock(stateDirectory)).toBeNull();
  });

  test("the run registry reports which runs are still alive", async () => {
    const deadPid = await exitedProcessId();
    const base = {
      clusterName: "artifact-server-helm-test",
      containers: [],
      hostname: hostname(),
      images: [],
      startedAt: new Date().toISOString(),
      volumes: [],
      worktree: stateDirectory,
    };
    await registerHelmRun(stateDirectory, {...base, pid: process.pid, runId: "ffff0001"});
    await registerHelmRun(stateDirectory, {...base, pid: deadPid, runId: "ffff0002"});
    const runs = await listHelmRuns(stateDirectory);
    expect(runs.map((run) => [run.record.runId, run.alive])).toEqual([
      ["ffff0001", true],
      ["ffff0002", false],
    ]);
    await unregisterHelmRun(stateDirectory, "ffff0002");
    expect((await listHelmRuns(stateDirectory)).map((run) => run.record.runId)).toEqual([
      "ffff0001",
    ]);
    await expect(registerHelmRun(stateDirectory, {
      ...base,
      pid: process.pid,
      runId: "../escape",
    })).rejects.toThrow(/runId/u);
  });
});

function runNode(args: readonly string[]): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", ...args], {stdio: "inherit"});
    child.once("error", reject);
    child.once("exit", resolve);
  });
}

async function exitedProcessId(): Promise<number> {
  const child = spawn(process.execPath, ["-e", ""]);
  const pid = child.pid;
  await new Promise((resolve) => {
    child.once("exit", resolve);
  });
  if (pid === undefined) {
    throw new Error("Child process did not report a pid.");
  }
  return pid;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
