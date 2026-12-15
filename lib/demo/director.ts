import "server-only";
import { eq } from "drizzle-orm";
import { communities } from "@/db/schema";
import { currentAdmin } from "@/lib/admin/auth";
import { getDb } from "@/lib/db";

/**
 * Who may press the demo controls (send in a scammer, share a sample photo) in a group: in a
 * shared demo group like Mindcraft, only an admin (the presenter), so a room of people can't flood
 * it; in a legacy private sandbox, its owner.
 */
export async function canDirectDemo(userId: string, communityId: string): Promise<boolean> {
  const db = await getDb();
  const [c] = await db
    .select({ owner: communities.sandbox_owner, isDemo: communities.is_demo })
    .from(communities)
    .where(eq(communities.id, communityId))
    .limit(1);
  if (!c) return false;
  if (c.owner) return c.owner === userId;
  if (!c.isDemo) return false;
  const admin = await currentAdmin();
  return admin?.id === userId;
}
