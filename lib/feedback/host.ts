import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { message_feedback, messages } from "@/db/schema";
import { HOST_PROMPT_VERSION } from "@/lib/agent/prompts";
import { track } from "@/lib/analytics/track";
import { isMember } from "@/lib/authz";
import { getDb } from "@/lib/db";

// F8: members rate the host's replies. Grouped by prompt version so prompt changes can be compared.

export const FEEDBACK_REASONS = ["wrong", "not_helpful", "too_long", "off_topic", "tone", "unsafe"] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];

export class FeedbackError extends Error {}

export async function rateHostMessage(userId: string, messageId: number, helpful: boolean, reason: FeedbackReason | null, note: string | null) {
  const db = await getDb();
  const [m] = await db.select({ community_id: messages.community_id, sender_type: messages.sender_type }).from(messages).where(eq(messages.id, messageId));
  if (!m || m.sender_type !== "host" || !(await isMember(userId, m.community_id))) throw new FeedbackError("Not found.");
  const values = { helpful, reason: helpful ? null : reason, note: helpful ? null : note?.slice(0, 500) || null, prompt_version: HOST_PROMPT_VERSION };
  await db
    .insert(message_feedback)
    .values({ message_id: messageId, user_id: userId, community_id: m.community_id, ...values })
    .onConflictDoUpdate({ target: [message_feedback.message_id, message_feedback.user_id], set: values });
  await track("host_rated", { helpful, reason: reason ?? "none" }, { userId, communityId: m.community_id });
}

export async function myRatings(userId: string, communityId: string) {
  const db = await getDb();
  const rows = await db.select({ id: message_feedback.message_id, helpful: message_feedback.helpful }).from(message_feedback).where(and(eq(message_feedback.user_id, userId), eq(message_feedback.community_id, communityId)));
  return Object.fromEntries(rows.map((r) => [r.id, r.helpful]));
}

export async function hostQuality() {
  const db = await getDb();
  const byVersion = await db
    .select({ version: message_feedback.prompt_version, total: sql<number>`count(*)`, helpful: sql<number>`sum(case when ${message_feedback.helpful} then 1 else 0 end)` })
    .from(message_feedback)
    .groupBy(message_feedback.prompt_version)
    .orderBy(desc(message_feedback.prompt_version));
  const reasons = await db
    .select({ reason: message_feedback.reason, n: sql<number>`count(*)` })
    .from(message_feedback)
    .where(eq(message_feedback.helpful, false))
    .groupBy(message_feedback.reason);
  const recent = await db
    .select({ body: messages.body, reason: message_feedback.reason, note: message_feedback.note, at: message_feedback.created_at, version: message_feedback.prompt_version })
    .from(message_feedback)
    .innerJoin(messages, eq(messages.id, message_feedback.message_id))
    .where(eq(message_feedback.helpful, false))
    .orderBy(desc(message_feedback.created_at))
    .limit(30);
  return { byVersion, reasons, recent };
}
