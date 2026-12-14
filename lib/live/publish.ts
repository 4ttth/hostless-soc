import "server-only";
import { eq } from "drizzle-orm";
import { blocks } from "@/db/schema";
import { getDb } from "@/lib/db";
import { platform } from "@/lib/platform";
import type { Audience, LiveEvent } from "./room";

// Server → live room fan-out. Called after a change is committed; never fails the change itself
// (a member who misses an event still sees it on their next load).

async function send(communityId: string, event: LiveEvent, audience: Audience = "all", exclude: string[] = []) {
  try {
    const { rooms } = await platform();
    if (!rooms) return;
    await rooms.getByName(communityId).publish(event, audience, exclude);
  } catch (err) {
    console.error("live publish failed", communityId, event.type, err);
  }
}

export type MessageEventRow = {
  id: number;
  community_id: string;
  sender_id: string | null;
  sender_type: string;
  body: string;
  status: string;
  created_at: string;
  poll_id: string | null;
  event_id: string | null;
  photo_id: string | null;
};

/** Mirrors what members may read: a held message reaches only its sender; removed text is gone. */
export function publishMessage(row: MessageEventRow) {
  const message = { ...row, body: row.status === "removed" ? "[removed by host]" : row.body };
  if (row.status === "held") {
    if (!row.sender_id) return Promise.resolve();
    return send(row.community_id, { type: "message", message }, { userId: row.sender_id });
  }
  return blockersOf(row.sender_id).then((exclude) => send(row.community_id, { type: "message", message }, "all", exclude));
}

/** People who blocked this sender: their sockets never get the sender's messages (F3). */
async function blockersOf(senderId: string | null): Promise<string[]> {
  if (!senderId) return [];
  try {
    const db = await getDb();
    return (await db.select({ id: blocks.blocker_id }).from(blocks).where(eq(blocks.blocked_id, senderId))).map((r) => r.id);
  } catch {
    return [];
  }
}

export const publishPoll = (communityId: string, pollId: string) => send(communityId, { type: "poll", pollId });
export const publishEvent = (communityId: string, eventId: string) => send(communityId, { type: "event", eventId });
export const publishAction = (communityId: string, action: Record<string, unknown>) =>
  send(communityId, { type: "action", action });
/** Server-side typing: the AI host thinking ("host") or a simulated member about to post. */
export const publishTyping = (communityId: string, userId: string, active: boolean) =>
  send(communityId, { type: "typing", userId, active });

/** Members with the community open right now ([] when unknown, e.g. in scripts). */
export async function onlineUsers(communityId: string): Promise<string[]> {
  try {
    const { rooms } = await platform();
    if (!rooms) return [];
    return await rooms.getByName(communityId).onlineUsers();
  } catch (err) {
    console.error("online users failed", communityId, err);
    return [];
  }
}

/** Tell everyone (or one member) to re-render: host state, plans, check-ins. */
export const publishRefresh = (communityId: string, scope: string, audience: Audience = "all") =>
  send(communityId, { type: "refresh", scope }, audience);
export const publishWave = (communityId: string, userId: string) => send(communityId, { type: "wave", userId });
