// Scenario fixtures for the end-to-end tests: each sets up server state for one flow and returns ids.
// Features add theirs here. Arguments come from the test as JSON.
import { and, eq } from "drizzle-orm";
import { app_config, checkins, event_rsvps, events, icebreaker_answers, icebreakers, messages, outbox, plan_responses, plan_suggestions, profiles } from "../../db/schema";
import { buildWeeklyWraps } from "../../lib/energy/data";
import { publishDueSuggestions } from "../../lib/plans/anonymous";
import { pauseCommunity, resumeCommunity } from "../../lib/ai/budget";
import { manilaDay } from "../../lib/ai/budget-core";
import { getDb } from "../../lib/db";
import { manilaAt, manilaWeekStart } from "../../lib/time";
import { setRsvp } from "../../lib/data/rsvp";
import { answer, postRoundups } from "../../lib/icebreakers/data";
import { maintainPlans } from "../../lib/plans/data";

export type Fixture = (args: Record<string, unknown>) => Promise<unknown>;

async function profileId(name: string) {
  const db = await getDb();
  const [p] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.display_name, name));
  return p.id;
}

export const FIXTURES: Record<string, Fixture> = {
  /** Demo mode on or off ("Try the demo", Mindcraft, simulated members). The world starts with it off. */
  demoMode: async ({ on = true }) => {
    const db = await getDb();
    await db
      .insert(app_config)
      .values({ key: "demo_mode", value: !!on })
      .onConflictDoUpdate({ target: app_config.key, set: { value: !!on } });
    return { on: !!on };
  },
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
  /** Two members have already answered today's question with the same activity. */
  hikingAnswers: async ({ groupId }) => {
    const db = await getDb();
    const id = String(groupId);
    const [q] = await db.select({ id: icebreakers.id }).from(icebreakers).where(and(eq(icebreakers.community_id, id), eq(icebreakers.day, manilaDay())));
    await db.delete(icebreaker_answers).where(eq(icebreaker_answers.icebreaker_id, q.id));
    await answer(await profileId("Mika"), q.id, "A long hiking day", null);
    await answer(await profileId("Rafa"), q.id, "Hiking, always", null);
    return { ok: true };
  },
  /** Waitlist: a full meetup where the first in line has two no-shows, then a spot opens. */
  waitlist: async ({ groupId }) => {
    const db = await getDb();
    const id = String(groupId);
    const [mika, rafa, kyle] = await Promise.all(["Mika", "Rafa", "Kyle"].map(profileId));
    const make = async (title: string, status: "done" | "scheduled", capacity: number) =>
      (await db.insert(events).values({ community_id: id, title, venue_type: "public", starts_at: new Date(Date.now() + (status === "done" ? -86_400_000 : 30 * 86_400_000)).toISOString(), status, capacity }).returning({ id: events.id }))[0].id;
    const missed: string[] = [];
    for (let i = 0; i < 2; i++) {
      const past = await make(`Missed ${i} ${Date.now()}`, "done", 8);
      missed.push(past);
      await db.insert(event_rsvps).values([{ event_id: past, user_id: mika, status: "going" }, { event_id: past, user_id: kyle, status: "going" }]);
      await db.insert(checkins).values({ event_id: past, user_id: kyle, status: "here" });
    }
    const meetup = await make(`Full house ${Date.now()}`, "scheduled", 1);
    await setRsvp(id, meetup, kyle, "going");
    await setRsvp(id, meetup, mika, "going");
    await setRsvp(id, meetup, rafa, "going");
    await setRsvp(id, meetup, kyle, "not_going");
    const rows = await db.select().from(event_rsvps).where(eq(event_rsvps.event_id, meetup));
    const status = (user: string) => rows.find((r) => r.user_id === user)?.status;
    const emails = await db.select({ kind: outbox.kind, userId: outbox.user_id }).from(outbox);
    const promotedEmail = emails.some((m) => m.kind === "meetup_promoted" && m.userId === rafa);
    // Whoever gave up their spot must have no reminder left queued.
    const queued = await db.select({ key: outbox.dedupe_key }).from(outbox).where(and(eq(outbox.user_id, kyle), eq(outbox.status, "queued")));
    const kyleStillQueued = queued.filter((q) => q.key.startsWith(`meetup:${meetup}:`)).length;
    const result = { mika: status(mika), rafa: status(rafa), promotedEmail, kyleStillQueued };
    // Leave nothing behind for other specs.
    for (const eventId of [meetup, ...missed]) await db.delete(events).where(eq(events.id, eventId));
    return result;
  },
  /** An idea most people passed on, and an old one nobody picked up; then the hourly upkeep. */
  ideaUpkeep: async ({ groupId }) => {
    const db = await getDb();
    const id = String(groupId);
    const week = manilaWeekStart(Date.now());
    const [passed] = await db
      .insert(plan_suggestions)
      .values({ community_id: id, week_start: new Date(week).toISOString(), title: `Karaoke night ${Date.now()}`, source: "planner" })
      .returning({ id: plan_suggestions.id, title: plan_suggestions.title });
    for (const name of ["Mika", "Rafa", "Kyle"]) await db.insert(plan_responses).values({ suggestion_id: passed.id, user_id: await profileId(name), response: "out" });
    const [stale] = await db
      .insert(plan_suggestions)
      .values({ community_id: id, week_start: new Date(week - 14 * 86_400_000).toISOString(), title: "Old idea", source: "chat", created_at: new Date(Date.now() - 20 * 86_400_000).toISOString() })
      .returning({ id: plan_suggestions.id });
    await maintainPlans();
    const after = await db.select({ id: plan_suggestions.id, status: plan_suggestions.status }).from(plan_suggestions).where(eq(plan_suggestions.community_id, id));
    return { title: passed.title, passed: after.find((s) => s.id === passed.id)?.status, stale: after.find((s) => s.id === stale.id)?.status };
  },
  /** F7: today's question. */
  icebreaker: async ({ groupId }) => {
    const db = await getDb();
    const [q] = await db
      .insert(icebreakers)
      .values({ community_id: String(groupId), day: manilaDay(), prompt: "What song is stuck in your head lately?", kind: "text", posted_at: new Date().toISOString() })
      .onConflictDoUpdate({ target: [icebreakers.community_id, icebreakers.day], set: { prompt: "What song is stuck in your head lately?", kind: "text", options: [], posted_at: new Date().toISOString(), roundup_at: null } })
      .returning({ id: icebreakers.id });
    // Answering hides the card, so every test starts with nobody having answered.
    await db.delete(icebreaker_answers).where(eq(icebreaker_answers.icebreaker_id, q.id));
    return { ok: true };
  },
  /** The host's roundup of today's answers, as if it were midday and the question had been up since morning. */
  roundup: async ({ groupId }) => {
    const db = await getDb();
    const noon = manilaAt(Date.now(), 12);
    await db
      .update(icebreakers)
      .set({ posted_at: new Date(noon - 7 * 3600_000).toISOString(), roundup_at: null })
      .where(and(eq(icebreakers.community_id, String(groupId)), eq(icebreakers.day, manilaDay())));
    return { posted: await postRoundups(noon) };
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
