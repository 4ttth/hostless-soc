"use server";

import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/admin/auth";
import { decideAppeal, decideReport, ModerationError } from "@/lib/safety/moderation";
import type { AdminResult } from "./admin";

export async function adminDecideReport(id: string, action: "actioned" | "dismissed"): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (action !== "actioned" && action !== "dismissed") return { error: "Bad request." };
  try {
    await decideReport(id, action, admin.email);
    await audit(admin, `report.${action}`, id);
    revalidatePath("/admin/reports");
    return { ok: action === "actioned" ? "Marked as actioned." : "Dismissed." };
  } catch (err) {
    console.error("adminDecideReport failed", err);
    return { error: "The change failed." };
  }
}

export async function adminDecideAppeal(id: string, restore: boolean): Promise<AdminResult> {
  const admin = await requireAdmin();
  try {
    await decideAppeal(id, restore, admin.email);
    await audit(admin, restore ? "appeal.restore" : "appeal.uphold", id);
    revalidatePath("/admin/reports");
    return { ok: restore ? "Message restored." : "Hold upheld; message removed." };
  } catch (err) {
    if (err instanceof ModerationError) return { error: err.message };
    console.error("adminDecideAppeal failed", err);
    return { error: "The change failed." };
  }
}
