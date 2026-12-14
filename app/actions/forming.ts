"use server";

import { FormingError, inviteLinkFor, joinWaitlist, widenSearch } from "@/lib/groups/forming";
import { UUID } from "@/lib/authz";
import { requireOnboardedUserId } from "@/lib/session";

export type FormingResult = { ok?: true; url?: string; step?: number; error?: string };

async function run(communityId: string, fn: (userId: string) => Promise<FormingResult>): Promise<FormingResult> {
  const userId = await requireOnboardedUserId();
  if (!UUID.test(communityId)) return { error: "Bad request." };
  try {
    return await fn(userId);
  } catch (err) {
    if (err instanceof FormingError) return { error: err.message };
    console.error("forming action failed", err);
    return { error: "Something went wrong. Please try again." };
  }
}

export const getInviteLink = async (communityId: string) => run(communityId, async (u) => ({ ok: true, url: await inviteLinkFor(u, communityId) }));
export const widenSearchAction = async (communityId: string) => run(communityId, async (u) => ({ ok: true, step: await widenSearch(u, communityId) }));
export const joinWaitlistAction = async (communityId: string) => run(communityId, async (u) => (await joinWaitlist(u, communityId), { ok: true }));
