import "server-only";
import { and, count, desc, eq, gte, inArray, isNull, max, ne, notInArray, sql } from "drizzle-orm";
import {
  communities,
  community_memory,
  invites,
  join_requests,
  memberships,
  messages,
  nowIso,
  profiles,
  user,
} from "@/db/schema";
import { isMember } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { insertMessage } from "@/lib/data/messages";
import { holdReason } from "@/lib/safety/heuristics";
import { runLater } from "@/lib/defer";
import { welcomeSoon } from "@/lib/agent/welcome";
import { pickDemoPersonas } from "@/lib/personas/ensure";
import { notifyInvite } from "@/lib/push/notify";
import { CITIES, type City } from "@/lib/taxonomy";

// Groups members start, join, ask to join, and invite people to. Every function takes the
// verified viewer id from the session (never from the client) and applies the rules itself;
// scripts/test-authz.mts exercises them.

/** Soft cap on a group's size (the host plans meetups for 6-12 of them at a time). */
export const GROUP_CAP = 30;
const CREATE_PER_DAY = 3;
/** Simulated members in a group a demo account starts. */
const DEMO_GROUP_PERSONAS = 3;
const INVITES_PER_DAY = 20;
const REQUESTS_PER_DAY = 10;

export class GroupError extends Error {}

const dayAgo = () => new Date(Date.now() - 24 * 3600_000).toISOString();

/** Real (non-sandbox, non-demo) groups only: demo sandboxes are never browsable or joinable. */
const realGroup = and(isNull(communities.sandbox_owner), eq(communities.is_demo, false));

async function memberCount(communityId: string): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(memberships).where(eq(memberships.community_id, communityId));
  return n;
}

async function displayName(userId: string): Promise<string> {
  const db = await getDb();
  const [p] = await db.select({ name: profiles.display_name }).from(profiles).where(eq(profiles.id, userId));
  return p?.name ?? "Someone";
}

/** Adds a member and tells the group. Idempotent. */
export async function addMember(communityId: string, userId: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .insert(memberships)
    .values({ community_id: communityId, user_id: userId, joined_at: nowIso() })
    .onConflictDoNothing()
    .returning({ user_id: memberships.user_id });
  if (rows.length === 0) return false;
  await insertMessage({ community_id: communityId, sender_type: "system", sender_id: null, body: `${await displayName(userId)} joined the group.` });
  await welcomeSoon(communityId);
  return true;
}

// ---------------------------------------------------------------- reading

/** The viewer's groups, most recently active first. */
export async function listMyGroups(viewerId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: communities.id,
      name: communities.name,
      description: communities.description,
      city: communities.city,
      interests: communities.interests,
      visibility: communities.visibility,
      is_demo: communities.is_demo,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(communities, eq(communities.id, memberships.community_id))
    .where(eq(memberships.user_id, viewerId));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [counts, activity] = await Promise.all([
    db
      .select({ id: memberships.community_id, n: count() })
      .from(memberships)
      .where(inArray(memberships.community_id, ids))
      .groupBy(memberships.community_id),
    db
      .select({ id: messages.community_id, last: max(messages.created_at) })
      .from(messages)
      .where(inArray(messages.community_id, ids))
      .groupBy(messages.community_id),
  ]);
  const n = new Map(counts.map((c) => [c.id, c.n]));
  const last = new Map(activity.map((a) => [a.id, a.last]));
  return rows
    .map((r) => ({ ...r, members: n.get(r.id) ?? 0, lastActivity: last.get(r.id) ?? null }))
    .sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));
}

