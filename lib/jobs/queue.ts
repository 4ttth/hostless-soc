import "server-only";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { jobs, nowIso } from "@/db/schema";
import { getDb } from "@/lib/db";

// A small durable job queue on D1, drained every minute by the Worker's cron (lib/jobs/run.ts).
// Each job is claimed with a conditional UPDATE (two drains can't run the same job), retried with
// exponential backoff, and marked failed after MAX_ATTEMPTS.

export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

const MAX_ATTEMPTS = 6;
const handlers = new Map<string, JobHandler>();

export function registerJob(kind: string, handler: JobHandler) {
  handlers.set(kind, handler);
}

export async function enqueueJob(kind: string, payload: Record<string, unknown>, runAfter = new Date()) {
  const db = await getDb();
  await db.insert(jobs).values({ kind, payload, run_after: runAfter.toISOString() });
}

/** Backoff: 1, 2, 4, 8, 16 minutes. */
export const retryDelayMs = (attempts: number) => 60_000 * 2 ** Math.max(0, attempts - 1);

export async function drainJobs(limit = 10, now = Date.now()): Promise<{ done: number; failed: number }> {
  const db = await getDb();
  const due = await db
    .select({ id: jobs.id, kind: jobs.kind, payload: jobs.payload, attempts: jobs.attempts })
    .from(jobs)
    .where(and(inArray(jobs.status, ["queued"]), lte(jobs.run_after, new Date(now).toISOString())))
    .orderBy(asc(jobs.run_after))
    .limit(limit);
  let done = 0;
  let failed = 0;
  for (const job of due) {
    const claimed = await db
      .update(jobs)
      .set({ status: "running", attempts: job.attempts + 1 })
      .where(and(eq(jobs.id, job.id), eq(jobs.status, "queued")))
      .returning({ id: jobs.id });
    if (!claimed.length) continue;
    const handler = handlers.get(job.kind);
    try {
      if (!handler) throw new Error(`no handler for job kind "${job.kind}"`);
      await handler(job.payload);
      await db.update(jobs).set({ status: "done", finished_at: nowIso(), last_error: null }).where(eq(jobs.id, job.id));
      done++;
    } catch (err) {
      const attempts = job.attempts + 1;
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      const giveUp = attempts >= MAX_ATTEMPTS;
      await db
        .update(jobs)
        .set({
          status: giveUp ? "failed" : "queued",
          last_error: message,
          run_after: new Date(now + retryDelayMs(attempts)).toISOString(),
          finished_at: giveUp ? nowIso() : null,
        })
        .where(eq(jobs.id, job.id));
      if (giveUp) failed++;
      console.error("job failed", job.kind, attempts, message);
    }
  }
  return { done, failed };
}
