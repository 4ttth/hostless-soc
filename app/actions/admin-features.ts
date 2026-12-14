"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isFeatureFlag } from "@/constants/flags";
import { audit, requireAdmin } from "@/lib/admin/auth";
import { setFlag } from "@/lib/flags";
import type { AdminResult } from "./admin";

// Admin: staged rollout of the roadmap features (IMPLEMENTATION-PLAN H6, §10).

const flagInput = z.object({ enabled: z.boolean(), percent: z.number().int().min(0).max(100) });

export async function adminSetFlag(flag: string, value: unknown): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = flagInput.safeParse(value);
  if (!isFeatureFlag(flag) || !parsed.success) return { error: "Bad request." };
  try {
    await setFlag(flag, parsed.data);
    await audit(admin, "flag.set", flag, parsed.data);
    revalidatePath("/admin/features");
    return { ok: `${flag}: ${parsed.data.enabled ? `on for ${parsed.data.percent}%` : "off"}` };
  } catch (err) {
    console.error("adminSetFlag failed", err);
    return { error: "The change failed. See the Worker logs." };
  }
}
