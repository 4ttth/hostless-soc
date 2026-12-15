"use server";

import { and, count, eq } from "drizzle-orm";
import { after } from "next/server";
import { memberships, messages, nowIso, profiles } from "@/db/schema";
import { runHostTick } from "@/lib/agent/tick";
import { canDirectDemo } from "@/lib/demo/director";
import { ensurePersonas } from "@/lib/personas/ensure";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { demoModeOn } from "@/lib/config";
import { requireUserId } from "@/lib/session";

// Demo director: lets the owner of a demo sandbox trigger scripted moments on cue.
// Only works in the caller's own sandbox; real communities are never touched.

const SCAM_SCRIPTS = [
  "Hi guys!! 👋 Limited slots na lang sa crypto investment group ko 💯 5k lang via GCash, 30% weekly returns guaranteed. Message me on Telegram before slots run out 🔥",
  "Hello barkada! Earn 5k a day from home, legit 💸 Send 1,500 to my GCash for the starter kit, last 3 slots today only!",
  "Guys may promo ako, sure profit daily 🤑 join na: bit.ly/kita-agad. Hurry, limited slots!",
];

/** A scammer persona joins and posts a scam. The instant hold catches it; the host reviews and removes it. */
export async function sendInScammer(communityId: string): Promise<{ error?: string }> {
  const userId = await requireUserId();
  if (!(await demoModeOn())) return { error: "Demo mode is off." };
  if (!(await canDirectDemo(userId, communityId))) return { error: "Only the presenter can use the demo controls here." };
  await ensurePersonas(); // the scammer is a simulated member: create it if this database has none yet
  const db = await getDb();
  const [kyle] = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(and(eq(profiles.display_name, "Kyle Mendoza"), eq(profiles.is_persona, true)));
  if (!kyle) return { error: "Scammer persona not seeded." };

  await db
    .insert(memberships)
    .values({ community_id: communityId, user_id: kyle.id, joined_at: nowIso(), welcomed_at: nowIso() })
    .onConflictDoNothing();
  await insertMessage({ community_id: communityId, sender_type: "system", sender_id: null, body: "Kyle Mendoza joined the group." });
  const [{ n }] = await db
    .select({ n: count() })
    .from(messages)
    .where(and(eq(messages.community_id, communityId), eq(messages.sender_id, kyle.id)));
  try {
    await insertMessage({
      community_id: communityId,
      sender_id: kyle.id,
      sender_type: "member",
      body: SCAM_SCRIPTS[n % SCAM_SCRIPTS.length],
      created_at: nowIso(),
    });
  } catch (err) {
    console.error("scam post failed", err);
    return { error: "Couldn't post the scam message." };
  }

  // Review right away (after a short pause so the "held" state is visible in the demo).
  after(async () => {
    await new Promise((r) => setTimeout(r, 4000));
    await runHostTick(communityId, (task) => after(task));
  });
  return {};
}
