import "server-only";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { checkins, communities, event_rsvps, events, meetup_feedback } from "@/db/schema";
import { getDb } from "@/lib/db";

/** A 3 on the 5-step scale ("Okay") or better, with nobody uncomfortable, counts as went OK. */
const OK_RATING = 3;

export async function meetupOutcomes(limit = 50) {
  const db = await getDb();
  const past = await db
    .select({ id: events.id, title: events.title, startsAt: events.starts_at, group: communities.name })
    .from(events)
    .innerJoin(communities, eq(communities.id, events.community_id))
    .where(and(inArray(events.status, ["scheduled", "done"]), lt(events.starts_at, new Date().toISOString())))
    .orderBy(desc(events.starts_at))
    .limit(limit);
  if (!past.length) return [];
  const ids = past.map((p) => p.id);
  const [going, here, feedback] = await Promise.all([
    db.select({ event_id: event_rsvps.event_id }).from(event_rsvps).where(and(inArray(event_rsvps.event_id, ids), eq(event_rsvps.status, "going"))),
    db.select({ event_id: checkins.event_id }).from(checkins).where(and(inArray(checkins.event_id, ids), eq(checkins.status, "here"))),
    db.select().from(meetup_feedback).where(inArray(meetup_feedback.event_id, ids)),
  ]);
  return past.map((p) => {
    const answers = feedback.filter((f) => f.event_id === p.id);
    return {
      ...p,
      startsAt: p.startsAt!,
      going: going.filter((r) => r.event_id === p.id).length,
      came: here.filter((r) => r.event_id === p.id).length,
      answers: answers.length,
      ok: answers.filter((a) => a.rating >= OK_RATING && !a.uncomfortable).length,
      uncomfortable: answers.filter((a) => a.uncomfortable).length,
    };
  });
}
