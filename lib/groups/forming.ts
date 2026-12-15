import "server-only";
import { and, count, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { INVITE_DAYS } from "@/constants/invites";
import { app_config, communities, group_waitlist, invite_links, memberships, nowIso, profiles } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { isMember } from "@/lib/authz";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { isEnabled } from "@/lib/flags";
import { publishRefresh } from "@/lib/live/publish";
import { welcomeSoon } from "@/lib/agent/welcome";
import { jaccard } from "@/lib/matching/score";
import { appUrl, enqueueEmail } from "@/lib/notify/outbox";

// F1 "Group still forming": a real group starts with its first people and opens up (host plans
// meetups) once `threshold` real people are in. Invite links and "Widen search" help it fill.

export class FormingError extends Error {}

const widenKey = (id: string) => `widen:${id}`;

export async function humanCount(communityId: string): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(and(eq(memberships.community_id, communityId), eq(profiles.is_persona, false)));
  return r?.n ?? 0;
}

/** Promotes a forming group once enough real people joined; the host says hello to everyone. */
export async function maybeFinishForming(communityId: string): Promise<boolean> {
  const db = await getDb();
  const [c] = await db.select({ status: communities.status, threshold: communities.threshold, city: communities.city, interests: communities.interests, name: communities.name }).from(communities).where(eq(communities.id, communityId));
  if (!c || c.status !== "forming") return false;
  if ((await humanCount(communityId)) < c.threshold) {
    await publishRefresh(communityId, "forming");
    return false;
  }
  const done = await db.update(communities).set({ status: "active" }).where(and(eq(communities.id, communityId), eq(communities.status, "forming"))).returning({ id: communities.id });
  if (!done.length) return false;
  await insertMessage({ community_id: communityId, sender_type: "host", sender_id: null, body: "We're all here! I'll suggest a first meetup soon. Say hi and tell everyone one thing you'd love to do together." });
  await track("group_formed", { threshold: c.threshold }, { communityId });
  await publishRefresh(communityId, "forming");
  await notifyWaitlist(communityId, c.city, c.interests, c.name);
  return true;
}

/** "Wait smarter": people waiting in this city with overlapping interests get an invite. */
async function notifyWaitlist(communityId: string, city: string, interests: string[], name: string) {
  const db = await getDb();
  const waiting = await db.select().from(group_waitlist).where(and(eq(group_waitlist.city, city), isNull(group_waitlist.notified_at)));
  for (const w of waiting.filter((x) => jaccard(x.interests, interests) >= 0.2).slice(0, 10)) {
    const code = await createInvite(communityId, null);
    await enqueueEmail({ kind: "group_ready", userId: w.user_id, dedupeKey: `waitlist:${w.user_id}:${communityId}`, payload: { name, url: appUrl(`/i/${code}`) } });
    await db.update(group_waitlist).set({ notified_at: nowIso() }).where(eq(group_waitlist.user_id, w.user_id));
  }
}

function newCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

export async function createInvite(communityId: string, createdBy: string | null): Promise<string> {
  const db = await getDb();
  const code = newCode();
  await db.insert(invite_links).values({ code, community_id: communityId, created_by: createdBy, expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString() });
  return code;
}

/** A member's share link for their group (reuses a live one). */
export async function inviteLinkFor(userId: string, communityId: string): Promise<string> {
  if (!(await isMember(userId, communityId))) throw new FormingError("Not found.");
  const db = await getDb();
  const [live] = await db
    .select({ code: invite_links.code })
    .from(invite_links)
    .where(and(eq(invite_links.community_id, communityId), eq(invite_links.created_by, userId), gt(invite_links.expires_at, nowIso()), sql`${invite_links.uses} < ${invite_links.max_uses}`))
    .limit(1);
  const code = live?.code ?? (await createInvite(communityId, userId));
  await track("invite_link_created", {}, { userId, communityId });
  return appUrl(`/i/${code}`);
}

