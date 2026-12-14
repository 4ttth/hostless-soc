"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { customTagsApproved, normalizeInterest, type NormalizeResult } from "@/lib/interests/normalize";
import { placeUser } from "@/lib/matching/place";
import { reblurForUser } from "@/lib/photos/pipeline";
import { eq } from "drizzle-orm";
import { nowIso, profiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { INVITE_CODE_PATTERN, INVITE_COOKIE } from "@/constants/invites";
import { acceptInvite, FormingError } from "@/lib/groups/forming";
import { requireUser } from "@/lib/session";
import {
  AVAILABILITY_SLOTS,
  CITIES,
  isCanonicalInterest,
  MAX_CUSTOM_INTERESTS,
  MAX_INTERESTS,
  TAG_PATTERN,
} from "@/lib/taxonomy";

/** `redirectTo`: the community to open. The client navigates, so the host can finish its line first. */
export type ProfileState = { error?: string; redirectTo?: string } | undefined;

const profileInput = z.object({
  display_name: z.string().trim().min(1, "Add a display name").max(40),
  bio: z.string().trim().max(280).optional().default(""),
  city: z.enum(CITIES, "Pick a city"),
  interests: z
    .array(z.string().regex(TAG_PATTERN))
    .min(2, "Pick at least 2 interests")
    .max(MAX_INTERESTS, `Pick at most ${MAX_INTERESTS} interests`)
    .transform((tags) => [...new Set(tags)])
    .refine((tags) => tags.filter((t) => !isCanonicalInterest(t)).length <= MAX_CUSTOM_INTERESTS, {
      message: `Add at most ${MAX_CUSTOM_INTERESTS} custom interests`,
    }),
  availability: z.array(z.enum(AVAILABILITY_SLOTS)).min(1, "Pick at least one time you're usually free"),
  photo_opt_out: z.boolean(),
});

export async function saveProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await requireUser();
  const parsed = profileInput.safeParse({
    display_name: form.get("display_name"),
    bio: form.get("bio") ?? "",
    city: form.get("city"),
    interests: form.getAll("interests"),
    availability: form.getAll("availability"),
    photo_opt_out: form.get("photo_opt_out") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  // Custom tags must have come through the normalizer; a hand-crafted form can't skip it.
  if (!(await customTagsApproved(parsed.data.interests))) {
    return { error: "One of your custom interests wasn't recognized. Remove it and add it again." };
  }

  const db = await getDb();
  const [before] = await db.select({ photo_opt_out: profiles.photo_opt_out }).from(profiles).where(eq(profiles.id, user.id));
  // profiles_update_own: only your own row, only these columns.
  await db
    .update(profiles)
    .set({ ...parsed.data, bio: parsed.data.bio || null, onboarded_at: nowIso() })
    .where(eq(profiles.id, user.id));
  // Opting out applies retroactively: re-blur shared photos you're tagged in.
  if (parsed.data.photo_opt_out && !before?.photo_opt_out) {
    after(() => reblurForUser(user.id).then(() => undefined));
  }

  return goToCommunity(user.id, user.isDemo);
}

/** Turns a typed interest into a safe tag (or rejects it). */
export async function addCustomInterest(raw: string): Promise<NormalizeResult> {
  const user = await requireUser();
  if (typeof raw !== "string") return { ok: false, reason: "Type a hobby or interest." };
  return normalizeInterest(user.id, raw);
}

/** For onboarded users without a community (e.g. matching failed earlier). */
export async function findMyCommunity(): Promise<void> {
  const user = await requireUser();
  const res = await goToCommunity(user.id, user.isDemo);
  if (res.redirectTo) redirect(res.redirectTo);
}

/** F1: someone who opened an invite link or QR before signing up joins that group, not a matched one. */
async function joinPendingInvite(userId: string): Promise<string | null> {
  const jar = await cookies();
  const code = jar.get(INVITE_COOKIE)?.value;
  if (!code) return null;
  jar.delete(INVITE_COOKIE);
  if (!INVITE_CODE_PATTERN.test(code)) return null;
  try {
    return await acceptInvite(userId, code);
  } catch (err) {
    // An expired or used-up invite falls back to normal matching.
    if (!(err instanceof FormingError)) console.error("pending invite failed", err);
    return null;
  }
}

async function goToCommunity(userId: string, isDemo: boolean): Promise<NonNullable<ProfileState>> {
  const invited = await joinPendingInvite(userId);
  if (invited) return { redirectTo: `/c/${invited}` };
  let communityId: string;
  try {
    const placement = await placeUser(userId, isDemo);
    communityId = placement.communityId;
  } catch (err) {
    console.error("placeUser failed", err);
    return { error: "We couldn't find your community just now. Try again in a moment." };
  }
  return { redirectTo: `/c/${communityId}` };
}
