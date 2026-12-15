import "server-only";
import { runAllTicks, type Defer } from "@/lib/agent/tick";
import { sweepOrphanMedia } from "@/lib/media-purge";
import { drainJobs } from "./queue";
import { dueJobs, type JobName } from "./schedule";

// The cron dispatcher: the Worker's scheduled() handler calls runScheduled() every minute, and each
// job due on that minute runs once. A failing job is logged and never stops the others.

type JobContext = { defer: Defer; now: number };
type Runner = (ctx: JobContext) => Promise<unknown>;

const runners = new Map<JobName, Runner>([
  ["jobs", () => drainJobs(20)],
  // Every minute; a 50s cooldown per active group so each one gets a turn on every pass.
  ["host_heartbeat", ({ defer }) => runAllTicks(defer, 45_000, 50)],
  ["r2_orphan_sweep", () => sweepOrphanMedia()],
]);

/** Features add their scheduled work here (keeps this module free of feature imports at load). */
export function registerScheduled(name: JobName, runner: Runner) {
  runners.set(name, runner);
}

export async function runScheduled(scheduledTime: number, defer: Defer): Promise<Record<string, string>> {
  const report: Record<string, string> = {};
  for (const name of dueJobs(scheduledTime)) {
    const run = runners.get(name);
    if (!run) continue;
    const started = Date.now();
    try {
      await run({ defer, now: scheduledTime });
      report[name] = `ok ${Date.now() - started}ms`;
    } catch (err) {
      report[name] = `error: ${err instanceof Error ? err.message.slice(0, 120) : "failed"}`;
      console.error("scheduled job failed", name, err);
    }
  }
  return report;
}
