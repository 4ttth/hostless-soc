import "server-only";
import { model_calls } from "@/db/schema";
import { guardSpend, recordUsage } from "@/lib/ai/budget";
import { getDb } from "@/lib/db";

// Records every model call for the admin statistics. Never fails or slows the call much: one small
// insert, and any logging error is swallowed (scripts without a database simply don't log).

export type CallLog = {
  provider: "meta" | "fast" | "mock";
  model: string;
  op: "chat" | "json" | "web" | "image" | "segment";
  route: string;
};

type Usage = { inputTokens: number; outputTokens: number };

async function write(entry: typeof model_calls.$inferInsert) {
  try {
    const db = await getDb();
    await db.insert(model_calls).values(entry);
  } catch {
    // No database (e.g. the smoke script) or a transient write error: statistics are best effort.
  }
}

/** Runs a model call and logs it, with tokens taken from the result when it has usage. */
export async function logged<T>(meta: CallLog, call: () => Promise<T>, usageOf: (r: T) => Usage | undefined, estTokens = 2000): Promise<T> {
  // F4: the spending guard is checked before, and the spend counted after, every model call.
  await guardSpend(estTokens);
  const started = Date.now();
  try {
    const result = await call();
    const usage = usageOf(result);
    if (usage) await recordUsage(meta.model, usage.inputTokens, usage.outputTokens);
    await write({
      ...meta,
      route: meta.route.slice(0, 60),
      input_tokens: usage?.inputTokens ?? 0,
      output_tokens: usage?.outputTokens ?? 0,
      latency_ms: Date.now() - started,
      ok: true,
    });
    return result;
  } catch (err) {
    await write({
      ...meta,
      route: meta.route.slice(0, 60),
      latency_ms: Date.now() - started,
      ok: false,
      error: (err instanceof Error ? err.message : String(err)).slice(0, 500),
    });
    throw err;
  }
}
