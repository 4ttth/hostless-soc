import "server-only";
import { eq, lt } from "drizzle-orm";
import { communities, memberships, notify_state, nowIso, profiles } from "@/db/schema";
import { findMentions } from "@/lib/chat/mentions";
import { getDb } from "@/lib/db";
import { onlineUsers, type MessageEventRow } from "@/lib/live/publish";
import { messageSound } from "@/lib/sound/classify";
import { pushToUsers } from "./send";

// Who gets a push for what. People with the group open right now are skipped (they can see it).
//   mentions   → "Ana mentioned you" (the host's replies start with @Name, so askers hear back)
//   meetups    → every host message about an event: proposal (poll), confirmation, reminder, follow-up
//   messages   → "New messages in <group>", at most one per member per group every few minutes
//   groups     → invites and join-request decisions (notifyInvite / notifyJoinDecision)

const BUNDLE_MS = 5 * 60_000;
const excerpt = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Claims the member's "new messages" slot for this group; false if one went out recently. */
async function claimMessagePush(userId: string, communityId: string): Promise<boolean> {
  const db = await getDb();
  const now = nowIso();
  const cutoff = new Date(Date.now() - BUNDLE_MS).toISOString();
  const rows = await db
    .insert(notify_state)
    .values({ user_id: userId, community_id: communityId, last_message_push_at: now })
    .onConflictDoUpdate({
      target: [notify_state.user_id, notify_state.community_id],
      set: { last_message_push_at: now },
      setWhere: lt(notify_state.last_message_push_at, cutoff),
    })
    .returning({ at: notify_state.last_message_push_at });
  return rows.length > 0;
}

export async function notifyMessage(row: MessageEventRow) {
  if (row.status !== "visible" || row.sender_type === "system") return;
  const db = await getDb();
  const [[group], members, online] = await Promise.all([
    db.select({ name: communities.name, is_demo: communities.is_demo }).from(communities).where(eq(communities.id, row.community_id)),
    db
      .select({ id: profiles.id, name: profiles.display_name, isPersona: profiles.is_persona })
      .from(memberships)
      .innerJoin(profiles, eq(profiles.id, memberships.user_id))
      .where(eq(memberships.community_id, row.community_id)),
    onlineUsers(row.community_id),
  ]);
  if (!group) return;
  const away = new Set(members.filter((m) => !m.isPersona && m.id !== row.sender_id && !online.includes(m.id)).map((m) => m.id));
  if (away.size === 0) return;
  const url = `/c/${row.community_id}`;
  const fromHost = row.sender_type === "host";
  const sender = fromHost ? "AI host" : (members.find((m) => m.id === row.sender_id)?.name ?? "Someone");

  // Meetups: anything the host posts about an event reaches everyone (newest replaces older).
  if (fromHost && (row.event_id || row.poll_id)) {
    await pushToUsers(
      [...away],
      {
        title: row.poll_id && !row.body.startsWith("It's official") ? `New meetup idea in ${group.name}` : `${group.name}: meetup update`,
        body: excerpt(row.body),
        url,
        tag: `event-${row.event_id ?? row.poll_id}`,
        sound: messageSound(row) ?? undefined,
      },
      { urgency: "high" },
    );
    return;
  }

  const mentioned = findMentions(row.body, members).userIds.filter((id) => away.has(id));
  if (mentioned.length) {
    await pushToUsers(
      mentioned,
      {
        title: fromHost ? `The AI host replied in ${group.name}` : `${sender} mentioned you in ${group.name}`,
        body: excerpt(row.body),
        url,
        tag: `mention-${row.id}`,
        sound: "receive",
      },
      { urgency: "high" },
    );
  }

  const rest: string[] = [];
  for (const id of away) {
    if (!mentioned.includes(id) && (await claimMessagePush(id, row.community_id))) rest.push(id);
  }
  if (rest.length) {
    await pushToUsers(rest, {
      title: `New messages in ${group.name}`,
      body: excerpt(`${sender}: ${row.body}`),
      url,
      tag: `messages-${row.community_id}`,
      sound: messageSound(row) ?? "receive",
    });
  }
}

export async function notifyInvite(inviteeId: string, inviterName: string, groupName: string) {
  await pushToUsers([inviteeId], { title: `${inviterName} invited you to ${groupName}`, body: "Open Hostless to join.", url: "/home", tag: "invites", sound: "receive" }, { urgency: "high" });
}

export async function notifyJoinDecision(userId: string, communityId: string, groupName: string, approved: boolean, reason: string) {
  await pushToUsers(
    [userId],
    approved
      ? { title: `You're in: ${groupName}`, body: reason || "Your request to join was approved.", url: `/c/${communityId}`, tag: `join-${communityId}`, sound: "join" }
      : { title: `Your request to join ${groupName}`, body: reason || "The host declined this request.", url: "/home", tag: `join-${communityId}` },
    { urgency: "high" },
  );
}

