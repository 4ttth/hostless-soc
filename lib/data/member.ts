import "server-only";
import { and, desc, eq, inArray, isNull, ne, notInArray, or } from "drizzle-orm";
import {
  agent_actions,
  blocks,
  communities,
  event_rsvps,
  events,
  memberships,
  messages,
  photos,
  poll_votes,
  polls,
  profiles,
} from "@/db/schema";
import { isMember, sharedProfileIds } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { publishPoll } from "@/lib/live/publish";
import { processedUrl } from "@/lib/photos/pipeline";
import { setRsvp, type RsvpChoice } from "./rsvp";

// Everything a member reads or changes, with the rules the old RLS policies enforced.
// Each function takes the verified viewer id (from the session, never from the client).

/** Profile columns members may see about each other (never persona_config). */
const PUBLIC_PROFILE = {
  id: profiles.id,
  display_name: profiles.display_name,
  avatar_url: profiles.avatar_url,
  bio: profiles.bio,
  is_persona: profiles.is_persona,
};

export type PublicProfile = { id: string; display_name: string; avatar_url: string | null; bio: string | null; is_persona: boolean };

const CHAT = {
  id: messages.id,
  sender_id: messages.sender_id,
  sender_type: messages.sender_type,
  body: messages.body,
  status: messages.status,
  created_at: messages.created_at,
  poll_id: messages.poll_id,
  event_id: messages.event_id,
  photo_id: messages.photo_id,
};

const ACTION = {
  id: agent_actions.id,
  tool: agent_actions.tool,
  reason: agent_actions.reason,
  status: agent_actions.status,
  result: agent_actions.result,
  created_at: agent_actions.created_at,
};

/** Rows go to the browser without internal ids it doesn't need. */
function withoutCommunity<T extends { community_id: string }>(row: T): Omit<T, "community_id"> {
  const copy: Partial<T> = { ...row };
  delete copy.community_id;
  return copy as Omit<T, "community_id">;
}

/** messages_select: members see their community's messages; a held one only by its sender. */
const visibleTo = (viewerId: string) => or(ne(messages.status, "held"), eq(messages.sender_id, viewerId));

/** Everything the community page needs, or null for non-members (who then get a 404). */
export async function loadCommunityPage(viewerId: string, communityId: string) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  const [[community], memberRows, recent, actions] = await Promise.all([
    db
      .select({
        id: communities.id,
        name: communities.name,
        description: communities.description,
        city: communities.city,
        interests: communities.interests,
        banner_path: communities.banner_path,
        sandbox_owner: communities.sandbox_owner,
        simulation_enabled: communities.simulation_enabled,
        visibility: communities.visibility,
        host_state: communities.host_state,
        host_state_reason: communities.host_state_reason,
        host_resting_until: communities.host_resting_until,
        is_demo: communities.is_demo,
        created_at: communities.created_at,
      })
      .from(communities)
      .where(eq(communities.id, communityId)),
    db
      .select(PUBLIC_PROFILE)
      .from(memberships)
      .innerJoin(profiles, eq(profiles.id, memberships.user_id))
      .where(eq(memberships.community_id, communityId)),
    listMessages(viewerId, communityId),
    listActions(viewerId, communityId, 30),
  ]);
  if (!community) return null;
  return { community, members: memberRows, messages: recent ?? [], actions: actions ?? [] };
}

/** The latest messages the viewer may see, oldest first. */
export async function listMessages(viewerId: string, communityId: string, limit = 60) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  // F3: people you blocked disappear from your view of the chat.
  const blocked = (await db.select({ id: blocks.blocked_id }).from(blocks).where(eq(blocks.blocker_id, viewerId))).map((b) => b.id);
  const rows = await db
    .select(CHAT)
    .from(messages)
    .where(
      and(
        eq(messages.community_id, communityId),
        visibleTo(viewerId),
        blocked.length ? or(isNull(messages.sender_id), notInArray(messages.sender_id, blocked)) : undefined,
      ),
    )
    .orderBy(desc(messages.created_at), desc(messages.id))
    .limit(limit);
  // A removed message keeps its place, but its text is gone.
  return rows.reverse().map((m) => (m.status === "removed" ? { ...m, body: "[removed by host]" } : m));
}

/** agent_actions_select: the activity feed is for members. */
export async function listActions(viewerId: string, communityId: string, limit = 50) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  return db
    .select(ACTION)
    .from(agent_actions)
    .where(eq(agent_actions.community_id, communityId))
    .orderBy(desc(agent_actions.created_at))
    .limit(limit);
}

