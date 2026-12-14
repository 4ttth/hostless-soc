// Shared helpers for the live test scripts (they run against local D1 by default; --remote for deployed).
import { and, desc, eq } from "drizzle-orm";
import { agent_actions, communities, messages, nowIso, profiles } from "../../db/schema";
import { getDb } from "../../lib/db";

let failures = 0;

export function expect(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `\n      ${detail}` : ""}`);
}

export function finish(label: string): never {
  console.log(failures ? `\n${failures} check(s) FAILED` : `\nAll ${label} checks passed`);
  process.exit(failures ? 1 : 0);
}

/** A test human (no login needed: the server code takes user ids). Removed by cleanupHuman. */
export async function newHuman(values: Partial<typeof profiles.$inferInsert> = {}): Promise<string> {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(profiles).values({ display_name: "Test member", ...values, id });
  return id;
}

/** Deletes the human's sandbox community (and everything in it) and their profile. */
export async function cleanupHuman(userId: string) {
  const db = await getDb();
  await db.delete(communities).where(eq(communities.sandbox_owner, userId));
  await db.delete(profiles).where(eq(profiles.id, userId));
}

export async function persona(name: string): Promise<string> {
  const db = await getDb();
  const [row] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(and(eq(profiles.display_name, name), eq(profiles.is_persona, true)));
  if (!row) throw new Error(`persona ${name} not seeded: run npm run seed:personas`);
  return row.id;
}

/** Push host messages and the community's birth into the past so cooldowns don't mask behavior. */
export async function ageCommunity(communityId: string, minutes: number) {
  const db = await getDb();
  const past = new Date(Date.now() - minutes * 60_000).toISOString();
  await db.update(messages).set({ created_at: past }).where(and(eq(messages.community_id, communityId), eq(messages.sender_type, "host")));
  await db.update(communities).set({ created_at: past }).where(eq(communities.id, communityId));
}

export async function lastAction(communityId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ tool: agent_actions.tool, status: agent_actions.status, reason: agent_actions.reason, result: agent_actions.result })
    .from(agent_actions)
    .where(eq(agent_actions.community_id, communityId))
    .orderBy(desc(agent_actions.created_at))
    .limit(1);
  return row ?? null;
}

/** A raw member message, as if typed (skips the rate limit, keeps the instant scam hold). */
export async function say(communityId: string, senderId: string, body: string) {
  const { insertMessage } = await import("../../lib/data/messages");
  return insertMessage({ community_id: communityId, sender_id: senderId, sender_type: "member", body, created_at: nowIso() });
}
