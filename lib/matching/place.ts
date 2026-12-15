import "server-only";
import { and, count, eq, inArray, isNull, or } from "drizzle-orm";
import { blocks, communities, community_memory, memberships, nowIso, profiles, user } from "@/db/schema";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { CITIES, type City, REGION_OF } from "@/lib/taxonomy";
import { generateIdentity } from "./identity";
import { maybeFinishForming } from "@/lib/groups/forming";
import { joinHub } from "@/lib/demo/mindcraft";
import { welcomeSoon } from "@/lib/agent/welcome";
import { chooseCommunity, groupInterests, pickPersonas, withoutBlocked, type CandidatePersona } from "./score";

export type Placement = {
  communityId: string;
};

/** Personas added to a new group. With the seeker, that makes a group of 7. */
const PERSONAS_PER_GROUP = 6;

/**
 * Puts a user into exactly one community. Idempotent: returns the existing membership if any.
 * "Try the demo" accounts join the shared Mindcraft group (lib/demo/mindcraft.ts); legacy
 * anonymous demo sessions still get a private sandbox.
 */
export async function placeUser(userId: string, isDemo: boolean): Promise<Placement> {
  const db = await getDb();

  const [current] = await db
    .select({ community_id: memberships.community_id })
    .from(memberships)
    .where(eq(memberships.user_id, userId))
    .limit(1);
  if (current) return { communityId: current.community_id };

  const [profile] = await db
    .select({ display_name: profiles.display_name, city: profiles.city, interests: profiles.interests })
    .from(profiles)
    .where(eq(profiles.id, userId));
  if (!profile?.city || !CITIES.includes(profile.city as City)) {
    throw new Error("Profile is not ready for matching");
  }
  const seeker = { city: profile.city as City, interests: profile.interests };

  if (!isDemo) {
    const joined = await joinExisting(userId, profile.display_name, seeker);
    if (joined) return { communityId: joined };
  } else if (!(await isAnonymousAccount(userId))) {
    return { communityId: await joinHub(userId, profile.display_name) };
  }
  return createCommunity(userId, seeker, isDemo);
}

async function isAnonymousAccount(userId: string): Promise<boolean> {
  const db = await getDb();
  const [u] = await db.select({ anon: user.isAnonymous }).from(user).where(eq(user.id, userId));
  return !!u?.anon;
}

async function joinExisting(
  userId: string,
  displayName: string,
  seeker: { city: City; interests: string[] },
): Promise<string | null> {
  const db = await getDb();
  const rows = await db
    .select({ id: communities.id, city: communities.city, interests: communities.interests, memberCount: count(memberships.user_id) })
    .from(communities)
    .leftJoin(memberships, eq(memberships.community_id, communities.id))
    .where(
      and(
        inArray(communities.city, CITIES.filter((c) => REGION_OF[c] === REGION_OF[seeker.city])),
        isNull(communities.sandbox_owner),
        eq(communities.is_demo, false),
        eq(communities.visibility, "public"),
      ),
    )
    .groupBy(communities.id);

  const widened = await widenedCommunities();
  const target = chooseCommunity(seeker, withoutBlocked(rows, await blockedCommunities(userId)), widened);
  if (!target) return null;

  await db.insert(memberships).values({ community_id: target, user_id: userId, joined_at: nowIso() });
  await maybeFinishForming(target);
  await insertMessage({
    community_id: target,
    sender_type: "system",
    sender_id: null,
    body: `${displayName} joined the group.`,
  });
  await welcomeSoon(target);
  return target;
}

async function createCommunity(
  userId: string,
  seeker: { city: City; interests: string[] },
  isDemo: boolean,
): Promise<Placement> {
  const db = await getDb();

  const personaRows = await db
    .select({ id: profiles.id, city: profiles.city, interests: profiles.interests, persona_config: profiles.persona_config })
    .from(profiles)
    .where(eq(profiles.is_persona, true));
  const candidates: CandidatePersona[] = personaRows
    .filter((p) => (p.persona_config as { role?: string } | null)?.role === "member")
    .map((p) => ({
      id: p.id,
      city: p.city as City,
      interests: p.interests,
      activity: Number((p.persona_config as { activity?: number }).activity ?? 3),
    }));
  // F1: real groups start "forming" with real people only; personas live in demo sandboxes.
  const personaIds = isDemo ? pickPersonas(seeker, candidates, PERSONAS_PER_GROUP) : [];
  const personas = candidates.filter((c) => personaIds.includes(c.id));

  const interests = groupInterests([seeker.interests, seeker.interests, ...personas.map((p) => p.interests)]);
  const identity = await generateIdentity(seeker.city, interests);

  let community: { id: string };
  try {
    [community] = await db
      .insert(communities)
      .values({
        name: identity.name,
        description: identity.description,
        city: seeker.city,
        interests,
        is_demo: isDemo,
        status: isDemo ? "active" : "forming",
        sandbox_owner: isDemo ? userId : null,
      })
      .returning({ id: communities.id });
  } catch (err) {
    // Unique sandbox index: a concurrent request (e.g. a double submit) already created it.
    if (isDemo) {
      const [existing] = await db.select({ id: communities.id }).from(communities).where(eq(communities.sandbox_owner, userId));
      if (existing) return { communityId: existing.id };
    }
    throw err;
  }

  const now = nowIso();
  await db.insert(memberships).values([
    // The host welcomes the human on its first turn; personas count as existing members.
    { community_id: community.id, user_id: userId, joined_at: now },
    ...personaIds.map((id) => ({ community_id: community.id, user_id: id, joined_at: now, welcomed_at: now })),
  ]);

  await db.insert(community_memory).values({ community_id: community.id });
  await insertMessage({
    community_id: community.id,
    sender_type: "host",
    sender_id: null,
    body: identity.welcome_message,
  });

  return { communityId: community.id };
}

/** Communities with someone this user blocked, or who blocked them. */
async function blockedCommunities(userId: string): Promise<Set<string>> {
  const db = await getDb();
  const pairs = await db
    .select({ a: blocks.blocker_id, b: blocks.blocked_id })
    .from(blocks)
    .where(or(eq(blocks.blocker_id, userId), eq(blocks.blocked_id, userId)));
  const others = pairs.map((p) => (p.a === userId ? p.b : p.a));
  if (!others.length) return new Set();
  const rows = await db.select({ id: memberships.community_id }).from(memberships).where(inArray(memberships.user_id, others));
  return new Set(rows.map((r) => r.id));
}

async function widenedCommunities(): Promise<Map<string, number>> {
  const { widenedSteps } = await import("@/lib/groups/forming");
  return widenedSteps();
}