/** Groups the viewer could join, their city first. Private groups show, but only by name and topic. */
export async function browseGroups(viewerId: string, opts: { city?: string; q?: string } = {}) {
  const db = await getDb();
  const mine = db.select({ id: memberships.community_id }).from(memberships).where(eq(memberships.user_id, viewerId));
  const conditions = [realGroup, notInArray(communities.id, mine)];
  if (opts.city && CITIES.includes(opts.city as City)) conditions.push(eq(communities.city, opts.city));
  const q = opts.q?.trim().toLowerCase().slice(0, 40);
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    conditions.push(
      sql`(lower(${communities.name}) like ${like} escape '\\' or lower(${communities.interests}) like ${like} escape '\\')`,
    );
  }
  const rows = await db
    .select({
      id: communities.id,
      name: communities.name,
      description: communities.description,
      city: communities.city,
      interests: communities.interests,
      visibility: communities.visibility,
      members: count(memberships.user_id),
    })
    .from(communities)
    .leftJoin(memberships, eq(memberships.community_id, communities.id))
    .where(and(...conditions))
    .groupBy(communities.id)
    .orderBy(desc(communities.created_at))
    .limit(60);

  const ids = rows.map((r) => r.id);
  const pending = ids.length
    ? await db
        .select({ id: join_requests.community_id })
        .from(join_requests)
        .where(and(eq(join_requests.user_id, viewerId), eq(join_requests.status, "pending"), inArray(join_requests.community_id, ids)))
    : [];
  const requested = new Set(pending.map((p) => p.id));
  return rows.map((r) => ({ ...r, requested: requested.has(r.id), full: r.members >= GROUP_CAP }));
}

/** Invites waiting for the viewer, with who sent them. */
export async function listMyInvites(viewerId: string) {
  const db = await getDb();
  return db
    .select({
      id: invites.id,
      community_id: invites.community_id,
      community: communities.name,
      city: communities.city,
      inviter: profiles.display_name,
      created_at: invites.created_at,
    })
    .from(invites)
    .innerJoin(communities, eq(communities.id, invites.community_id))
    .innerJoin(profiles, eq(profiles.id, invites.inviter_id))
    .where(and(eq(invites.invitee_id, viewerId), eq(invites.status, "pending")))
    .orderBy(desc(invites.created_at));
}

/** The viewer's own join requests from the last two weeks, with the host's reasons. */
export async function listMyRequests(viewerId: string) {
  const db = await getDb();
  return db
    .select({
      id: join_requests.id,
      community_id: join_requests.community_id,
      community: communities.name,
      status: join_requests.status,
      reason: join_requests.reason,
      created_at: join_requests.created_at,
    })
    .from(join_requests)
    .innerJoin(communities, eq(communities.id, join_requests.community_id))
    .where(
      and(
        eq(join_requests.user_id, viewerId),
        ne(join_requests.status, "cancelled"),
        gte(join_requests.created_at, new Date(Date.now() - 14 * 24 * 3600_000).toISOString()),
      ),
    )
    .orderBy(desc(join_requests.created_at))
    .limit(20);
}

/** The viewer's role in a group (null if not a member). */
export async function roleIn(viewerId: string, communityId: string): Promise<"owner" | "member" | null> {
  const db = await getDb();
  const [row] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.community_id, communityId), eq(memberships.user_id, viewerId)));
  return row?.role ?? null;
}

// ---------------------------------------------------------------- creating

export type NewGroup = {
  name: string;
  description: string;
  city: City;
  interests: string[];
  visibility: "public" | "private";
};

/**
 * A member starts a group and becomes its owner. The name and description are member-written
 * (untrusted): they are checked for scam patterns here, and the host only ever sees them in the
 * untrusted part of its prompt. Its cover is a gradient seeded by the group id (lib/ui/gradient.ts).
 */
