import "server-only";
import { eq } from "drizzle-orm";
import { app_config, communities, community_memory, event_rsvps, events, memberships, nowIso } from "@/db/schema";
import { raiseCap } from "@/lib/ai/budget";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { ensurePersonas } from "@/lib/personas/ensure";
import { welcomeSoon } from "@/lib/agent/welcome";
import { saturdayAt2 } from "./dates";

// Mindcraft: the one shared group every "Try the demo" account joins after onboarding, so a room of
// up to ~70 people can watch the same AI host at once. It has three simulated members (English,
// Taglish and Tagalog), last week's meetup, no plans yet (the host proposes one at a time everyone is
// free) and a budget sized for a crowd. Its id lives in app_config; "Reset Mindcraft" (admin)
// starts a fresh one and keeps the old one, renamed, so nothing is deleted.

const HUB_KEY = "demo_hub";
export const HUB = {
  name: "Mindcraft",
  city: "Angeles",
  interests: ["ai", "coding", "programming", "studying"],
  description: "Builders, coders and learners around Angeles: AI, coding, programming and study sessions.",
} as const;
const HUB_PERSONAS = ["ivy", "nico", "joy"];
/** A day of a busy demo room: the normal group cap (50k) would rest the host within minutes. */
const HUB_DAILY_TOKENS = 3_000_000;
/** Host actions per hour in Mindcraft (normal groups: the agent_max_actions_per_hour setting). */
export const HUB_ACTIONS_PER_HOUR = 120;
const VENUE = { name: "Holy Angel University", address: "Angeles City, Pampanga" };

type HubConfig = { id?: string; creating?: string };

async function readHub(): Promise<HubConfig | null> {
  const db = await getDb();
  const [row] = await db.select({ value: app_config.value }).from(app_config).where(eq(app_config.key, HUB_KEY));
  return (row?.value as HubConfig | undefined) ?? null;
}

async function writeHub(value: HubConfig) {
  const db = await getDb();
  await db
    .insert(app_config)
    .values({ key: HUB_KEY, value })
    .onConflictDoUpdate({ target: app_config.key, set: { value, updated_at: nowIso() } });
}

/** The current Mindcraft group's id, if it exists. */
export async function hubId(): Promise<string | null> {
  const cfg = await readHub();
  if (!cfg?.id) return null;
  const db = await getDb();
  const [c] = await db.select({ id: communities.id }).from(communities).where(eq(communities.id, cfg.id));
  return c?.id ?? null;
}

export async function isDemoHub(communityId: string): Promise<boolean> {
  return (await hubId()) === communityId;
}

/**
 * Mindcraft's id, creating it on first use. Many people finish onboarding at once, so one request
 * claims the creation (an insert only one can win) and the others wait for its id.
 */
export async function getOrCreateHub(): Promise<string> {
  const existing = await hubId();
  if (existing) return existing;
  const db = await getDb();
  const claimed = await db
    .insert(app_config)
    .values({ key: HUB_KEY, value: { creating: nowIso() } })
    .onConflictDoNothing()
    .returning({ key: app_config.key });
  if (!claimed.length) {
    for (let i = 0; i < 20; i++) {
      const cfg = await readHub();
      if (cfg?.id && (await hubId())) return cfg.id;
      // A creation that started over a minute ago died: take it over.
      if (!cfg?.creating || Date.now() - Date.parse(cfg.creating) > 60_000) break;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  const id = await createHub();
  await writeHub({ id });
  return id;
}

/** Puts a demo account in Mindcraft (once). The host welcomes them right away. */
export async function joinHub(userId: string, displayName: string): Promise<string> {
  const id = await getOrCreateHub();
  const db = await getDb();
  const added = await db
    .insert(memberships)
    .values({ community_id: id, user_id: userId, joined_at: nowIso() })
    .onConflictDoNothing()
    .returning({ user_id: memberships.user_id });
  if (added.length) {
    await insertMessage({ community_id: id, sender_type: "system", sender_id: null, body: `${displayName} joined the group.` });
    await welcomeSoon(id);
  }
  return id;
}

/**
 * Admin: a fresh Mindcraft for the next session. The old group stays (members, chat, meetups),
 * renamed and with its simulated members quiet, so nothing is lost.
 */
export async function resetHub(): Promise<string> {
  const db = await getDb();
  const old = await hubId();
  if (old) {
    const stamp = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric" }).format(new Date());
    await db
      .update(communities)
      .set({ name: `${HUB.name} (earlier session, ${stamp})`, simulation_enabled: false })
      .where(eq(communities.id, old));
  }
  const id = await createHub();
  await writeHub({ id });
  return id;
}

async function createHub(): Promise<string> {
  const db = await getDb();
  const personas = await ensurePersonas();
  const members = HUB_PERSONAS.map((k) => personas.get(k)).filter((id): id is string => !!id);
  const [c] = await db
    .insert(communities)
    .values({
      name: HUB.name,
      description: HUB.description,
      city: HUB.city,
      interests: [...HUB.interests],
      is_demo: true,
      status: "active",
      visibility: "public",
      simulation_enabled: true,
    })
    .returning({ id: communities.id });
  const now = Date.now();
  const joined = new Date(now - 10 * 86_400_000).toISOString();
  await db.insert(memberships).values(members.map((user_id) => ({ community_id: c.id, user_id, joined_at: joined, welcomed_at: joined })));
  await db.insert(community_memory).values({ community_id: c.id }).onConflictDoNothing();
  await raiseCap(c.id, HUB_DAILY_TOKENS);
  await seedCalendar(c.id, members, now);
  return c.id;
}

/**
 * Last week's meetup only, so the group has a history. Nothing upcoming and no Week ahead ideas:
 * once the room has had a few minutes to join (the demo cadence in lib/agent/signals), the host
 * proposes the next meetup itself, at times every real member picked as free.
 */
async function seedCalendar(communityId: string, members: string[], now: number) {
  const db = await getDb();
  const lastSat = saturdayAt2(now, -1);
  const iso = (t: number) => new Date(t).toISOString();
  const HOURS_3 = 3 * 3600_000;

  const [past] = await db
    .insert(events)
    .values({
      community_id: communityId,
      title: "AI study jam: prompts 101",
      description: "Laptops out, one small AI project each, then show and tell.",
      venue_name: VENUE.name,
      venue_address: VENUE.address,
      venue_type: "public",
      starts_at: iso(lastSat),
      ends_at: iso(lastSat + HOURS_3),
      status: "done",
      capacity: 30,
      reminder_sent_at: iso(lastSat - 86_400_000),
      followup_sent_at: iso(lastSat + HOURS_3 + 3600_000),
    })
    .returning({ id: events.id });
  await db
    .insert(event_rsvps)
    .values(members.map((user_id) => ({ event_id: past.id, user_id, status: "going" as const })))
    .onConflictDoNothing();

  await insertMessage({
    community_id: communityId,
    sender_type: "host",
    sender_id: null,
    body:
      "Welcome to Mindcraft! I'm your AI host. We're builders, coders and learners around Angeles. " +
      "Say hi and tell everyone what you're learning right now. I'll plan our next meetup for a time everyone's free.",
  });
}
