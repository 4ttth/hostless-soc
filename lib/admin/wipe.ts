import "server-only";
import { eq, inArray } from "drizzle-orm";
import { communities, events, profiles, user } from "@/db/schema";
import { getDb } from "@/lib/db";
import { platform } from "@/lib/platform";

// Bulk clean-up for the admin console and scripts/wipe.mts. Deleting a community cascades to its
// memberships, messages, polls, events, photos, memory, host runs/actions, flags, requests, invites.
// Its media in R2 (banner, invites, photos) is deleted too.

const BATCH = 40; // D1 caps bound parameters per statement

function chunks<T>(xs: T[], n = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

async function deleteMediaFor(communityIds: string[], eventIds: string[]) {
  const { MEDIA } = await platform();
  const keys: string[] = [];
  const prefixes = [
    ...communityIds.map((id) => `banners/${id}.`),
    ...communityIds.flatMap((id) => [`photos/original/${id}/`, `photos/public/${id}/`]),
    ...eventIds.map((id) => `invites/${id}.`),
  ];
  for (const prefix of prefixes) {
    let cursor: string | undefined;
    do {
      const page = await MEDIA.list({ prefix, cursor });
      keys.push(...page.objects.map((o) => o.key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
  }
  for (const batch of chunks(keys, 1000)) await MEDIA.delete(batch);
  return keys.length;
}

export type WipeResult = { communities: number; profiles: number; accounts: number; mediaObjects: number };

export async function deleteCommunities(ids: string[]): Promise<{ communities: number; mediaObjects: number }> {
  if (!ids.length) return { communities: 0, mediaObjects: 0 };
  const db = await getDb();
  const eventIds: string[] = [];
  for (const batch of chunks(ids)) {
    eventIds.push(...(await db.select({ id: events.id }).from(events).where(inArray(events.community_id, batch))).map((e) => e.id));
  }
  let mediaObjects = 0;
  try {
    mediaObjects = await deleteMediaFor(ids, eventIds);
  } catch (err) {
    console.error("media clean-up failed (rows still deleted)", err);
  }
  for (const batch of chunks(ids)) await db.delete(communities).where(inArray(communities.id, batch));
  return { communities: ids.length, mediaObjects };
}

/** Demo sandboxes only. */
export async function deleteDemoCommunities() {
  const db = await getDb();
  const rows = await db.select({ id: communities.id }).from(communities).where(eq(communities.is_demo, true));
  return deleteCommunities(rows.map((r) => r.id));
}

/** Simulated members (and everything they posted). Re-seed with `npm run seed:personas`. */
export async function deletePersonas(): Promise<number> {
  const db = await getDb();
  const rows = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.is_persona, true));
  for (const batch of chunks(rows.map((r) => r.id))) await db.delete(profiles).where(inArray(profiles.id, batch));
  return rows.length;
}

/** "Try the demo" accounts: the auth user (sessions cascade) and its profile. */
export async function deleteAnonymousAccounts(): Promise<number> {
  const db = await getDb();
  const rows = await db.select({ id: user.id }).from(user).where(eq(user.isAnonymous, true));
  for (const batch of chunks(rows.map((r) => r.id))) {
    await db.delete(profiles).where(inArray(profiles.id, batch));
    await db.delete(user).where(inArray(user.id, batch));
  }
  return rows.length;
}

/** Every community, simulated member and demo account. Real email accounts and profiles stay. */
export async function wipeAll(): Promise<WipeResult> {
  const db = await getDb();
  const all = await db.select({ id: communities.id }).from(communities);
  const c = await deleteCommunities(all.map((r) => r.id));
  const personas = await deletePersonas();
  const accounts = await deleteAnonymousAccounts();
  return { communities: c.communities, profiles: personas, accounts, mediaObjects: c.mediaObjects };
}
