import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { event_rsvps, events, memberships, poll_votes, polls, profiles } from "@/db/schema";
import { getDb } from "@/lib/db";

/** Members of a community with their profiles. Server-side: includes persona_config. */
export async function loadMembers(communityId: string) {
  const db = await getDb();
  return db
    .select({
      user_id: memberships.user_id,
      welcomed_at: memberships.welcomed_at,
      muted_until: memberships.muted_until,
      display_name: profiles.display_name,
      avatar_url: profiles.avatar_url,
      bio: profiles.bio,
      city: profiles.city,
      interests: profiles.interests,
      availability: profiles.availability,
      photo_opt_out: profiles.photo_opt_out,
      is_persona: profiles.is_persona,
      persona_config: profiles.persona_config,
    })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(eq(memberships.community_id, communityId));
}

export type MemberRow = Awaited<ReturnType<typeof loadMembers>>[number];

type EventStatus = (typeof events.$inferSelect)["status"];

/** Events with their polls (and votes) and RSVPs, newest first. */
export async function loadEventsDetailed(communityId: string, opts: { statuses?: EventStatus[]; limit?: number } = {}) {
  const db = await getDb();
  const conditions = [eq(events.community_id, communityId)];
  if (opts.statuses) conditions.push(inArray(events.status, opts.statuses));
  const rows = await db
    .select()
    .from(events)
    .where(and(...conditions))
    .orderBy(desc(events.created_at))
    .limit(opts.limit ?? 50);
  if (rows.length === 0) return [];

  const ids = rows.map((e) => e.id);
  const [pollRows, rsvpRows] = await Promise.all([
    db.select().from(polls).where(inArray(polls.event_id, ids)),
    db.select().from(event_rsvps).where(inArray(event_rsvps.event_id, ids)),
  ]);
  const voteRows = pollRows.length
    ? await db.select().from(poll_votes).where(inArray(poll_votes.poll_id, pollRows.map((p) => p.id)))
    : [];

  return rows.map((e) => ({
    ...e,
    polls: pollRows
      .filter((p) => p.event_id === e.id)
      .map((p) => ({ ...p, poll_votes: voteRows.filter((v) => v.poll_id === p.id) })),
    event_rsvps: rsvpRows.filter((r) => r.event_id === e.id),
  }));
}

export type DetailedEvent = Awaited<ReturnType<typeof loadEventsDetailed>>[number];
