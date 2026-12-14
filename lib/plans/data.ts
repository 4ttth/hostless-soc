import "server-only";
import { and, desc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { communities, event_rsvps, events, memberships, plan_responses, plan_suggestions, profiles, trip_plans } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { isMember } from "@/lib/authz";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { isEnabled } from "@/lib/flags";
import { publishRefresh } from "@/lib/live/publish";
import { enqueueEmail, cancelQueued } from "@/lib/notify/outbox";
import { manilaWeekStart } from "@/lib/time";
import { detectIdea, PLAN_QUORUM, weeklyIdeas } from "./core";

// F5 Week ahead + F6 smart decisions. Suggestions collect "I'm in" until quorum; then the host is
// asked to plan it (propose_event → poll → confirmed event). From then on event_rsvps owns attendance.

export class PlanError extends Error {}

const weekKey = (t = Date.now()) => new Date(manilaWeekStart(t)).toISOString();

export async function suggestionsFor(communityId: string, viewerId: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(plan_suggestions)
    .where(and(eq(plan_suggestions.community_id, communityId), ne(plan_suggestions.status, "dismissed"), gte(plan_suggestions.created_at, new Date(Date.now() - 14 * 86_400_000).toISOString())))
    .orderBy(desc(plan_suggestions.created_at));
  if (!rows.length) return [];
  const responses = await db.select().from(plan_responses).where(inArray(plan_responses.suggestion_id, rows.map((r) => r.id)));
  const eventIds = rows.map((r) => r.event_id).filter((x): x is string => !!x);
  const evs = eventIds.length ? await db.select({ id: events.id, status: events.status, venue_name: events.venue_name }).from(events).where(inArray(events.id, eventIds)) : [];
  return rows.map((r) => {
    const rs = responses.filter((x) => x.suggestion_id === r.id);
    const ev = evs.find((e) => e.id === r.event_id) ?? null;
    return {
      ...r,
      inIds: rs.filter((x) => x.response === "in").map((x) => x.user_id),
      mine: rs.find((x) => x.user_id === viewerId)?.response ?? null,
      event: ev,
    };
  });
}

export type SuggestionView = Awaited<ReturnType<typeof suggestionsFor>>[number];

/** "I'm in" / "Not for me". At quorum the suggestion is promoted and the host is asked to plan it. */
export async function respond(userId: string, suggestionId: string, response: "in" | "out") {
  const db = await getDb();
  const [s] = await db.select().from(plan_suggestions).where(eq(plan_suggestions.id, suggestionId));
  if (!s || !(await isMember(userId, s.community_id))) throw new PlanError("Not found.");
  await db
    .insert(plan_responses)
    .values({ suggestion_id: suggestionId, user_id: userId, response })
    .onConflictDoUpdate({ target: [plan_responses.suggestion_id, plan_responses.user_id], set: { response, updated_at: new Date().toISOString() } });
  await track("plan_response", { response, source: s.source }, { userId, communityId: s.community_id });
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(plan_responses).where(and(eq(plan_responses.suggestion_id, suggestionId), eq(plan_responses.response, "in")));
  if (s.status === "open" && Number(n) >= PLAN_QUORUM) {
    const promoted = await db.update(plan_suggestions).set({ status: "promoted" }).where(and(eq(plan_suggestions.id, suggestionId), eq(plan_suggestions.status, "open"))).returning({ id: plan_suggestions.id });
    if (promoted.length) {
      await insertMessage({ community_id: s.community_id, sender_type: "host", sender_id: null, body: `${n} of you are in for "${s.title}". I'll find a time and a public place and post a quick poll.` });
      await track("plan_promoted", { source: s.source }, { communityId: s.community_id });
    }
  }
  await publishRefresh(s.community_id, "plans");
  return { inCount: Number(n) };
}

/** Promoted suggestions still waiting for the host's proposal (a tick signal). */
export async function pendingPromotions(communityId: string) {
  const db = await getDb();
  return db.select({ id: plan_suggestions.id, title: plan_suggestions.title, day_label: plan_suggestions.day_label }).from(plan_suggestions).where(and(eq(plan_suggestions.community_id, communityId), eq(plan_suggestions.status, "promoted"), isNull(plan_suggestions.event_id)));
}

/** After the host proposed a meetup, attach it to the promoted idea(s) and RSVP-free tracking continues on the event. */
export async function linkPromotionsToEvent(communityId: string, eventId: string) {
  const db = await getDb();
  await db.update(plan_suggestions).set({ event_id: eventId }).where(and(eq(plan_suggestions.community_id, communityId), eq(plan_suggestions.status, "promoted"), isNull(plan_suggestions.event_id)));
}

/** F6: a member floated an idea in chat. One open chat idea per 6 hours per group. */
export async function maybeSpotIdea(communityId: string, userId: string, messageId: number, body: string) {
  try {
    if (!(await isEnabled("smart_decisions", { communityId }))) return;
    const title = detectIdea(body);
    if (!title) return;
    const db = await getDb();
    const [recent] = await db
      .select({ id: plan_suggestions.id })
      .from(plan_suggestions)
      .where(and(eq(plan_suggestions.community_id, communityId), eq(plan_suggestions.source, "chat"), gte(plan_suggestions.created_at, new Date(Date.now() - 6 * 3600_000).toISOString())));
    if (recent) return;
    const [s] = await db
      .insert(plan_suggestions)
      .values({ community_id: communityId, week_start: weekKey(), title, source: "chat", source_message_id: messageId, created_by: userId })
      .returning({ id: plan_suggestions.id });
    await db.insert(plan_responses).values({ suggestion_id: s.id, user_id: userId, response: "in" });
    await track("idea_spotted", {}, { userId, communityId });
    await publishRefresh(communityId, "plans");
  } catch (err) {
    console.error("idea detection failed", err);
  }
}

export async function dismissSuggestion(userId: string, suggestionId: string) {
  return respond(userId, suggestionId, "out");
}

/** Monday 06:00: two ideas per active real group for the week. */
export async function runWeeklyPlanner(now = Date.now()) {
  const db = await getDb();
  const groups = await db.select({ id: communities.id, interests: communities.interests }).from(communities).where(and(eq(communities.status, "active"), eq(communities.is_demo, false)));
  let made = 0;
  for (const g of groups) {
    if (!(await isEnabled("week_ahead", { communityId: g.id }))) continue;
    const week = weekKey(now);
    const [exists] = await db.select({ id: plan_suggestions.id }).from(plan_suggestions).where(and(eq(plan_suggestions.community_id, g.id), eq(plan_suggestions.week_start, week), eq(plan_suggestions.source, "planner")));
    if (exists) continue;
    const avail = await db.select({ a: profiles.availability }).from(memberships).innerJoin(profiles, eq(profiles.id, memberships.user_id)).where(eq(memberships.community_id, g.id));
    const ideas = weeklyIdeas(g.interests, avail.map((x) => x.a));
    if (!ideas.length) continue;
    await db.insert(plan_suggestions).values(ideas.map((i) => ({ community_id: g.id, week_start: week, title: i.title, day_label: i.day_label, source: "planner" as const })));
    await insertMessage({ community_id: g.id, sender_type: "host", sender_id: null, body: `Your week ahead is ready: ${ideas.map((i) => `"${i.title}" (${i.day_label})`).join(" and ")}. Tap "I'm in" in Week ahead. At ${PLAN_QUORUM} people I'll plan it.` });
    made++;
  }
  return made;
}

/** This week's (and next week's) meetups in the group, for the Week ahead tab. */
export async function weekEvents(communityId: string, viewerId: string) {
  if (!(await isMember(viewerId, communityId))) return [];
  const db = await getDb();
  const since = new Date(manilaWeekStart(Date.now())).toISOString();
  const evs = await db
    .select()
    .from(events)
    .where(and(eq(events.community_id, communityId), inArray(events.status, ["polling", "scheduled", "done"]), sql`coalesce(${events.starts_at}, ${events.created_at}) >= ${since}`))
    .orderBy(events.starts_at);
  if (!evs.length) return [];
  const rsvps = await db.select().from(event_rsvps).where(inArray(event_rsvps.event_id, evs.map((e) => e.id)));
  return evs.map((e) => ({ ...e, rsvps: rsvps.filter((r) => r.event_id === e.id) }));
}

export async function eventDetail(communityId: string, eventId: string, viewerId: string) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  const [e] = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.community_id, communityId)));
  if (!e) return null;
  const rsvps = await db.select().from(event_rsvps).where(eq(event_rsvps.event_id, eventId));
  const [trip] = await db.select().from(trip_plans).where(and(eq(trip_plans.event_id, eventId), eq(trip_plans.user_id, viewerId)));
  return { ...e, rsvps, trip: trip ?? null };
}

