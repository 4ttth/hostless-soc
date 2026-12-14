import "server-only";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { push_subscriptions } from "@/db/schema";
import { getDb } from "@/lib/db";
import { b64urlDecode, isPushEndpoint } from "./webpush";

// A member's push subscriptions. The endpoint must belong to a known push service (we POST to it
// later), the keys must be a P-256 point and a 16-byte secret, and members only manage their own.

const MAX_PER_USER = 10;

const b64 = (bytes: number) =>
  z.string().max(200).refine((s) => {
    try {
      return /^[A-Za-z0-9_-]+$/.test(s) && b64urlDecode(s).length === bytes;
    } catch {
      return false;
    }
  });

const subscription = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, "unsupported push service"),
  keys: z.object({ p256dh: b64(65), auth: b64(16) }),
});

export async function saveSubscription(viewerId: string, input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = subscription.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This browser's push subscription wasn't accepted." };
  const db = await getDb();
  const { endpoint, keys } = parsed.data;
  const [{ n }] = await db.select({ n: count() }).from(push_subscriptions).where(eq(push_subscriptions.user_id, viewerId));
  const [mine] = await db
    .select({ id: push_subscriptions.id })
    .from(push_subscriptions)
    .where(and(eq(push_subscriptions.endpoint, endpoint), eq(push_subscriptions.user_id, viewerId)));
  if (!mine && n >= MAX_PER_USER) return { ok: false, error: "Too many devices have notifications on. Turn one off first." };
  // One endpoint = one browser: if it was signed in as someone else, it now belongs to this account.
  await db
    .insert(push_subscriptions)
    .values({ user_id: viewerId, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({ target: push_subscriptions.endpoint, set: { user_id: viewerId, p256dh: keys.p256dh, auth: keys.auth, failures: 0 } });
  return { ok: true };
}

export async function removeSubscription(viewerId: string, endpoint: unknown): Promise<void> {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return;
  const db = await getDb();
  await db.delete(push_subscriptions).where(and(eq(push_subscriptions.endpoint, endpoint), eq(push_subscriptions.user_id, viewerId)));
}
