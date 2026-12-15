"use server";

import { z } from "zod";
import { REPORT_REASONS } from "@/db/schema";
import { isEnabled } from "@/lib/flags";
import { appealHeld, blockUser, createReport, ModerationError, reportMessage, unblockUser, withdrawHeld } from "@/lib/safety/moderation";
import { reviewReport } from "@/lib/safety/report-review";
import { requireOnboardedUserId } from "@/lib/session";
import { after } from "next/server";

// F3 member actions. Session first, then input validation; the lib checks membership.

export type ModerationResult = { ok?: true; error?: string; muted?: boolean; status?: string; body?: string };

const reason = z.enum(REPORT_REASONS);
const note = z.string().max(500).optional().nullable();
const uuid = z.string().uuid();

/** Every new report goes to the AI review chain right after the reporter gets their answer. */
function reviewed(res: { muted: boolean; reportId: string | null }): ModerationResult {
  const id = res.reportId;
  if (id) after(() => reviewReport(id).then(() => undefined, (err) => console.error("report review failed", err)));
  return { ok: true, muted: res.muted };
}

async function guarded(fn: () => Promise<ModerationResult>): Promise<ModerationResult> {
  try {
    if (!(await isEnabled("report_block"))) return { error: "Reporting is turned off right now." };
    return await fn();
  } catch (err) {
    if (err instanceof ModerationError) return { error: err.message };
    console.error("moderation action failed", err);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function reportMessageAction(messageId: number, r: string, n?: string | null): Promise<ModerationResult> {
  const userId = await requireOnboardedUserId();
  const p = z.object({ messageId: z.number().int().positive(), r: reason, n: note }).safeParse({ messageId, r, n });
  if (!p.success) return { error: "Pick a reason." };
  return guarded(async () => reviewed(await reportMessage(userId, p.data.messageId, p.data.r, p.data.n)));
}

export async function reportUserAction(communityId: string, targetUserId: string, r: string, n?: string | null): Promise<ModerationResult> {
  const userId = await requireOnboardedUserId();
  const p = z.object({ communityId: uuid, targetUserId: uuid, r: reason, n: note }).safeParse({ communityId, targetUserId, r, n });
  if (!p.success) return { error: "Pick a reason." };
  return guarded(async () => reviewed(await createReport({ reporterId: userId, communityId: p.data.communityId, targetUserId: p.data.targetUserId, reason: p.data.r, note: p.data.n })));
}

export async function blockUserAction(communityId: string, targetUserId: string): Promise<ModerationResult> {
  const userId = await requireOnboardedUserId();
  if (!uuid.safeParse(communityId).success || !uuid.safeParse(targetUserId).success) return { error: "Bad request." };
  return guarded(async () => {
    await blockUser(userId, targetUserId, communityId);
    return { ok: true };
  });
}

export async function unblockUserAction(targetUserId: string): Promise<ModerationResult> {
  const userId = await requireOnboardedUserId();
  if (!uuid.safeParse(targetUserId).success) return { error: "Bad request." };
  return guarded(async () => {
    await unblockUser(userId, targetUserId);
    return { ok: true };
  });
}

export async function appealHeldAction(messageId: number): Promise<ModerationResult> {
  const userId = await requireOnboardedUserId();
  if (!Number.isInteger(messageId)) return { error: "Bad request." };
  return guarded(async () => ({ ok: true, ...(await appealHeld(userId, messageId)) }));
}

export async function withdrawHeldAction(messageId: number): Promise<ModerationResult> {
  const userId = await requireOnboardedUserId();
  if (!Number.isInteger(messageId)) return { error: "Bad request." };
  return guarded(async () => ({ ok: true, body: await withdrawHeld(userId, messageId) }));
}
