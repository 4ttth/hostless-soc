import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { nowIso, push_subscriptions } from "@/db/schema";
import { getDb } from "@/lib/db";
import type { SoundName } from "@/lib/sound/engine";
import { encryptPayload, isPushEndpoint, vapidAuthorization } from "./webpush";

// Delivers Web Push messages to every subscribed browser of the given members. Dead subscriptions
// (404/410, or repeated failures) are removed. Without VAPID keys configured, nothing is sent.

export type PushPayload = {
  title: string;
  body: string;
  /** Where a tap opens (a path on this site). */
  url: string;
  /** Notifications with the same tag replace each other (e.g. one "new messages" per group). */
  tag?: string;
  /** The Hostless sound for it, played by the page when the app is open (lib/sound/engine.ts). */
  sound?: SoundName;
};

const MAX_FAILURES = 5;

function vapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  const subject = process.env.BETTER_AUTH_URL ?? "https://hostless.ssecka.tech";
  return { publicKey, privateKey, subject };
}

export const pushConfigured = () => vapid() !== null;

export async function pushToUsers(userIds: string[], payload: PushPayload, opts: { urgency?: "normal" | "high" } = {}) {
  const keys = vapid();
  const ids = [...new Set(userIds)];
  if (!keys || ids.length === 0) return 0;
  const db = await getDb();
  const subs = [];
  for (let i = 0; i < ids.length; i += 40) {
    subs.push(...(await db.select().from(push_subscriptions).where(inArray(push_subscriptions.user_id, ids.slice(i, i + 40)))));
  }
  const body = new TextEncoder().encode(
    JSON.stringify({ ...payload, title: payload.title.slice(0, 120), body: payload.body.slice(0, 240) }),
  );

  const results = await Promise.all(
    subs.map(async (sub) => {
      if (!isPushEndpoint(sub.endpoint)) {
        await db.delete(push_subscriptions).where(eq(push_subscriptions.id, sub.id));
        return false;
      }
      try {
        const res = await fetch(sub.endpoint, {
          method: "POST",
          headers: {
            Authorization: await vapidAuthorization(sub.endpoint, keys),
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            TTL: "86400",
            Urgency: opts.urgency ?? "normal",
          },
          body: new Uint8Array(await encryptPayload(body, sub.p256dh, sub.auth)).buffer as ArrayBuffer,
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          await db.update(push_subscriptions).set({ last_success_at: nowIso(), failures: 0 }).where(eq(push_subscriptions.id, sub.id));
          return true;
        }
        if (res.status === 404 || res.status === 410) {
          await db.delete(push_subscriptions).where(eq(push_subscriptions.id, sub.id));
          return false;
        }
        console.warn("push rejected", res.status, new URL(sub.endpoint).hostname);
      } catch (err) {
        console.warn("push failed", new URL(sub.endpoint).hostname, err instanceof Error ? err.message : err);
      }
      await db
        .update(push_subscriptions)
        .set({ failures: sql`${push_subscriptions.failures} + 1` })
        .where(eq(push_subscriptions.id, sub.id));
      await db
        .delete(push_subscriptions)
        .where(and(eq(push_subscriptions.id, sub.id), sql`${push_subscriptions.failures} >= ${MAX_FAILURES}`));
      return false;
    }),
  );
  return results.filter(Boolean).length;
}
