import "server-only";
import { and, count, countDistinct, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { checkins, communities, events, memberships, messages, plan_suggestions, profiles, weekly_wraps } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { isMember } from "@/lib/authz";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { isEnabled } from "@/lib/flags";
import { publishRefresh } from "@/lib/live/publish";
import { manilaWeekStart } from "@/lib/time";
import { energyLabel, energyScore, streak } from "./core";

// F10: the living group orb (energy), the weekly streak, waves and the Sunday wrap.

const WEEK = 7 * 86_400_000;

async function inputs(communityId: string, now = Date.now()) {
  const db = await getDb();
  const day = new Date(now - 86_400_000).toISOString();
  const week = new Date(now - WEEK).toISOString();
  const [[msg], [mem], [up], [ci]] = await Promise.all([
    db
      .select({ n: count(), people: countDistinct(messages.sender_id) })
      .from(messages)
      .where(and(eq(messages.community_id, communityId), eq(messages.sender_type, "member"), gte(messages.created_at, day))),
    db.select({ n: count() }).from(memberships).innerJoin(profiles, eq(profiles.id, memberships.user_id)).where(and(eq(memberships.community_id, communityId), eq(profiles.is_persona, false))),
    db.select({ n: count() }).from(events).where(and(eq(events.community_id, communityId), inArray(events.status, ["polling", "scheduled"]))),
    db.select({ n: count() }).from(checkins).innerJoin(events, eq(events.id, checkins.event_id)).where(and(eq(events.community_id, communityId), eq(checkins.status, "here"), gte(checkins.created_at, week))),
  ]);
  return { messages24h: msg.n, activeHumans24h: msg.people, members: mem.n, upcoming: up.n, checkins7d: ci.n };
}

/** Hourly: refresh every group's energy score and label. */
export async function refreshEnergy() {
  const db = await getDb();
  const groups = await db.select({ id: communities.id, energy: communities.energy }).from(communities);
  for (const g of groups) {
    const score = energyScore(await inputs(g.id));
    if (score === g.energy) continue;
    await db.update(communities).set({ energy: score, energy_label: energyLabel(score).label }).where(eq(communities.id, g.id));
  }
  return groups.length;
}

async function activeWeeks(communityId: string, now = Date.now()): Promise<boolean[]> {
  const db = await getDb();
  const thisWeek = manilaWeekStart(now);
  const since = new Date(thisWeek - 11 * WEEK).toISOString();
  const met = await db.select({ at: events.starts_at }).from(events).where(and(eq(events.community_id, communityId), eq(events.status, "done"), isNotNull(events.starts_at), gte(events.starts_at, since)));
  const chat = await db
    .select({ wk: sql<string>`strftime('%Y-%W', ${messages.created_at})`, people: countDistinct(messages.sender_id) })
    .from(messages)
    .where(and(eq(messages.community_id, communityId), eq(messages.sender_type, "member"), gte(messages.created_at, since)))
    .groupBy(sql`strftime('%Y-%W', ${messages.created_at})`);
  const weeks: boolean[] = [];
  for (let i = 11; i >= 0; i--) {
    const start = thisWeek - i * WEEK;
    const end = start + WEEK;
    const meetup = met.some((m) => m.at && Date.parse(m.at) >= start && Date.parse(m.at) < end);
    const key = new Date(start + 3 * 86_400_000);
    const wk = `${key.getUTCFullYear()}-${String(Math.floor((Date.UTC(key.getUTCFullYear(), key.getUTCMonth(), key.getUTCDate()) - Date.UTC(key.getUTCFullYear(), 0, 1)) / 86_400_000 / 7)).padStart(2, "0")}`;
    const lively = chat.some((c) => c.wk === wk && c.people >= 3);
    weeks.push(meetup || lively);
  }
  // This week counts only once it's earned; don't break a streak mid-week.
  if (!weeks[weeks.length - 1]) weeks.pop();
  return weeks;
}

export async function homeData(communityId: string, viewerId: string) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  const [c] = await db.select({ energy: communities.energy }).from(communities).where(eq(communities.id, communityId));
  const live = energyScore(await inputs(communityId));
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const active = await db.selectDistinct({ id: messages.sender_id }).from(messages).where(and(eq(messages.community_id, communityId), eq(messages.sender_type, "member"), gte(messages.created_at, since)));
  const [wrap] = await db.select().from(weekly_wraps).where(eq(weekly_wraps.community_id, communityId)).orderBy(desc(weekly_wraps.week_start)).limit(1);
  return {
    score: live ?? c?.energy ?? 0,
    ...energyLabel(live),
    activeIds: active.map((a) => a.id).filter((x): x is string => !!x),
    streak: streak(await activeWeeks(communityId)),
    wrap: wrap && Date.now() - Date.parse(wrap.created_at) < WEEK ? wrap : null,
  };
}

