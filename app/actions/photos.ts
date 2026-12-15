"use server";

import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { memberships, nowIso, photos, profiles } from "@/db/schema";
import { canDirectDemo } from "@/lib/demo/director";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { finalizePhoto, PhotoError, uploadPhoto, type UploadResult } from "@/lib/photos/pipeline";
import { requireUserId } from "@/lib/session";
import { demoModeOn } from "@/lib/config";
import { getObjectBytes, keys } from "@/lib/storage";

const tagsInput = z.record(z.uuid(), z.uuid().nullable());

/** Uploader confirms who's who; the blurred copy is rendered and shared in chat. */
export async function sharePhoto(
  photoId: string,
  tags: Record<string, string | null>,
): Promise<{ error?: string; blurred?: number; total?: number }> {
  const userId = await requireUserId();
  const parsedId = z.uuid().safeParse(photoId);
  const parsedTags = tagsInput.safeParse(tags);
  if (!parsedId.success || !parsedTags.success) return { error: "Invalid photo details." };
  try {
    return await finalizePhoto({ photoId: parsedId.data, uploaderId: userId, tags: parsedTags.data });
  } catch (err) {
    if (err instanceof PhotoError) return { error: err.message };
    console.error("sharePhoto failed", err);
    return { error: "Couldn't share the photo. Try again." };
  }
}

/** Demo: start the photo flow with a synthetic group photo (AI-generated people, no real data). */
export async function demoSamplePhoto(communityId: string): Promise<UploadResult | { error: string }> {
  const userId = await requireUserId();
  if (!(await demoModeOn())) return { error: "Demo mode is off." };
  if (!(await canDirectDemo(userId, communityId))) return { error: "Only the presenter can use the demo controls here." };
  const db = await getDb();

  // The demo needs someone who prefers not to be photographed; add one if the sandbox has none.
  const [optOut] = await db
    .select({ id: memberships.user_id })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(and(eq(memberships.community_id, communityId), eq(profiles.photo_opt_out, true)))
    .limit(1);
  if (!optOut) {
    const [trish] = await db
      .select({ id: profiles.id, display_name: profiles.display_name })
      .from(profiles)
      .where(and(eq(profiles.display_name, "Trish Gonzales"), eq(profiles.is_persona, true)));
    if (trish) {
      await db
        .insert(memberships)
        .values({ community_id: communityId, user_id: trish.id, joined_at: nowIso(), welcomed_at: nowIso() })
        .onConflictDoNothing();
      await insertMessage({ community_id: communityId, sender_type: "system", sender_id: null, body: `${trish.display_name} joined the group.` });
    }
  }

  const [{ n }] = await db.select({ n: count() }).from(photos).where(eq(photos.community_id, communityId));
  const file = await getObjectBytes(keys.demoPhoto((n % 2) + 1));
  if (!file) return { error: "Demo photos aren't set up. Run npm run demo:photos." };
  try {
    return await uploadPhoto({ communityId, uploaderId: userId, input: file });
  } catch (err) {
    return { error: err instanceof PhotoError ? err.message : "Couldn't prepare the demo photo." };
  }
}
