import "server-only";
import { count, desc, gte } from "drizzle-orm";
import { analytics_events } from "@/db/schema";
import { getDb } from "@/lib/db";

/** Event counts over the last `days` days, most frequent first (admin Features page). */
export async function eventCounts(days = 7) {
  const db = await getDb();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  return db
    .select({ name: analytics_events.name, n: count() })
    .from(analytics_events)
    .where(gte(analytics_events.created_at, since))
    .groupBy(analytics_events.name)
    .orderBy(desc(count()))
    .limit(60);
}