export async function createGroup(viewerId: string, input: NewGroup): Promise<{ id: string }> {
  const db = await getDb();
  const [me] = await db.select({ onboarded: profiles.onboarded_at }).from(profiles).where(eq(profiles.id, viewerId));
  if (!me?.onboarded) throw new GroupError("Finish your profile first.");
  const [account] = await db.select({ isAnonymous: user.isAnonymous, isDemo: user.isDemo }).from(user).where(eq(user.id, viewerId));
  if (account?.isAnonymous) throw new GroupError("Create an account to start a group.");
  // A demo account's group is a demo group too: shareable like any other, with a few simulated
  // members so it isn't empty while friends arrive.
  const demo = !!account?.isDemo;

  const [{ n: recent }] = await db
    .select({ n: count() })
    .from(communities)
    .where(and(eq(communities.created_by, viewerId), gte(communities.created_at, dayAgo())));
  if (recent >= CREATE_PER_DAY) throw new GroupError(`You can start up to ${CREATE_PER_DAY} groups a day.`);
  if (holdReason(`${input.name} ${input.description}`)) {
    throw new GroupError("That name or description looks like a sales or money pitch. Describe what the group does together.");
  }

  const [community] = await db
    .insert(communities)
    .values({
      name: input.name,
      description: input.description || null,
      city: input.city,
      interests: input.interests,
      visibility: input.visibility,
      origin: "created",
      created_by: viewerId,
      is_demo: demo,
    })
    .returning({ id: communities.id });
  const now = nowIso();
  await db.insert(memberships).values({ community_id: community.id, user_id: viewerId, joined_at: now, welcomed_at: now, role: "owner" });
  if (demo) {
    const personas = await pickDemoPersonas({ city: input.city as City, interests: input.interests }, DEMO_GROUP_PERSONAS);
    if (personas.length) {
      await db.insert(memberships).values(personas.map((user_id) => ({ community_id: community.id, user_id, joined_at: now, welcomed_at: now })));
    }
  }
  await db.insert(community_memory).values({ community_id: community.id });
  await insertMessage({
    community_id: community.id,
    sender_type: "host",
    sender_id: null,
    body:
      `Welcome to the group! I'm your AI host. I'll welcome new members, get conversations going, ` +
      `and plan meetups at public places around everyone's free time. Invite a few friends to get started.`,
  });
  return { id: community.id };
}

/** The owner edits the group's details. */
export async function updateGroup(viewerId: string, communityId: string, input: Omit<NewGroup, "city" | "interests">) {
  if ((await roleIn(viewerId, communityId)) !== "owner") throw new GroupError("Only the group's owner can change this.");
  if (holdReason(`${input.name} ${input.description}`)) {
    throw new GroupError("That name or description looks like a sales or money pitch.");
  }
  const db = await getDb();
  await db
    .update(communities)
    .set({ name: input.name, description: input.description || null, visibility: input.visibility })
    .where(eq(communities.id, communityId));
}

// ---------------------------------------------------------------- joining

export type JoinOutcome = { status: "joined" | "pending"; requestId?: string };

/** Public groups: join now. Private groups: a request the group's AI host reviews. */
export async function requestJoin(viewerId: string, communityId: string, rawNote: string): Promise<JoinOutcome> {
  const db = await getDb();
  if (await isMember(viewerId, communityId)) return { status: "joined" };
  const [group] = await db
    .select({ visibility: communities.visibility })
    .from(communities)
    .where(and(eq(communities.id, communityId), realGroup));
  if (!group) throw new GroupError("That group doesn't exist.");
  const [me] = await db.select({ onboarded: profiles.onboarded_at }).from(profiles).where(eq(profiles.id, viewerId));
  if (!me?.onboarded) throw new GroupError("Finish your profile first.");
  if ((await memberCount(communityId)) >= GROUP_CAP) throw new GroupError("That group is full.");

  if (group.visibility === "public") {
    await addMember(communityId, viewerId);
    return { status: "joined" };
  }

  const [{ n }] = await db
    .select({ n: count() })
    .from(join_requests)
    .where(and(eq(join_requests.user_id, viewerId), gte(join_requests.created_at, dayAgo())));
  if (n >= REQUESTS_PER_DAY) throw new GroupError("You've sent a lot of requests today. Try again tomorrow.");

  const note = rawNote.trim().slice(0, 280) || null;
  const [row] = await db
    .insert(join_requests)
    .values({ community_id: communityId, user_id: viewerId, note })
    .onConflictDoNothing()
    .returning({ id: join_requests.id });
  if (!row) return { status: "pending" }; // already waiting
  return { status: "pending", requestId: row.id };
}

