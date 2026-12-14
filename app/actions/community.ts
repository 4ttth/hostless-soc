"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { communities } from "@/db/schema";
import { ownsSandbox } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { requireUserId } from "@/lib/session";

/** Demo sandbox owners can switch the simulated members on or off. */
export async function setSimulation(communityId: string, enabled: boolean): Promise<{ error?: string }> {
  const userId = await requireUserId();
  if (!(await ownsSandbox(userId, communityId))) return { error: "Only the demo owner can change this." };
  const db = await getDb();
  await db
    .update(communities)
    .set({ simulation_enabled: enabled === true, personas_next_at: null })
    .where(eq(communities.id, communityId));
  revalidatePath(`/c/${communityId}`);
  return {};
}
