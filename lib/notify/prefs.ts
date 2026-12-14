import "server-only";
import { eq } from "drizzle-orm";
import { notification_prefs } from "@/db/schema";
import { getDb } from "@/lib/db";

export type Prefs = typeof notification_prefs.$inferSelect;
export const PREF_KEYS = ["email_confirmed", "email_day_before", "email_2h", "email_changes", "digest_weekly"] as const;
export type PrefKey = (typeof PREF_KEYS)[number];

export async function getPrefs(userId: string): Promise<Prefs> {
  const db = await getDb();
  const [row] = await db.select().from(notification_prefs).where(eq(notification_prefs.user_id, userId));
  if (row) return row;
  await db.insert(notification_prefs).values({ user_id: userId }).onConflictDoNothing();
  const [created] = await db.select().from(notification_prefs).where(eq(notification_prefs.user_id, userId));
  return created;
}

export async function setPref(userId: string, key: PrefKey, on: boolean) {
  await getPrefs(userId);
  const db = await getDb();
  await db.update(notification_prefs).set({ [key]: on, updated_at: new Date().toISOString() }).where(eq(notification_prefs.user_id, userId));
}

export async function userForToken(token: string): Promise<string | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const db = await getDb();
  const [row] = await db.select({ user_id: notification_prefs.user_id }).from(notification_prefs).where(eq(notification_prefs.unsub_token, token));
  return row?.user_id ?? null;
}

/** One click, no login: every reminder email off. */
export async function unsubscribeAll(token: string): Promise<boolean> {
  const userId = await userForToken(token);
  if (!userId) return false;
  const db = await getDb();
  await db
    .update(notification_prefs)
    .set({ email_confirmed: false, email_day_before: false, email_2h: false, email_changes: false, digest_weekly: false, updated_at: new Date().toISOString() })
    .where(eq(notification_prefs.user_id, userId));
  return true;
}