export async function cancelJoinRequest(viewerId: string, requestId: string) {
  const db = await getDb();
  await db
    .update(join_requests)
    .set({ status: "cancelled", decided_at: nowIso() })
    .where(and(eq(join_requests.id, requestId), eq(join_requests.user_id, viewerId), eq(join_requests.status, "pending")));
}

/** Leaving hands ownership to the longest-standing human member. */
export async function leaveGroup(viewerId: string, communityId: string) {
  const db = await getDb();
  const role = await roleIn(viewerId, communityId);
  if (!role) return;
  const name = await displayName(viewerId);
  await db.delete(memberships).where(and(eq(memberships.community_id, communityId), eq(memberships.user_id, viewerId)));
  if (role === "owner") {
    const [heir] = await db
      .select({ id: memberships.user_id })
      .from(memberships)
      .innerJoin(profiles, eq(profiles.id, memberships.user_id))
      .where(and(eq(memberships.community_id, communityId), eq(profiles.is_persona, false)))
      .orderBy(memberships.joined_at)
      .limit(1);
    if (heir) {
      await db
        .update(memberships)
        .set({ role: "owner" })
        .where(and(eq(memberships.community_id, communityId), eq(memberships.user_id, heir.id)));
    }
  }
  await insertMessage({ community_id: communityId, sender_type: "system", sender_id: null, body: `${name} left the group.` });
}

// ---------------------------------------------------------------- invites

/**
 * Any member can invite an existing Hostless account by email. The answer is the same whether or
 * not the email exists, so invites can't be used to find out who has an account.
 */
export async function inviteByEmail(viewerId: string, communityId: string, rawEmail: string): Promise<void> {
  if (!(await isMember(viewerId, communityId))) throw new GroupError("Only members can invite people.");
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(invites)
    .where(and(eq(invites.inviter_id, viewerId), gte(invites.created_at, dayAgo())));
  if (n >= INVITES_PER_DAY) throw new GroupError(`You can send up to ${INVITES_PER_DAY} invites a day.`);
  if ((await memberCount(communityId)) >= GROUP_CAP) throw new GroupError("This group is full.");

  const email = rawEmail.trim().toLowerCase();
  const [invitee] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(sql`lower(${user.email})`, email), eq(user.isAnonymous, false)));
  if (!invitee || invitee.id === viewerId || (await isMember(invitee.id, communityId))) return;
  const created = await db
    .insert(invites)
    .values({ community_id: communityId, inviter_id: viewerId, invitee_id: invitee.id })
    .onConflictDoNothing()
    .returning({ id: invites.id });
  if (created.length) {
    const [group] = await db.select({ name: communities.name }).from(communities).where(eq(communities.id, communityId));
    const inviterName = await displayName(viewerId);
    await runLater(() => notifyInvite(invitee.id, inviterName, group?.name ?? "a group"));
  }
}

export async function respondToInvite(viewerId: string, inviteId: string, accept: boolean): Promise<string | null> {
  const db = await getDb();
  const [invite] = await db
    .update(invites)
    .set({ status: accept ? "accepted" : "declined", decided_at: nowIso() })
    .where(and(eq(invites.id, inviteId), eq(invites.invitee_id, viewerId), eq(invites.status, "pending")))
    .returning({ community_id: invites.community_id });
  if (!invite) return null;
  if (!accept) return null;
  if ((await memberCount(invite.community_id)) >= GROUP_CAP) throw new GroupError("That group filled up in the meantime.");
  await addMember(invite.community_id, viewerId);
  // An invite covers any open request for the same group.
  await db
    .update(join_requests)
    .set({ status: "approved", decided_at: nowIso(), reason: "Invited by a member." })
    .where(and(eq(join_requests.community_id, invite.community_id), eq(join_requests.user_id, viewerId), eq(join_requests.status, "pending")));
  return invite.community_id;
}
