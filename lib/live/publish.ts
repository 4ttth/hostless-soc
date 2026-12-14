import "server-only";
import { platform } from "@/lib/platform";
import type { Audience, LiveEvent } from "./room";

// Server → live room fan-out. Called after a change is committed; never fails the change itself
// (a member who misses an event still sees it on their next load).

async function send(communityId: string, event: LiveEvent, audience: Audience = "all") {
  try {
    const { rooms } = await platform();
    if (!rooms) return;
    await rooms.getByName(communityId).publish(event, audience);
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
  return send(row.community_id, { type: "message", message });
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
