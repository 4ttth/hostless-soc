import { savePushSubscription } from "@/app/actions/push";

// Turning push notifications on in this browser: shared by the bell in a group's header and the
// one-time "Turn on notifications" card in the installed app.

export function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export type PushResult = { ok: true } | { ok: false; blocked: boolean; error?: string };

/** Asks for permission, subscribes this browser and saves the subscription. */
export async function turnOnPush(vapidKey: string): Promise<PushResult> {
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if ((await Notification.requestPermission()) !== "granted") {
    return { ok: false, blocked: Notification.permission === "denied" };
  }
  const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
  const res = await savePushSubscription(sub.toJSON());
  if (!res.ok) {
    await sub.unsubscribe();
    return { ok: false, blocked: false, error: res.error ?? "Couldn't turn on notifications." };
  }
  return { ok: true };
}
