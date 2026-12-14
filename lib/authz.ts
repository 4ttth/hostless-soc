import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { communities, memberships } from "@/db/schema";
import { getDb } from "@/lib/db";

// Who may see and do what. These replace the Postgres RLS policies one for one; every
// member-facing read or write in lib/data/* calls them, and scripts/test-authz.mts checks
// each rule. The service code (agent, matching, personas) runs as the server and skips them.

/** RLS is_member(): the viewer belongs to the community. Returns their membership row. */
export async function membershipOf(userId: string, communityId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ muted_until: memberships.muted_until })
    .from(memberships)
    .where(and(eq(memberships.community_id, communityId), eq(memberships.user_id, userId)))
    .limit(1);
  return row ?? null;
}

export async function isMember(userId: string, communityId: string): Promise<boolean> {
  return (await membershipOf(userId, communityId)) !== null;
}

/** RLS can_post(): a member who isn't muted for repeated safety removals. */
export async function canPost(userId: string, communityId: string, now = Date.now()): Promise<boolean> {
  const m = await membershipOf(userId, communityId);
  return !!m && (!m.muted_until || Date.parse(m.muted_until) < now);
}

/** RLS shares_community(): profiles are visible to people who share a community. */
export async function sharedProfileIds(viewerId: string, otherIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(otherIds)];
  if (ids.length === 0) return new Set();
  const db = await getDb();
  const mine = db.select({ id: memberships.community_id }).from(memberships).where(eq(memberships.user_id, viewerId));
  const rows = await db
    .selectDistinct({ id: memberships.user_id })
    .from(memberships)
    .where(and(inArray(memberships.community_id, mine), inArray(memberships.user_id, ids)));
  const visible = new Set(rows.map((r) => r.id));
  if (ids.includes(viewerId)) visible.add(viewerId);
  return visible;
}

/** Demo controls work only in the caller's own sandbox. */
export async function ownsSandbox(userId: string, communityId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ owner: communities.sandbox_owner })
    .from(communities)
    .where(eq(communities.id, communityId))
    .limit(1);
  return !!row && row.owner === userId;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
