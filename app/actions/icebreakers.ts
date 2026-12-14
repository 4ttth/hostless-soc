"use server";

import { z } from "zod";
import { answer, IcebreakerError, setMuted, toggleHeart } from "@/lib/icebreakers/data";
import { requireOnboardedUserId } from "@/lib/session";

export type IceResult = { ok?: true; error?: string };

async function guard(fn: () => Promise<void>): Promise<IceResult> {
  try {
    await fn();
    return { ok: true };
  } catch (err) {
    if (err instanceof IcebreakerError) return { error: err.message };
    console.error("icebreaker action failed", err);
    return { error: "Couldn't save. Try again." };
  }
}

export async function answerIcebreaker(id: string, body: string | null, optionIndex: number | null): Promise<IceResult> {
  const userId = await requireOnboardedUserId();
  const p = z.object({ id: z.string().uuid(), body: z.string().max(280).nullable(), optionIndex: z.number().int().nullable() }).safeParse({ id, body, optionIndex });
  if (!p.success) return { error: "Keep it under 280 characters." };
  return guard(() => answer(userId, p.data.id, p.data.body, p.data.optionIndex));
}

export async function heartAnswer(id: string, authorId: string): Promise<IceResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(authorId).success) return { error: "Bad request." };
  return guard(() => toggleHeart(userId, id, authorId));
}

export async function answerWithPhoto(id: string, photoId: string): Promise<IceResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(photoId).success) return { error: "Bad request." };
  return guard(() => answer(userId, id, null, null, photoId));
}

export async function muteIcebreakers(communityId: string, muted: boolean): Promise<IceResult> {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(communityId).success || typeof muted !== "boolean") return { error: "Bad request." };
  return guard(() => setMuted(userId, communityId, muted));
}
