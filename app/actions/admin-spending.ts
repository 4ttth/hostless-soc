"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requireAdmin } from "@/lib/admin/auth";
import { raiseCap, resumeCommunity, setGlobalKill } from "@/lib/ai/budget";
import { UUID } from "@/lib/authz";
import type { AdminResult } from "./admin";

// Admin: F4 spending controls. Every change is audited.

function done(ok: string): AdminResult {
  revalidatePath("/admin", "layout");
  return { ok };
}

export async function adminResumeCommunity(communityId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!UUID.test(communityId)) return { error: "Bad request." };
  try {
    await resumeCommunity(communityId, admin.email);
    await audit(admin, "ai.resume", communityId);
    return done("Host resumed.");
  } catch (err) {
    console.error("adminResumeCommunity failed", err);
    return { error: "Couldn't resume. See the Worker logs." };
  }
}

export async function adminRaiseCap(communityId: string, tokens: number): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = z.number().int().min(10_000).max(1_000_000).safeParse(tokens);
  if (!UUID.test(communityId) || !parsed.success) return { error: "Cap must be 10k to 1M tokens." };
  try {
    await raiseCap(communityId, parsed.data);
    await resumeCommunity(communityId, admin.email);
    await audit(admin, "ai.raise_cap", communityId, { tokens: parsed.data });
    return done(`Cap set to ${Math.round(parsed.data / 1000)}k and host resumed.`);
  } catch (err) {
    console.error("adminRaiseCap failed", err);
    return { error: "Couldn't change the cap." };
  }
}

export async function adminSetAiHosts(on: boolean): Promise<AdminResult> {
  const admin = await requireAdmin();
  try {
    await setGlobalKill(!on, admin.email, "manual");
    await audit(admin, "ai.global_kill", null, { on: !on });
    return done(on ? "AI hosts are on." : "All AI hosts paused. Safety checks keep running.");
  } catch (err) {
    console.error("adminSetAiHosts failed", err);
    return { error: "Couldn't change the switch." };
  }
}
