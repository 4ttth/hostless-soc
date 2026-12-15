import "server-only";
import { eq, inArray, or } from "drizzle-orm";
import { communities, profiles, user } from "@/db/schema";
import { getDb } from "@/lib/db";
import { eventIdsOf, queueMediaPurge } from "@/lib/media-purge";

// Bulk clean-up for the admin console and scripts/wipe.mts. Deleting a community cascades to its
// memberships, messages, polls, events, photos, memory, host runs/actions, flags, requests, invites.
// Its media in R2 (banner, invites, photos) is purged by a queued job (lib/media-purge.ts).

const BATCH = 40; // D1 caps bound parameters per statement

function chunks<T>(xs: T[], n = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export type WipeResult = { communities: number; profiles: number; accounts: number; mediaPurgeQueued: boolean };

/**
 * Deletes communities (rows cascade) and queues the purge of their R2 media (H4). The queue
 * retries on failure, and the nightly orphan sweep catches anything a purge missed.
 */
export async function deleteCommunities(ids: string[]): Promise<{ communities: number; mediaPurgeQueued: boolean }> {
  if (!ids.length) return { communities: 0, mediaPurgeQueued: false };
  const db = await getDb();
  const eventIds = await eventIdsOf(ids);
  for (const batch of chunks(ids)) await db.delete(communities).where(inArray(communities.id, batch));
  let mediaPurgeQueued = true;
  try {
    await queueMediaPurge(ids, eventIds);
  } catch (err) {
    // Rows are gone either way; the nightly sweep removes the media.
    console.error("queueing media purge failed", err);
    mediaPurgeQueued = false;
  }
  return { communities: ids.length, mediaPurgeQueued };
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

/** "Try the demo" accounts (email demo accounts and old anonymous ones): the auth user (sessions cascade) and its profile. */
export async function deleteAnonymousAccounts(): Promise<number> {
  const db = await getDb();
  const rows = await db.select({ id: user.id }).from(user).where(or(eq(user.isAnonymous, true), eq(user.isDemo, true)));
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
  return { communities: c.communities, profiles: personas, accounts, mediaPurgeQueued: c.mediaPurgeQueued };
}
