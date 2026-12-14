import "server-only";
import { analytics_events } from "@/db/schema";
import { getDb } from "@/lib/db";

// Product analytics (IMPLEMENTATION-PLAN H7): track('event_name', props) from server code.
// Best effort: analytics never breaks the action that emits it. Props must not carry message
// text, names, or anything private: ids, enums, counts and durations only.

export type TrackContext = { userId?: string | null; communityId?: string | null };

const NAME = /^[a-z][a-z0-9_]{1,60}$/;

export async function track(name: string, props: Record<string, string | number | boolean | null> = {}, ctx: TrackContext = {}) {
  if (!NAME.test(name)) return;
  try {
    const db = await getDb();
    await db.insert(analytics_events).values({
      name,
      props,
      user_id: ctx.userId ?? null,
      community_id: ctx.communityId ?? null,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error("track failed", name, err);
  }
}
