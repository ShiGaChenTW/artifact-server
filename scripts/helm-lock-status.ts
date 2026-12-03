import {execFile} from "node:child_process";
import {createHash, randomBytes} from "node:crypto";
import {hostname} from "node:os";
import path from "node:path";
import {parseArgs} from "node:util";

import {
  assertHelmRunId,
  describeHolder,
  helmLockHolderIsStale,
  helmRunKubeconfigPath,
  helmStateDirectory,
  listHelmRuns,
  readHelmLock,
  registerHelmRun,
  unregisterHelmRun,
  type HelmRunStatus,
} from "../tests/support/helm-cluster-lock.ts";

// Usage:
//   pnpm helm:lock-status                      show the cluster lock and Helm runs
//   pnpm helm:lock-status --wait [--timeout-seconds N]
//                                              wait until no live run or lock holder remains
//   pnpm helm:lock-status reap                 remove resources left by runs whose process died
// The run-helm-integration script also uses `new-run-id`, `kubeconfig-path`,
// `register`, and `unregister`.

const stateDirectory = helmStateDirectory();
const {positionals, values} = parseArgs({
  allowPositionals: true,
  options: {
    "cluster": {type: "string"},
    "container": {multiple: true, type: "string"},
    "image": {multiple: true, type: "string"},
    "pid": {type: "string"},
    "run-id": {type: "string"},
    "timeout-seconds": {default: "3600", type: "string"},
    "volume": {multiple: true, type: "string"},
    "wait": {default: false, type: "boolean"},
    "worktree": {type: "string"},
  },
});
const subcommand = positionals[0] ?? "status";

switch (subcommand) {
  case "status":
    if (values.wait) {
      await waitForIdle(Number(values["timeout-seconds"]) * 1_000);
    } else {
      await printStatus();
    }
    break;
  case "new-run-id":
    process.stdout.write(`${newRunId(required(values.worktree, "--worktree"))}\n`);
    break;
  case "kubeconfig-path":
    process.stdout.write(
      `${helmRunKubeconfigPath(stateDirectory, required(values["run-id"], "--run-id"))}\n`,
    );
    break;
  case "register":
    await registerHelmRun(stateDirectory, {
      clusterName: required(values.cluster, "--cluster"),
      containers: values.container ?? [],
      hostname: hostname(),
      images: values.image ?? [],
      pid: Number(required(values.pid, "--pid")),
      runId: assertHelmRunId(required(values["run-id"], "--run-id")),
      startedAt: new Date().toISOString(),
      volumes: values.volume ?? [],
      worktree: path.resolve(required(values.worktree, "--worktree")),
    });
    break;
  case "unregister":
    await unregisterHelmRun(stateDirectory, required(values["run-id"], "--run-id"));
    break;
  case "reap":
    await reapDeadRuns();
    break;
  default:
    process.stderr.write(`Unknown subcommand: ${subcommand}\n`);
    process.exitCode = 64;
}

function newRunId(worktree: string): string {
  const worktreeHash = createHash("sha256").update(path.resolve(worktree)).digest("hex");
  return `${worktreeHash.slice(0, 4)}${randomBytes(3).toString("hex")}`;
}

async function printStatus(): Promise<void> {
  const [holder, runs] = await Promise.all([
    readHelmLock(stateDirectory),
    listHelmRuns(stateDirectory),
  ]);
  const lines = [`state directory: ${stateDirectory}`];
  if (holder === null) {
    lines.push("cluster lock: free");
  } else {
    const stale = helmLockHolderIsStale(holder, Date.now());
    lines.push(`cluster lock: held by ${describeHolder(holder)}${stale ? " [stale, reclaimable]" : ""}`);
  }
  if (runs.length === 0) {
    lines.push("helm runs: none");
  } else {
    lines.push("helm runs:");
    for (const run of runs) {
      lines.push(`  ${describeRun(run)}`);
    }
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

async function waitForIdle(timeoutMilliseconds: number): Promise<void> {
  const deadline = Date.now() + timeoutMilliseconds;
  let lastReport = 0;
  const poll = async (): Promise<void> => {
    const [holder, runs] = await Promise.all([
      readHelmLock(stateDirectory),
      listHelmRuns(stateDirectory),
    ]);
    const liveRuns = runs.filter((run) => run.alive);
    const lockBusy = holder !== null && !helmLockHolderIsStale(holder, Date.now());
    if (!lockBusy && liveRuns.length === 0) {
      process.stdout.write("helm runs: idle\n");
      return;
    }
    if (Date.now() >= deadline) {
      process.stderr.write(`Timed out after ${timeoutMilliseconds / 1_000}s waiting for Helm runs.\n`);
      await printStatus();
      process.exitCode = 1;
      return;
    }
    if (Date.now() - lastReport >= 30_000) {
      lastReport = Date.now();
      process.stdout.write(
        `waiting: ${liveRuns.length} live run(s)${lockBusy ? ", cluster lock held" : ""}\n`,
      );
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 2_000);
    });
    return poll();
  };
  await poll();
}

async function reapDeadRuns(): Promise<void> {
  const runs = await listHelmRuns(stateDirectory);
  const dead = runs.filter((run) => !run.alive && run.record.hostname === hostname());
  await Promise.all(dead.map(async ({record}) => {
    const nodes = (await docker([
      "ps", "--all", "--quiet",
      "--filter", `label=io.x-k8s.kind.cluster=${record.clusterName}`,
    ])).split("\n").filter((id) => id !== "");
    await docker(["unpause", ...record.containers]);
    await docker(["rm", "--force", "--volumes", ...nodes, ...record.containers]);
    await docker(["volume", "rm", "--force", ...record.volumes]);
    await docker(["image", "rm", "--force", ...record.images]);
    await unregisterHelmRun(stateDirectory, record.runId);
    process.stdout.write(`reaped ${describeRun({alive: false, record})}\n`);
  }));
  if (dead.length === 0) {
    process.stdout.write("reaped: nothing\n");
  }
}

function describeRun(run: HelmRunStatus): string {
  const {record} = run;
  return `${record.runId} ${run.alive ? "live" : "dead"} pid ${record.pid} cluster ${record.clusterName} since ${record.startedAt} (${record.worktree})`;
}

function docker(args: readonly string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile("docker", args, (_error, stdout) => {
      resolve(stdout);
    });
  });
}

function required(value: string | undefined, flag: string): string {
  if (value === undefined || value === "") {
    throw new Error(`${flag} is required`);
  }
  return value;
}
