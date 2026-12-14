"use server";

import { removeSubscription, saveSubscription } from "@/lib/push/subscriptions";
import { requireUserId } from "@/lib/session";

// This browser's push subscription, for the signed-in member (rules in lib/push/subscriptions.ts).

export async function savePushSubscription(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return saveSubscription(await requireUserId(), input);
}

export async function removePushSubscription(endpoint: unknown): Promise<void> {
  await removeSubscription(await requireUserId(), endpoint);
}
