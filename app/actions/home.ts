"use server";

import { z } from "zod";
import { wave, waveAll } from "@/lib/energy/data";
import { requireOnboardedUserId } from "@/lib/session";

export async function waveAt(communityId: string, targetId: string): Promise<{ ok?: true; sent?: boolean; error?: string }> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(communityId).success || !z.string().uuid().safeParse(targetId).success) return { error: "Bad request." };
  try {
    return { ok: true, sent: await wave(userId, communityId, targetId) };
  } catch (err) {
    console.error("wave failed", err);
    return { error: "Couldn't wave. Try again." };
  }
}

export async function waveEveryone(communityId: string): Promise<{ ok?: true; sent?: boolean; error?: string }> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(communityId).success) return { error: "Bad request." };
  try {
    return { ok: true, sent: await waveAll(userId, communityId) };
  } catch (err) {
    console.error("orb wave failed", err);
    return { error: "Couldn't wave. Try again." };
  }
}
