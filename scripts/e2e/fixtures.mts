// Scenario fixtures for the end-to-end tests: each sets up server state for one flow and returns ids.
// Features add theirs here. Arguments come from the test as JSON.
import { and, eq } from "drizzle-orm";
import { checkins, event_rsvps, events, icebreaker_answers, icebreakers, messages, outbox, plan_suggestions, profiles } from "../../db/schema";
import { buildWeeklyWraps } from "../../lib/energy/data";
import { publishDueSuggestions } from "../../lib/plans/anonymous";
import { pauseCommunity, resumeCommunity } from "../../lib/ai/budget";
import { manilaDay } from "../../lib/ai/budget-core";
import { getDb } from "../../lib/db";
import { manilaWeekStart } from "../../lib/time";

export type Fixture = (args: Record<string, unknown>) => Promise<unknown>;

async function profileId(name: string) {
  const db = await getDb();
  const [p] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.display_name, name));
  return p.id;
}

export const FIXTURES: Record<string, Fixture> = {
  /** F4: put a group's host to rest (as if it hit its daily cap). */
  resting: async ({ groupId }) => {
    await pauseCommunity(String(groupId), "cap", { note: "Reached its daily cap (e2e)" });
    return { ok: true };
  },
  /** Undo `resting`, so later specs don't see the paused host or the admin alert. */
  resume: async ({ groupId }) => {
    await resumeCommunity(String(groupId), "admin");
    return { ok: true };
  },
  /** F5/F9: a scheduled meetup starting in `startsInMin` minutes with some people going. */
  meetup: async ({ groupId, startsInMin = 10, going = [] as string[], title = "Golden hour photo walk" }) => {
    const db = await getDb();
    const start = Date.now() + Number(startsInMin) * 60_000;
    const [e] = await db
      .insert(events)
      .values({
        community_id: String(groupId),
        title: String(title),
        venue_name: "Nepo Mart Plaza",
        venue_type: "public",
        venue_verified: true,
        starts_at: new Date(start).toISOString(),
        ends_at: new Date(start + 2 * 3600_000).toISOString(),
        status: "scheduled",
        capacity: 6,
      })
      .returning({ id: events.id });
    for (const name of going as string[]) await db.insert(event_rsvps).values({ event_id: e.id, user_id: await profileId(name), status: "going" });
    return { eventId: e.id };
  },
  /** F5: a weekly-planner idea for this week. */
  suggestion: async ({ groupId, title = "Sunday coffee crawl" }) => {
    const db = await getDb();
    const [s] = await db
      .insert(plan_suggestions)
      .values({ community_id: String(groupId), week_start: new Date(manilaWeekStart(Date.now())).toISOString(), title: String(title), day_label: "Sunday morning", source: "planner" })
      .returning({ id: plan_suggestions.id });
    return { suggestionId: s.id };
  },
  /** F7: today's question. */
  icebreaker: async ({ groupId }) => {
    const db = await getDb();
    await db.insert(icebreakers).values({ community_id: String(groupId), day: manilaDay(), prompt: "What song is stuck in your head lately?", kind: "text", posted_at: new Date().toISOString() }).onConflictDoNothing();
    return { ok: true };
  },
  /** Private suggestions: skip the random wait and post what's due now. */
  publishSuggestions: async () => ({ posted: await publishDueSuggestions(Date.now() + 3600_000) }),
  /** F10: a finished week with a meetup, check-ins and a loved answer, then the Sunday wrap. */
  wrap: async ({ groupId }) => {
    const db = await getDb();
    const id = String(groupId);
    const start = Date.now() - 60_000;
    const [e] = await db
      .insert(events)
      .values({ community_id: id, title: "Wrap walk", venue_type: "public", starts_at: new Date(start).toISOString(), status: "done", capacity: 8 })
      .returning({ id: events.id });
    for (const name of ["Ana", "Paolo", "Mika"]) {
      const userId = await profileId(name);
      await db.insert(event_rsvps).values({ event_id: e.id, user_id: userId, status: "going" });
      await db.insert(checkins).values({ event_id: e.id, user_id: userId, status: "here" });
    }
    const [q] = await db
      .insert(icebreakers)
      .values({ community_id: id, day: `wrap-${Date.now()}`, prompt: "Best trip?", kind: "text", posted_at: new Date().toISOString() })
      .returning({ id: icebreakers.id });
    await db.insert(icebreaker_answers).values({ icebreaker_id: q.id, user_id: await profileId("Ana"), body: "Kyoto in autumn", hearts: ["x", "y"] });
    await db.insert(messages).values({ community_id: id, sender_id: await profileId("Ana"), sender_type: "member", body: "That was fun", status: "visible" });
    await buildWeeklyWraps();
    return { ok: true };
  },
  /** F2: how many emails are queued for a person. */
  outboxFor: async ({ name }) => {
    const db = await getDb();
    const rows = await db.select({ kind: outbox.kind }).from(outbox).where(and(eq(outbox.user_id, await profileId(String(name)))));
    return { kinds: rows.map((r) => r.kind) };
  },
};