/** profiles_select: yourself and people you share a community with. */
export async function getProfiles(viewerId: string, ids: string[]): Promise<PublicProfile[]> {
  const visible = await sharedProfileIds(viewerId, ids);
  if (visible.size === 0) return [];
  const db = await getDb();
  return db.select(PUBLIC_PROFILE).from(profiles).where(inArray(profiles.id, [...visible]));
}

/** For tagging faces: the roster with photo preferences (members only). */
export async function getRoster(viewerId: string, communityId: string) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  return db
    .select({ id: profiles.id, name: profiles.display_name, photo_opt_out: profiles.photo_opt_out })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(eq(memberships.community_id, communityId));
}

/** polls_select + poll_votes_select. */
export async function getPoll(viewerId: string, pollId: string) {
  const db = await getDb();
  const [poll] = await db
    .select({
      id: polls.id,
      community_id: polls.community_id,
      question: polls.question,
      options: polls.options,
      status: polls.status,
      closes_at: polls.closes_at,
    })
    .from(polls)
    .where(eq(polls.id, pollId));
  if (!poll || !(await isMember(viewerId, poll.community_id))) return null;
  const votes = await db
    .select({ user_id: poll_votes.user_id, option_index: poll_votes.option_index })
    .from(poll_votes)
    .where(eq(poll_votes.poll_id, pollId));
  return { poll: withoutCommunity(poll), votes };
}

/** poll_votes_insert/update: members vote (or change their vote) on open polls, as themselves. */
export async function votePoll(viewerId: string, pollId: string, optionIndex: number): Promise<boolean> {
  const db = await getDb();
  const [poll] = await db
    .select({ community_id: polls.community_id, status: polls.status, options: polls.options })
    .from(polls)
    .where(eq(polls.id, pollId));
  if (!poll || poll.status !== "open") return false;
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) return false;
  if (!(await isMember(viewerId, poll.community_id))) return false;
  await db
    .insert(poll_votes)
    .values({ poll_id: pollId, user_id: viewerId, option_index: optionIndex })
    .onConflictDoUpdate({ target: [poll_votes.poll_id, poll_votes.user_id], set: { option_index: optionIndex } });
  await publishPoll(poll.community_id, pollId);
  return true;
}

/** events_select + event_rsvps_select. */
export async function getEvent(viewerId: string, eventId: string) {
  const db = await getDb();
  const [event] = await db
    .select({
      id: events.id,
      community_id: events.community_id,
      title: events.title,
      description: events.description,
      status: events.status,
      starts_at: events.starts_at,
      venue_name: events.venue_name,
      venue_address: events.venue_address,
      venue_maps_url: events.venue_maps_url,
      venue_verified: events.venue_verified,
      venue_place_id: events.venue_place_id,
      invite_image_path: events.invite_image_path,
      capacity: events.capacity,
      risk_level: events.risk_level,
      risk_reasons: events.risk_reasons,
    })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event || !(await isMember(viewerId, event.community_id))) return null;
  const rsvps = await db
    .select({ user_id: event_rsvps.user_id, status: event_rsvps.status })
    .from(event_rsvps)
    .where(eq(event_rsvps.event_id, eventId));
  return { event: withoutCommunity(event), rsvps };
}

/** event_rsvps_insert/update: members RSVP to scheduled events, as themselves; capacity decides. */
export async function rsvpEvent(viewerId: string, eventId: string, choice: RsvpChoice): Promise<string | null> {
  const db = await getDb();
  const [event] = await db
    .select({ community_id: events.community_id, status: events.status })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event || event.status !== "scheduled") return null;
  if (!(await isMember(viewerId, event.community_id))) return null;
  return setRsvp(event.community_id, eventId, viewerId, choice);
}

/** photos_select: members see finished photos; uploaders also see their own in progress. */
export async function getPhotoMeta(viewerId: string, photoId: string) {
  const db = await getDb();
  const [photo] = await db
    .select({
      community_id: photos.community_id,
      uploader_id: photos.uploader_id,
      status: photos.status,
      processed_path: photos.processed_path,
      faces_blurred: photos.faces_blurred,
      width: photos.width,
      height: photos.height,
    })
    .from(photos)
    .where(eq(photos.id, photoId));
  if (!photo || !(await isMember(viewerId, photo.community_id))) return null;
  if (photo.status !== "ready" && photo.uploader_id !== viewerId) return null;
  return {
    src: photo.processed_path ? processedUrl(photoId, photo.processed_path) : null,
    blurred: photo.faces_blurred,
    width: photo.width,
    height: photo.height,
    processedPath: photo.processed_path,
    status: photo.status,
    uploaderId: photo.uploader_id,
  };
}

/** app_config_select: readable by anyone signed in. */
export { demoModeOn } from "@/lib/config";
