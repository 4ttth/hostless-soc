"use server";

import { z } from "zod";
import { FEEDBACK_REASONS, FeedbackError, rateHostMessage } from "@/lib/feedback/host";
import { isEnabled } from "@/lib/flags";
import { requireOnboardedUserId } from "@/lib/session";

export async function rateHost(messageId: number, helpful: boolean, reason?: string | null, note?: string | null): Promise<{ ok?: true; error?: string }> {
  const userId = await requireOnboardedUserId();
  const p = z.object({ messageId: z.number().int().positive(), helpful: z.boolean(), reason: z.enum(FEEDBACK_REASONS).nullable(), note: z.string().max(500).nullable() }).safeParse({ messageId, helpful, reason: reason ?? null, note: note ?? null });
  if (!p.success) return { error: "Bad request." };
  try {
    if (!(await isEnabled("host_rating"))) return { error: "Ratings are off right now." };
    await rateHostMessage(userId, p.data.messageId, p.data.helpful, p.data.reason, p.data.note);
    return { ok: true };
  } catch (err) {
    if (err instanceof FeedbackError) return { error: err.message };
    console.error("rateHost failed", err);
    return { error: "Couldn't send. Try again." };
  }
}