export const TRIP_MODES = ["walk", "jeepney", "ride", "with_friend"] as const;

/** F5 "Plan your trip": private to the member; queues a "time to leave" email. */
export async function saveTrip(userId: string, eventId: string, mode: (typeof TRIP_MODES)[number], leaveAt: string, withUserId: string | null) {
  const db = await getDb();
  const [e] = await db.select({ community_id: events.community_id, starts_at: events.starts_at }).from(events).where(eq(events.id, eventId));
  if (!e?.starts_at || !(await isMember(userId, e.community_id))) throw new PlanError("Not found.");
  const leave = Date.parse(leaveAt);
  if (!Number.isFinite(leave) || leave > Date.parse(e.starts_at) || leave < Date.parse(e.starts_at) - 6 * 3600_000) throw new PlanError("Pick a time before the meetup starts.");
  if (withUserId && !(await isMember(withUserId, e.community_id))) throw new PlanError("Not found.");
  await db
    .insert(trip_plans)
    .values({ event_id: eventId, user_id: userId, mode, leave_at: new Date(leave).toISOString(), with_user_id: withUserId })
    .onConflictDoUpdate({ target: [trip_plans.event_id, trip_plans.user_id], set: { mode, leave_at: new Date(leave).toISOString(), with_user_id: withUserId } });
  await cancelQueued(`trip:${eventId}:${userId}:`);
  if (leave - 10 * 60_000 > Date.now()) {
    await enqueueEmail({ kind: "time_to_leave", userId, payload: { eventId }, dedupeKey: `trip:${eventId}:${userId}:${leave}`, sendAfter: new Date(leave - 10 * 60_000) });
  }
  await track("trip_planned", { mode }, { userId, communityId: e.community_id });
}
