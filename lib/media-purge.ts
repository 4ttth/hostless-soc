import "server-only";
import { and, inArray, isNotNull } from "drizzle-orm";
import { communities, events, photos } from "@/db/schema";
import { getDb } from "@/lib/db";
import { enqueueJob, registerJob } from "@/lib/jobs/queue";
import { platform } from "@/lib/platform";

// R2 clean-up (IMPLEMENTATION-PLAN H4). Deleting a community queues a purge of its media
// (banner, invite art, photos); a nightly sweep removes anything no row points to any more
// (e.g. communities removed by a cascade, superseded photo renders).

export const MEDIA_PURGE_JOB = "media_purge";

/** Key prefixes owned by these communities and their events. */
export function mediaPrefixesFor(communityIds: string[], eventIds: string[]): string[] {
  return [
    ...communityIds.map((id) => `banners/${id}.`),
    ...communityIds.flatMap((id) => [`photos/original/${id}/`, `photos/public/${id}/`]),
    ...eventIds.map((id) => `invites/${id}.`),
  ];
}

async function listKeys(prefix: string): Promise<string[]> {
  const { MEDIA } = await platform();
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await MEDIA.list({ prefix, cursor });
    keys.push(...page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

export async function deleteKeys(keys: string[]): Promise<number> {
  const { MEDIA } = await platform();
  for (let i = 0; i < keys.length; i += 1000) await MEDIA.delete(keys.slice(i, i + 1000));
  return keys.length;
}

export async function purgePrefixes(prefixes: string[]): Promise<number> {
  let deleted = 0;
  for (const prefix of prefixes) deleted += await deleteKeys(await listKeys(prefix));
  return deleted;
}

export async function queueMediaPurge(communityIds: string[], eventIds: string[]) {
  if (!communityIds.length && !eventIds.length) return;
  await enqueueJob(MEDIA_PURGE_JOB, { prefixes: mediaPrefixesFor(communityIds, eventIds) });
}

registerJob(MEDIA_PURGE_JOB, async (payload) => {
  const prefixes = Array.isArray(payload.prefixes) ? payload.prefixes.filter((p): p is string => typeof p === "string") : [];
  await purgePrefixes(prefixes);
});

const UUID_IN_KEY = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/** Keys in R2 that no row references (banners, invites, photos). */
export async function findOrphanKeys(): Promise<string[]> {
  const db = await getDb();
  const [bannerKeys, inviteKeys, originalKeys, publicKeys] = await Promise.all([
    listKeys("banners/"),
    listKeys("invites/"),
    listKeys("photos/original/"),
    listKeys("photos/public/"),
  ]);
  const idOf = (key: string) => UUID_IN_KEY.exec(key)?.[1] ?? null;

  const communityIds = new Set((await db.select({ id: communities.id }).from(communities)).map((r) => r.id));
  const eventIds = new Set((await db.select({ id: events.id }).from(events)).map((r) => r.id));
  const photoRows = await db
    .select({ id: photos.id, original: photos.original_path, processed: photos.processed_path })
    .from(photos)
    .where(and(isNotNull(photos.id)));
  const originals = new Set(photoRows.map((p) => p.original));
  const processed = new Set(photoRows.map((p) => p.processed).filter((p): p is string => !!p));

  const orphans: string[] = [];
  for (const k of bannerKeys) if (!communityIds.has(idOf(k) ?? "")) orphans.push(k);
  for (const k of inviteKeys) if (!eventIds.has(idOf(k) ?? "")) orphans.push(k);
  for (const k of originalKeys) if (!originals.has(k)) orphans.push(k);
  // Re-blurs write a new public copy; only the current one is referenced.
  for (const k of publicKeys) if (!processed.has(k)) orphans.push(k);
  return orphans;
}

/** Nightly: deletes orphaned media. Returns how many objects were removed. */
export async function sweepOrphanMedia(): Promise<number> {
  return deleteKeys(await findOrphanKeys());
}

/** Event ids of these communities (before their rows are deleted). */
export async function eventIdsOf(communityIds: string[]): Promise<string[]> {
  if (!communityIds.length) return [];
  const db = await getDb();
  const out: string[] = [];
  for (let i = 0; i < communityIds.length; i += 40) {
    const rows = await db.select({ id: events.id }).from(events).where(inArray(events.community_id, communityIds.slice(i, i + 40)));
    out.push(...rows.map((r) => r.id));
  }
  return out;
}

