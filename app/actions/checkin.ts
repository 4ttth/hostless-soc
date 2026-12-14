"use server";

import { z } from "zod";
import { checkIn, CheckinError, checkinState, giveFeedback } from "@/lib/checkin/data";
import { requireOnboardedUserId } from "@/lib/session";

export type CheckinResult = { ok?: true; error?: string };

export async function checkInAction(eventId: string, status: "here" | "late" | "cant", code?: string): Promise<CheckinResult> {
  const userId = await requireOnboardedUserId();
  const p = z.object({ eventId: z.string().uuid(), status: z.enum(["here", "late", "cant"]), code: z.string().regex(/^\d{4}$/).optional() }).safeParse({ eventId, status, code: code || undefined });
  if (!p.success) return { error: "Enter the 4-digit code." };
  try {
    await checkIn(userId, p.data.eventId, p.data.status, p.data.code);
    return { ok: true };
  } catch (err) {
    if (err instanceof CheckinError) return { error: err.message };
    console.error("checkIn failed", err);
    return { error: "Couldn't check in. Try again." };
  }
}

export async function checkinStateAction(eventId: string) {
  const userId = await requireOnboardedUserId();
  if (!z.string().uuid().safeParse(eventId).success) return null;
  return checkinState(eventId, userId);
}

export async function feedbackAction(eventId: string, rating: number, uncomfortable: boolean, note: string | null): Promise<CheckinResult> {
  const userId = await requireOnboardedUserId();
  const p = z.object({ eventId: z.string().uuid(), rating: z.number().int().min(1).max(5), uncomfortable: z.boolean(), note: z.string().max(500).nullable() }).safeParse({ eventId, rating, uncomfortable, note });
  if (!p.success) return { error: "Pick how it went." };
  try {
    await giveFeedback(userId, p.data.eventId, p.data.rating, p.data.uncomfortable, p.data.note);
    return { ok: true };
  } catch (err) {
    if (err instanceof CheckinError) return { error: err.message };
    console.error("feedback failed", err);
    return { error: "Couldn't send. Try again." };
  }
}
