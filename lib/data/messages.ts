import "server-only";
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { messages, nowIso } from "@/db/schema";
import { canPost } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { publishMessage, type MessageEventRow } from "@/lib/live/publish";
import { holdReason } from "@/lib/safety/heuristics";
import { runLater } from "@/lib/defer";
import { notifyMessage } from "@/lib/push/notify";

export type MessageRow = typeof messages.$inferSelect;
export type ChatMessage = Pick<
  MessageRow,
  "id" | "sender_id" | "sender_type" | "body" | "status" | "created_at" | "poll_id" | "event_id" | "photo_id"
>;

export const CHAT_COLUMNS = {
  id: messages.id,
  community_id: messages.community_id,
  sender_id: messages.sender_id,
  sender_type: messages.sender_type,
  body: messages.body,
  status: messages.status,
  created_at: messages.created_at,
  poll_id: messages.poll_id,
  event_id: messages.event_id,
  photo_id: messages.photo_id,
};

type NewMessage = typeof messages.$inferInsert;

/**
 * Server-side insert (host, system, personas, photo shares). Member messages run the same
 * instant scam hold the old database trigger did, so personas and direct calls can't skip it.
 */
export async function insertMessage(values: NewMessage): Promise<MessageEventRow> {
  const db = await getDb();
  const status =
    values.status ?? ((values.sender_type ?? "member") === "member" && holdReason(values.body) ? "held" : "visible");
  const [row] = await db
    .insert(messages)
    .values({ ...values, status })
    .returning(CHAT_COLUMNS);
  await publishMessage(row);
  // Push notifications (mentions, meetups, new messages) for members who aren't looking. Held messages wait.
  await runLater(() => notifyMessage(row));
  return row;
}

/** Changes message status (release/remove) and tells connected members. */
export async function setMessageStatus(
  ids: number[],
  status: "visible" | "removed",
  opts: { onlyIfHeld?: boolean; communityId?: string } = {},
) {
  if (ids.length === 0) return [];
  const db = await getDb();
  const conditions = [inArray(messages.id, ids)];
  if (opts.onlyIfHeld) conditions.push(eq(messages.status, "held"));
  if (opts.communityId) conditions.push(eq(messages.community_id, opts.communityId));
  const rows = await db
    .update(messages)
    .set(status === "removed" ? { status, body: "[removed by host]" } : { status })
    .where(and(...conditions))
    .returning(CHAT_COLUMNS);
  for (const row of rows) {
    await publishMessage(row);
    // A held message the safety review cleared reaches people now, mentions included.
    if (status === "visible") await runLater(() => notifyMessage(row));
  }
  return rows;
}

export class PostError extends Error {}

/** Flood protection (was a DB trigger): at most 8 messages per 30 seconds per member. */
const RATE_WINDOW_MS = 30_000;
const RATE_LIMIT = 8;

/** A member posting in chat. Enforces the old messages_insert policy + triggers. */
export async function postMemberMessage(viewerId: string, communityId: string, rawBody: string): Promise<MessageEventRow> {
  const body = rawBody.trim();
  if (body.length < 1 || body.length > 2000) throw new PostError("Messages must be 1 to 2000 characters.");
  if (!(await canPost(viewerId, communityId))) {
    throw new PostError("You can't post here right now. The host paused your messages after repeated safety removals.");
  }
  const db = await getDb();
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  const [{ n }] = await db
    .select({ n: count() })
    .from(messages)
    .where(and(eq(messages.sender_id, viewerId), gt(messages.created_at, since)));
  if (n >= RATE_LIMIT) throw new PostError("You are sending messages too quickly. Wait a moment.");
  return insertMessage({ community_id: communityId, sender_id: viewerId, sender_type: "member", body, created_at: nowIso() });
}
