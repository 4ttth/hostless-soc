import "server-only";
import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { checkins, event_rsvps, events, meetup_feedback, safety_flags } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { isMember } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { publishRefresh } from "@/lib/live/publish";

// F9: check-in on the day (a 4-digit code the first arrival sees and shares in person), and a
// private "did it go OK?" card the next morning. An "uncomfortable" answer goes to the safety queue.

export class CheckinError extends Error {}

const OPENS_BEFORE_MS = 30 * 60_000;
const DEFAULT_LENGTH_MS = 2 * 3600_000;

export function checkinWindow(startsAt: string, endsAt: string | null) {
  const start = Date.parse(startsAt);
  return { opens: start - OPENS_BEFORE_MS, start, ends: endsAt ? Date.parse(endsAt) : start + DEFAULT_LENGTH_MS };
}

function newCode() {
  return String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000));
}

/** Cron (every 2 min): give meetups that open soon a check-in code. */
export async function assignCodes(now = Date.now()) {
  const db = await getDb();
  const soon = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.status, "scheduled"), isNull(events.checkin_code), lte(events.starts_at, new Date(now + OPENS_BEFORE_MS).toISOString()), gte(events.starts_at, new Date(now - DEFAULT_LENGTH_MS).toISOString())));
  for (const e of soon) await db.update(events).set({ checkin_code: newCode() }).where(and(eq(events.id, e.id), isNull(events.checkin_code)));
  return soon.length;
}

async function loadEvent(eventId: string) {
  const db = await getDb();
  const [e] = await db.select().from(events).where(eq(events.id, eventId));
  return e ?? null;
}

export async function checkinState(eventId: string, userId: string) {
  const e = await loadEvent(eventId);
  if (!e?.starts_at || !(await isMember(userId, e.community_id))) return null;
  const db = await getDb();
  const rows = await db.select().from(checkins).where(eq(checkins.event_id, eventId));
  const going = await db.select({ n: sql<number>`count(*)` }).from(event_rsvps).where(and(eq(event_rsvps.event_id, eventId), eq(event_rsvps.status, "going")));
  const mine = rows.find((r) => r.user_id === userId)?.status ?? null;
  const here = rows.filter((r) => r.status === "here").length;
  return {
    window: checkinWindow(e.starts_at, e.ends_at),
    mine,
    here,
    going: Number(going[0]?.n ?? 0),
    // Only people already there see the code, so they can share it in person.
    code: mine === "here" ? e.checkin_code : null,
    needsCode: here > 0,
  };
}

export async function checkIn(userId: string, eventId: string, status: "here" | "late" | "cant", code?: string) {
  const e = await loadEvent(eventId);
  if (!e?.starts_at || e.status !== "scheduled" || !(await isMember(userId, e.community_id))) throw new CheckinError("Not found.");
  const w = checkinWindow(e.starts_at, e.ends_at);
  const now = Date.now();
  if (status === "here") {
    if (now < w.opens || now > w.ends) throw new CheckinError("Check-in opens 30 minutes before the start.");
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(checkins).where(and(eq(checkins.event_id, eventId), eq(checkins.status, "here")));
    if (Number(n) > 0 && code !== e.checkin_code) throw new CheckinError("That code doesn't match. Ask someone who's there.");
    if (!e.checkin_code) await db.update(events).set({ checkin_code: newCode() }).where(eq(events.id, eventId));
  }
  const db = await getDb();
  await db.insert(checkins).values({ event_id: eventId, user_id: userId, status }).onConflictDoUpdate({ target: [checkins.event_id, checkins.user_id], set: { status, created_at: new Date().toISOString() } });
  await track("checkin", { status }, { userId, communityId: e.community_id });
  await publishRefresh(e.community_id, "checkin");
}

/** Meetups that ended in the last 3 days which this member went to and hasn't rated. */
export async function pendingFeedback(userId: string, communityId: string) {
  const db = await getDb();
  const now = Date.now();
  const recent = await db
    .select({ id: events.id, title: events.title, starts_at: events.starts_at, ends_at: events.ends_at })
    .from(events)
    .innerJoin(event_rsvps, and(eq(event_rsvps.event_id, events.id), eq(event_rsvps.user_id, userId), eq(event_rsvps.status, "going")))
    .where(and(eq(events.community_id, communityId), inArray(events.status, ["scheduled", "done"]), gte(events.starts_at, new Date(now - 3 * 86_400_000).toISOString())))
    .orderBy(desc(events.starts_at));
  const ended = recent.filter((e) => e.starts_at && checkinWindow(e.starts_at, e.ends_at).ends < now);
  if (!ended.length) return null;
  const done = await db.select({ id: meetup_feedback.event_id }).from(meetup_feedback).where(and(eq(meetup_feedback.user_id, userId), inArray(meetup_feedback.event_id, ended.map((e) => e.id))));
  return ended.find((e) => !done.some((d) => d.id === e.id)) ?? null;
}

export async function giveFeedback(userId: string, eventId: string, rating: number, uncomfortable: boolean, note: string | null) {
  const e = await loadEvent(eventId);
  if (!e || !(await isMember(userId, e.community_id))) throw new CheckinError("Not found.");
  const db = await getDb();
  await db.insert(meetup_feedback).values({ event_id: eventId, user_id: userId, rating, uncomfortable, note: note?.slice(0, 500) || null }).onConflictDoNothing();
  if (uncomfortable) {
    await db.insert(safety_flags).values({
      community_id: e.community_id,
      target_type: "event",
      target_id: eventId,
      flag_type: "risky_event",
      severity: "high",
      action_taken: "flagged",
      source: "heuristic",
      model_reason: "A member said they felt uncomfortable at this meetup.",
      evidence: { note: note?.slice(0, 500) ?? null, reporter: userId },
    });
  }
  await track("meetup_feedback", { rating, uncomfortable }, { userId, communityId: e.community_id });
}

/** Showed up to N of M meetups they said Going to (reliability, shown on the roster). */
export async function reliability(userIds: string[]) {
  if (!userIds.length) return new Map<string, { here: number; going: number }>();
  const db = await getDb();
  const going = await db
    .select({ user_id: event_rsvps.user_id, n: sql<number>`count(*)` })
    .from(event_rsvps)
    .innerJoin(events, eq(events.id, event_rsvps.event_id))
    .where(and(inArray(event_rsvps.user_id, userIds), eq(event_rsvps.status, "going"), eq(events.status, "done")))
    .groupBy(event_rsvps.user_id);
  const here = await db
    .select({ user_id: checkins.user_id, n: sql<number>`count(*)` })
    .from(checkins)
    .where(and(inArray(checkins.user_id, userIds), eq(checkins.status, "here")))
    .groupBy(checkins.user_id);
  return new Map(userIds.map((id) => [id, { going: Number(going.find((g) => g.user_id === id)?.n ?? 0), here: Number(here.find((h) => h.user_id === id)?.n ?? 0) }]));
}