/** The group a still-valid invite code leads to, for "You're invited to …" before sign-in. */
export async function peekInvite(code: string): Promise<{ groupName: string; bannerPath: string | null } | null> {
  const db = await getDb();
  const [row] = await db
    .select({ name: communities.name, banner: communities.banner_path, expires_at: invite_links.expires_at, uses: invite_links.uses, max_uses: invite_links.max_uses })
    .from(invite_links)
    .innerJoin(communities, eq(communities.id, invite_links.community_id))
    .where(eq(invite_links.code, code));
  if (!row || Date.parse(row.expires_at) < Date.now() || row.uses >= row.max_uses) return null;
  return { groupName: row.name, bannerPath: row.banner };
}

/** Opens an invite: joins the group (idempotent) and returns its id. */
export async function acceptInvite(userId: string, code: string): Promise<string> {
  const db = await getDb();
  const [inv] = await db.select().from(invite_links).where(eq(invite_links.code, code));
  if (!inv || Date.parse(inv.expires_at) < Date.now() || inv.uses >= inv.max_uses) throw new FormingError("This invite has expired. Ask your friend for a new link.");
  if (await isMember(userId, inv.community_id)) return inv.community_id;
  const [p] = await db.select({ name: profiles.display_name }).from(profiles).where(eq(profiles.id, userId));
  await db.insert(memberships).values({ community_id: inv.community_id, user_id: userId, joined_at: nowIso() }).onConflictDoNothing();
  await db.update(invite_links).set({ uses: sql`${invite_links.uses} + 1` }).where(eq(invite_links.code, code));
  await insertMessage({ community_id: inv.community_id, sender_type: "system", sender_id: null, body: `${p?.name ?? "Someone"} joined with an invite.` });
  await track("invite_accepted", {}, { userId, communityId: inv.community_id });
  await maybeFinishForming(inv.community_id);
  await welcomeSoon(inv.community_id);
  return inv.community_id;
}

export const WIDEN_STEPS = 2;

/** One step at a time, each asked for by a member: nearby cities, then related interests. */
export async function widenSearch(userId: string, communityId: string): Promise<number> {
  if (!(await isMember(userId, communityId))) throw new FormingError("Not found.");
  const db = await getDb();
  const step = Math.min(WIDEN_STEPS, ((await widenedSteps()).get(communityId) ?? 0) + 1);
  await db.insert(app_config).values({ key: widenKey(communityId), value: step }).onConflictDoUpdate({ target: app_config.key, set: { value: step } });
  await track("match_widened", { step }, { userId, communityId });
  return step;
}

export async function widenedSteps(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.select({ key: app_config.key, value: app_config.value }).from(app_config).where(sql`${app_config.key} like 'widen:%'`);
  // Rows from before steps existed hold `true`: that widening was about interests (step 2).
  return new Map(rows.map((r) => [r.key.slice(6), typeof r.value === "number" ? r.value : WIDEN_STEPS]));
}

export async function joinWaitlist(userId: string, communityId: string) {
  if (!(await isMember(userId, communityId))) throw new FormingError("Not found.");
  const db = await getDb();
  const [p] = await db.select({ city: profiles.city, interests: profiles.interests }).from(profiles).where(eq(profiles.id, userId));
  if (!p?.city) throw new FormingError("Finish your profile first.");
  await db
    .insert(group_waitlist)
    .values({ user_id: userId, community_id: communityId, city: p.city, interests: p.interests })
    .onConflictDoUpdate({ target: group_waitlist.user_id, set: { community_id: communityId, notified_at: null } });
  await track("waitlist_joined", {}, { userId, communityId });
}

export async function formingState(communityId: string) {
  const db = await getDb();
  const [c] = await db.select({ status: communities.status, threshold: communities.threshold }).from(communities).where(eq(communities.id, communityId));
  if (!c || c.status !== "forming" || !(await isEnabled("group_forming", { communityId }))) return null;
  return { here: await humanCount(communityId), threshold: c.threshold, widenStep: (await widenedSteps()).get(communityId) ?? 0 };
}

export async function formingIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const db = await getDb();
  const rows = await db.select({ id: communities.id }).from(communities).where(and(inArray(communities.id, ids), eq(communities.status, "forming")));
  return new Set(rows.map((r) => r.id));
}
