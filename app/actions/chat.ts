"use server";

import { maybeSpotIdea } from "@/lib/plans/data";
import { z } from "zod";
import { UUID } from "@/lib/authz";
import {
  getEvent,
  getPhotoMeta,
  getPoll,
  getProfiles,
  getRoster,
  listActions,
  listMessages,
  rsvpEvent,
  votePoll,
  type PublicProfile,
} from "@/lib/data/member";
import { PostError, postMemberMessage } from "@/lib/data/messages";
import { requireUserId } from "@/lib/session";
import { after } from "next/server";
import { runHostTick } from "@/lib/agent/tick";
import { HOST_MENTION } from "@/lib/chat/mentions";

// The browser's only way to read or change community data. Every action takes the viewer from
// the session cookie and applies the member rules in lib/data/member.ts; ids from the client are
// validated, never trusted.

const uuid = z.string().regex(UUID);

export async function sendMessage(communityId: string, body: string) {
  const viewer = await requireUserId();
  if (!uuid.safeParse(communityId).success || typeof body !== "string") return { error: "Message not sent. Try again." };
  try {
    const message = await postMemberMessage(viewer, communityId, body);
    // "@Host" gets an answer now instead of at the next heartbeat, with the safety pass running
    // alongside it (see HostTickOptions). The community lock prevents overlapping turns, and the
    // host's own limits (hourly actions, daily tokens) still apply.
    // F6: an activity idea in chat becomes an "Idea spotted" card.
    if (message.status === "visible") after(() => maybeSpotIdea(communityId, viewer, message.id, message.body));
    if (message.status === "visible" && HOST_MENTION.test(message.body)) {
      after(() => runHostTick(communityId, (task) => after(task), { trigger: "mention" }).then(() => undefined));
    }
    return { message };
  } catch (err) {
    if (err instanceof PostError) return { error: err.message };
    console.error("sendMessage failed", err);
    return { error: "Message not sent. Try again." };
  }
}

export async function fetchProfiles(ids: string[]): Promise<PublicProfile[]> {
  const viewer = await requireUserId();
  const clean = z.array(uuid).max(100).safeParse(ids);
  return clean.success ? getProfiles(viewer, clean.data) : [];
}

export async function fetchRoster(communityId: string) {
  const viewer = await requireUserId();
  return uuid.safeParse(communityId).success ? getRoster(viewer, communityId) : null;
}

export async function fetchMessages(communityId: string) {
  const viewer = await requireUserId();
  return uuid.safeParse(communityId).success ? listMessages(viewer, communityId) : null;
}

export async function fetchActions(communityId: string) {
  const viewer = await requireUserId();
  return uuid.safeParse(communityId).success ? listActions(viewer, communityId) : null;
}

export async function fetchPoll(pollId: string) {
  const viewer = await requireUserId();
  return uuid.safeParse(pollId).success ? getPoll(viewer, pollId) : null;
}

export async function castVote(pollId: string, optionIndex: number): Promise<{ ok: boolean }> {
  const viewer = await requireUserId();
  if (!uuid.safeParse(pollId).success || !Number.isInteger(optionIndex)) return { ok: false };
  return { ok: await votePoll(viewer, pollId, optionIndex) };
}

export async function fetchEvent(eventId: string) {
  const viewer = await requireUserId();
  return uuid.safeParse(eventId).success ? getEvent(viewer, eventId) : null;
}

const rsvpChoice = z.enum(["going", "maybe", "not_going"]);

export async function rsvp(eventId: string, choice: string): Promise<{ status: string | null }> {
  const viewer = await requireUserId();
  const parsed = rsvpChoice.safeParse(choice);
  if (!uuid.safeParse(eventId).success || !parsed.success) return { status: null };
  return { status: await rsvpEvent(viewer, eventId, parsed.data) };
}

export async function fetchPhoto(photoId: string) {
  const viewer = await requireUserId();
  if (!uuid.safeParse(photoId).success) return null;
  const meta = await getPhotoMeta(viewer, photoId);
  return meta ? { src: meta.src, blurred: meta.blurred, width: meta.width, height: meta.height } : null;
}