/** A wave: a light "hi" between two members, shown in chat. Once per person per day. */
export async function wave(userId: string, communityId: string, targetId: string) {
  if (userId === targetId || !(await isMember(userId, communityId)) || !(await isMember(targetId, communityId))) throw new Error("Not found.");
  const db = await getDb();
  const names = await db.select({ id: profiles.id, name: profiles.display_name }).from(profiles).where(inArray(profiles.id, [userId, targetId]));
  const from = names.find((n) => n.id === userId)?.name ?? "Someone";
  const to = names.find((n) => n.id === targetId)?.name ?? "someone";
  const body = `${from} waved at ${to} 👋`;
  const today = new Date(Date.now() - 86_400_000).toISOString();
  const [dupe] = await db.select({ id: messages.id }).from(messages).where(and(eq(messages.community_id, communityId), eq(messages.sender_type, "system"), eq(messages.body, body), gte(messages.created_at, today)));
  if (dupe) return false;
  await insertMessage({ community_id: communityId, sender_type: "system", sender_id: null, body });
  await track("wave_sent", {}, { userId, communityId });
  return true;
}

/** Sunday 18:00: a 3-slide wrap for each active group, announced by the host. */
export async function buildWeeklyWraps(now = Date.now()) {
  const db = await getDb();
  const weekStart = manilaWeekStart(now);
  const key = new Date(weekStart).toISOString();
  const since = key;
  const groups = await db.select({ id: communities.id, name: communities.name }).from(communities).where(eq(communities.status, "active"));
  let made = 0;
  for (const g of groups) {
    if (!(await isEnabled("living_orb", { communityId: g.id }))) continue;
    const [[msgs], met, next, weeks] = await Promise.all([
      db.select({ n: count(), people: countDistinct(messages.sender_id) }).from(messages).where(and(eq(messages.community_id, g.id), eq(messages.sender_type, "member"), gte(messages.created_at, since))),
      db.select({ title: events.title }).from(events).where(and(eq(events.community_id, g.id), inArray(events.status, ["done", "scheduled"]), gte(events.starts_at, since), sql`${events.starts_at} <= ${new Date(now).toISOString()}`)),
      db.select({ title: plan_suggestions.title }).from(plan_suggestions).where(and(eq(plan_suggestions.community_id, g.id), eq(plan_suggestions.status, "open"))).limit(2),
      activeWeeks(g.id, now),
    ]);
    if (msgs.n === 0 && met.length === 0) continue;
    const data = { messages: msgs.n, people: msgs.people, meetups: met.map((m) => m.title), next: next.map((n) => n.title), streak: streak(weeks).count };
    const inserted = await db.insert(weekly_wraps).values({ community_id: g.id, week_start: key, data }).onConflictDoNothing().returning({ id: weekly_wraps.id });
    if (!inserted.length) continue;
    await insertMessage({ community_id: g.id, sender_type: "host", sender_id: null, body: `Your weekly wrap is ready: ${msgs.people} of you chatted${met.length ? ` and you met up ${met.length === 1 ? "once" : `${met.length} times`}` : ""}. Open Home to see it.` });
    await publishRefresh(g.id, "wrap");
    made++;
  }
  return made;
}
