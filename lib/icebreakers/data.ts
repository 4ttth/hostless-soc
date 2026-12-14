import "server-only";
import { and, eq } from "drizzle-orm";
import { communities, icebreaker_answers, icebreakers } from "@/db/schema";
import { manilaDay } from "@/lib/ai/budget-core";
import { track } from "@/lib/analytics/track";
import { isMember } from "@/lib/authz";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { isEnabled } from "@/lib/flags";
import { publishRefresh } from "@/lib/live/publish";
import { manilaHour } from "@/lib/time";
import { questionFor } from "./bank";

// F7 daily icebreakers: one light question a day at 09:00 Manila in active groups. Answers are
// short text or a poll pick; others can heart them. Skipping is always fine.

export class IcebreakerError extends Error {}

export const POST_HOUR = 9;

/** Hourly: at 09:00 Manila, post today's question in every active group (once per day). */
export async function postDailyQuestions(now = Date.now()) {
  if (manilaHour(now) !== POST_HOUR) return 0;
  const db = await getDb();
  const day = manilaDay(now);
  const groups = await db.select({ id: communities.id, interests: communities.interests, host_state: communities.host_state }).from(communities).where(eq(communities.status, "active"));
  let posted = 0;
  for (const g of groups) {
    if (g.host_state === "resting" || !(await isEnabled("icebreakers", { communityId: g.id }))) continue;
    const q = questionFor(g.id, day, g.interests);
    const inserted = await db.insert(icebreakers).values({ community_id: g.id, day, prompt: q.prompt, kind: q.kind, options: q.options ?? [] }).onConflictDoNothing().returning({ id: icebreakers.id });
    if (!inserted.length) continue;
    await insertMessage({ community_id: g.id, sender_type: "host", sender_id: null, body: `Today's question: ${q.prompt} (Answer at the top of the chat, or skip. No pressure!)` });
    posted++;
  }
  return posted;
}

export async function todaysQuestion(communityId: string, viewerId: string) {
  if (!(await isMember(viewerId, communityId))) return null;
  const db = await getDb();
  const [q] = await db.select().from(icebreakers).where(and(eq(icebreakers.community_id, communityId), eq(icebreakers.day, manilaDay())));
  if (!q) return null;
  const answers = await db.select().from(icebreaker_answers).where(eq(icebreaker_answers.icebreaker_id, q.id));
  return { ...q, answers };
}

export async function answer(userId: string, icebreakerId: string, body: string | null, optionIndex: number | null) {
  const db = await getDb();
  const [q] = await db.select().from(icebreakers).where(eq(icebreakers.id, icebreakerId));
  if (!q || !(await isMember(userId, q.community_id))) throw new IcebreakerError("Not found.");
  if (q.kind === "poll" && (optionIndex == null || optionIndex < 0 || optionIndex >= q.options.length)) throw new IcebreakerError("Pick an option.");
  const text = body?.trim().slice(0, 280) || null;
  if (q.kind !== "poll" && !text) throw new IcebreakerError("Write a short answer.");
  await db
    .insert(icebreaker_answers)
    .values({ icebreaker_id: icebreakerId, user_id: userId, body: text, option_index: optionIndex })
    .onConflictDoUpdate({ target: [icebreaker_answers.icebreaker_id, icebreaker_answers.user_id], set: { body: text, option_index: optionIndex } });
  await track("icebreaker_answered", { kind: q.kind }, { userId, communityId: q.community_id });
  await publishRefresh(q.community_id, "icebreaker");
}

export async function toggleHeart(userId: string, icebreakerId: string, authorId: string) {
  const db = await getDb();
  const [q] = await db.select({ community_id: icebreakers.community_id }).from(icebreakers).where(eq(icebreakers.id, icebreakerId));
  if (!q || !(await isMember(userId, q.community_id))) throw new IcebreakerError("Not found.");
  const [a] = await db.select().from(icebreaker_answers).where(and(eq(icebreaker_answers.icebreaker_id, icebreakerId), eq(icebreaker_answers.user_id, authorId)));
  if (!a) throw new IcebreakerError("Not found.");
  const hearts = a.hearts.includes(userId) ? a.hearts.filter((h) => h !== userId) : [...a.hearts, userId];
  await db.update(icebreaker_answers).set({ hearts }).where(and(eq(icebreaker_answers.icebreaker_id, icebreakerId), eq(icebreaker_answers.user_id, authorId)));
  await publishRefresh(q.community_id, "icebreaker");
}
