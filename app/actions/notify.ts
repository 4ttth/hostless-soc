"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { events } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { setRsvp } from "@/lib/data/rsvp";
import { getDb } from "@/lib/db";
import { PREF_KEYS, setPref, unsubscribeAll, userForToken, type PrefKey } from "@/lib/notify/prefs";
import { requireUserId } from "@/lib/session";
import { isMember } from "@/lib/authz";

export async function setPrefAction(key: string, on: boolean): Promise<{ ok?: true; error?: string }> {
  const userId = await requireUserId();
  if (!PREF_KEYS.includes(key as PrefKey)) return { error: "Bad request." };
  try {
    await setPref(userId, key as PrefKey, !!on);
    revalidatePath("/settings/notifications");
    return { ok: true };
  } catch (err) {
    console.error("setPref failed", err);
    return { error: "Couldn't save. Try again." };
  }
}

/** /unsubscribe/[token]: no login. */
export async function unsubscribeAction(token: string): Promise<{ ok: boolean }> {
  try {
    return { ok: await unsubscribeAll(token) };
  } catch (err) {
    console.error("unsubscribe failed", err);
    return { ok: false };
  }
}

/** "Can't make it, free my spot" from an email (token) or the app (session). */
export async function cantMakeItAction(eventId: string, token?: string): Promise<{ ok: boolean; communityId?: string }> {
  try {
    const userId = token ? await userForToken(token) : await requireUserId();
    if (!userId) return { ok: false };
    const db = await getDb();
    const [e] = await db.select({ community_id: events.community_id }).from(events).where(eq(events.id, eventId));
    if (!e || !(await isMember(userId, e.community_id))) return { ok: false };
    await setRsvp(e.community_id, eventId, userId, "not_going");
    await track("cant_make_it", { source: token ? "email" : "app" }, { userId, communityId: e.community_id });
    return { ok: true, communityId: e.community_id };
  } catch (err) {
    console.error("cantMakeIt failed", err);
    return { ok: false };
  }
}
