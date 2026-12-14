import "server-only";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { communities } from "@/db/schema";
import { getDb } from "@/lib/db";

// Atomic claims (were SECURITY DEFINER functions). Each is one conditional UPDATE ... RETURNING,
// so two concurrent callers can never both win.

const inSeconds = (s: number) => new Date(Date.now() + s * 1000).toISOString();

/** One host tick at a time per community. */
export async function tryLockCommunity(communityId: string, seconds: number): Promise<boolean> {
  const db = await getDb();
  const now = new Date().toISOString();
  const rows = await db
    .update(communities)
    .set({ locked_until: inSeconds(seconds) })
    .where(
      and(
        eq(communities.id, communityId),
        eq(communities.agent_paused, false),
        or(isNull(communities.locked_until), lt(communities.locked_until, now)),
      ),
    )
    .returning({ id: communities.id });
  return rows.length > 0;
}

export async function unlockCommunity(communityId: string) {
  const db = await getDb();
  await db.update(communities).set({ locked_until: null }).where(eq(communities.id, communityId));
}

/** Persona chatter cooldown (only while the community's simulation is on). */
export async function claimPersonaTurn(communityId: string, cooldownSeconds: number): Promise<boolean> {
  const db = await getDb();
  const now = new Date().toISOString();
  const rows = await db
    .update(communities)
    .set({ personas_next_at: inSeconds(cooldownSeconds) })
    .where(
      and(
        eq(communities.id, communityId),
        eq(communities.simulation_enabled, true),
        or(isNull(communities.personas_next_at), lt(communities.personas_next_at, now)),
      ),
    )
    .returning({ id: communities.id });
  return rows.length > 0;
}

/** Host turn cooldown, shared by the cron heartbeat and viewer-triggered turns. */
export async function claimHostTurn(communityId: string, cooldownSeconds: number): Promise<boolean> {
  const db = await getDb();
  const now = new Date().toISOString();
  const rows = await db
    .update(communities)
    .set({ host_next_at: inSeconds(cooldownSeconds) })
    .where(
      and(
        eq(communities.id, communityId),
        eq(communities.agent_paused, false),
        or(isNull(communities.host_next_at), lt(communities.host_next_at, now)),
      ),
    )
    .returning({ id: communities.id });
  return rows.length > 0;
}
