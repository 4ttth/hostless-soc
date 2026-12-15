"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { app_config, communities, nowIso, profiles, safety_flags } from "@/db/schema";
import { runHostTick } from "@/lib/agent/tick";
import { audit, requireAdmin } from "@/lib/admin/auth";
import {
  AdminInputError,
  deleteRows,
  describeTable,
  insertRow,
  isTableName,
  updateRow,
} from "@/lib/admin/tables";
import { deleteAnonymousAccounts, deleteCommunities, deleteDemoCommunities, deletePersonas, wipeAll } from "@/lib/admin/wipe";
import { UUID } from "@/lib/authz";
import { isSettingKey, validSetting } from "@/lib/config";
import { getDb } from "@/lib/db";
import { decide } from "@/lib/groups/review";
import { joinHub, resetHub } from "@/lib/demo/mindcraft";

// Admin console API. Every action re-checks the admin on the server, validates its input, and
// writes an audit record. Errors come back as messages; nothing here trusts the client.

export type AdminResult = { error?: string; ok?: string };

function failed(err: unknown): AdminResult {
  if (err instanceof AdminInputError) return { error: err.message };
  console.error("admin action failed", err);
  const msg = err instanceof Error ? err.message : String(err);
  // D1 constraint messages are useful to an admin (foreign key, check, unique).
  return { error: /constraint|FOREIGN KEY|UNIQUE|CHECK/i.test(msg) ? msg.slice(0, 300) : "The change failed. See the Worker logs." };
}

function formMap(table: string, form: FormData): Map<string, string | null> {
  const info = describeTable(table as never);
  const map = new Map<string, string | null>();
  for (const c of info.columns) {
    if (c.kind === "boolean") {
      if (form.has(`__present_${c.name}`)) map.set(c.name, form.get(c.name) ? "true" : "false");
    } else if (form.has(c.name)) {
      const v = form.get(c.name);
      map.set(c.name, typeof v === "string" ? v : null);
    }
  }
  return map;
}

// ---------------------------------------------------------------- database browser

export async function adminInsertRow(table: string, _prev: AdminResult | undefined, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isTableName(table)) return { error: "Unknown table." };
  try {
    const values = formMap(table, form);
    await insertRow(table, values);
    await audit(admin, "db.insert", table, { columns: [...values.keys()] });
  } catch (err) {
    return failed(err);
  }
  revalidatePath(`/admin/db/${table}`);
  return { ok: "Row added." };
}

export async function adminUpdateRow(table: string, key: string, _prev: AdminResult | undefined, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isTableName(table) || typeof key !== "string") return { error: "Unknown row." };
  try {
    const values = formMap(table, form);
    await updateRow(table, key, values);
    await audit(admin, "db.update", `${table}:${key}`, { columns: [...values.keys()] });
  } catch (err) {
    return failed(err);
  }
  revalidatePath(`/admin/db/${table}`);
  return { ok: "Saved." };
}

export async function adminDeleteRows(table: string, keys: string[]): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isTableName(table) || !Array.isArray(keys) || keys.some((k) => typeof k !== "string")) return { error: "Unknown rows." };
  try {
    await deleteRows(table, keys);
    await audit(admin, "db.delete", table, { keys: keys.slice(0, 200) });
  } catch (err) {
    return failed(err);
  }
  revalidatePath(`/admin/db/${table}`);
  return { ok: `Deleted ${Math.min(keys.length, 200)} row(s).` };
}

// ---------------------------------------------------------------- communities

export async function adminSetCommunityFlag(
  communityId: string,
  flag: "agent_paused" | "simulation_enabled",
  value: boolean,
): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!UUID.test(communityId) || (flag !== "agent_paused" && flag !== "simulation_enabled")) return { error: "Bad request." };
  const db = await getDb();
  await db
    .update(communities)
    .set(flag === "agent_paused" ? { agent_paused: value === true } : { simulation_enabled: value === true })
    .where(eq(communities.id, communityId));
  await audit(admin, `community.${flag}`, communityId, { value: value === true });
  revalidatePath("/admin/communities");
  return { ok: "Updated." };
}

export async function adminRunHostTurn(communityId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!UUID.test(communityId)) return { error: "Bad request." };
  const db = await getDb();
  // Clear the cooldown so the turn runs now; the per-community lock still prevents overlap.
  await db.update(communities).set({ host_next_at: nowIso() }).where(eq(communities.id, communityId));
  after(() => runHostTick(communityId, (task) => after(task)).then((r) => console.log("admin host turn", r)));
  await audit(admin, "community.host_turn", communityId);
  return { ok: "Host turn started. Check the host runs in a few seconds." };
}

