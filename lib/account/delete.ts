import "server-only";
import { eq } from "drizzle-orm";
import { analytics_events, communities, photos, profiles, user, verification } from "@/db/schema";
import { getDb } from "@/lib/db";
import { deleteKeys, queueMediaPurge } from "@/lib/media-purge";
import { reblurForUser } from "@/lib/photos/pipeline";

/**
 * Deletes a member's account and personal data for good.
 *
 * 1. Their face is blurred in every photo they're tagged in, in the stored originals too (an
 *    opt-out burned in), so photos other members keep never show them.
 * 2. Photos they uploaded are removed from storage, and their demo sandbox group with its media.
 * 3. The profile row goes, and with it (database cascades) their memberships, messages, votes,
 *    RSVPs, plans, reports they filed, notification settings and push subscriptions.
 * 4. The sign-in account goes, with its sessions and password.
 *
 * Groups they started stay for the other members, with no creator.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const db = await getDb();

  await db.update(profiles).set({ photo_opt_out: true }).where(eq(profiles.id, userId));
  await reblurForUser(userId);

  const uploaded = await db
    .select({ original: photos.original_path, processed: photos.processed_path })
    .from(photos)
    .where(eq(photos.uploader_id, userId));
  const sandboxes = await db.select({ id: communities.id }).from(communities).where(eq(communities.sandbox_owner, userId));

  const [account] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
  await db.delete(profiles).where(eq(profiles.id, userId));
  await db.delete(analytics_events).where(eq(analytics_events.user_id, userId));
  if (account) await db.delete(verification).where(eq(verification.identifier, account.email));
  await db.delete(user).where(eq(user.id, userId));

  // Storage last: the rows that pointed at these files are already gone.
  await deleteKeys(uploaded.flatMap((p) => [p.original, p.processed]).filter((k): k is string => !!k));
  await queueMediaPurge(
    sandboxes.map((s) => s.id),
    [],
  );
}