export async function adminDeleteCommunities(ids: string[]): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !UUID.test(id))) return { error: "Bad request." };
  try {
    const res = await deleteCommunities(ids);
    await audit(admin, "community.delete", null, { ids, ...res });
    revalidatePath("/admin/communities");
    return { ok: `Deleted ${res.communities} communities. ${res.mediaPurgeQueued ? "Their media is being purged." : "Media will be removed by the nightly sweep."}` };
  } catch (err) {
    return failed(err);
  }
}

// ---------------------------------------------------------------- demo + clean-up

export async function adminCleanup(
  what: "demo_communities" | "personas" | "anonymous" | "wipe_all",
  confirm: string,
): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (what === "wipe_all" && confirm !== "WIPE") return { error: 'Type WIPE to confirm.' };
  try {
    let detail: Record<string, unknown>;
    if (what === "demo_communities") detail = await deleteDemoCommunities();
    else if (what === "personas") detail = { profiles: await deletePersonas() };
    else if (what === "anonymous") detail = { accounts: await deleteAnonymousAccounts() };
    else if (what === "wipe_all") detail = await wipeAll();
    else return { error: "Unknown clean-up." };
    await audit(admin, `cleanup.${what}`, null, detail);
    revalidatePath("/admin", "layout");
    return { ok: `Done: ${Object.entries(detail).map(([k, v]) => `${v} ${k}`).join(", ")}.` };
  } catch (err) {
    return failed(err);
  }
}

// ---------------------------------------------------------------- Mindcraft (shared demo group)

/** The presenter joins Mindcraft (created if needed) so they can open it and use the demo controls. */
export async function adminJoinHub(): Promise<AdminResult> {
  const admin = await requireAdmin();
  try {
    const db = await getDb();
    const [me] = await db.select({ name: profiles.display_name }).from(profiles).where(eq(profiles.id, admin.id));
    const id = await joinHub(admin.id, me?.name ?? "The presenter");
    await audit(admin, "demo.join_hub", id);
    revalidatePath("/admin/demo");
    return { ok: "You're in Mindcraft. Open it from this page." };
  } catch (err) {
    return failed(err);
  }
}

/** A fresh Mindcraft for the next session; the current one is kept, renamed. */
export async function adminResetHub(): Promise<AdminResult> {
  const admin = await requireAdmin();
  try {
    const id = await resetHub();
    await audit(admin, "demo.reset_hub", id);
    revalidatePath("/admin/demo");
    return { ok: "A fresh Mindcraft is ready. Join it as presenter again." };
  } catch (err) {
    return failed(err);
  }
}

// ---------------------------------------------------------------- settings

export async function adminSetSetting(key: string, raw: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isSettingKey(key)) return { error: "Unknown setting." };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { error: "Value must be a number or true/false." };
  }
  const valid = validSetting(key, value);
  if (valid === null) return { error: "That value is out of range." };
  const db = await getDb();
  await db
    .insert(app_config)
    .values({ key, value: valid, updated_at: nowIso() })
    .onConflictDoUpdate({ target: app_config.key, set: { value: valid, updated_at: nowIso() } });
  await audit(admin, "setting.set", key, { value: valid });
  revalidatePath("/admin", "layout");
  return { ok: "Saved." };
}

export async function adminResetSetting(key: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isSettingKey(key)) return { error: "Unknown setting." };
  const db = await getDb();
  await db.delete(app_config).where(eq(app_config.key, key));
  await audit(admin, "setting.reset", key);
  revalidatePath("/admin", "layout");
  return { ok: "Back to the default." };
}

// ---------------------------------------------------------------- safety + requests

export async function adminSetFlagStatus(ids: string[], status: "reviewed" | "dismissed"): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !UUID.test(id))) return { error: "Bad request." };
  if (status !== "reviewed" && status !== "dismissed") return { error: "Bad status." };
  const db = await getDb();
  await db.update(safety_flags).set({ status }).where(inArray(safety_flags.id, ids));
  await audit(admin, `flag.${status}`, null, { ids });
  revalidatePath("/admin/safety");
  return { ok: "Updated." };
}

export async function adminDecideRequest(requestId: string, approve: boolean): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!UUID.test(requestId)) return { error: "Bad request." };
  const verdict = await decide(
    requestId,
    approve === true
      ? { decision: "approve", reason: "Approved by Hostless staff." }
      : { decision: "decline", reason: "Declined by Hostless staff." },
    "admin",
  );
  await audit(admin, approve ? "request.approve" : "request.decline", requestId);
  revalidatePath("/admin/safety");
  return verdict ? { ok: "Decided." } : { error: "That request was already decided." };
}
