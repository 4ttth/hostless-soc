import "server-only";
import { inArray } from "drizzle-orm";
import { app_config } from "@/db/schema";
import { FEATURE_FLAG_NAMES, FEATURE_FLAGS, type FeatureFlag } from "@/constants/flags";
import { getDb } from "@/lib/db";
import { flagState, rolloutBucket, type FlagValue } from "./flags-core";

export { rolloutBucket, type FlagValue };

const key = (flag: FeatureFlag) => `flag:${flag}`;

/** All flags with their stored value (or default), for the admin console. */
export async function listFlags(): Promise<{ flag: FeatureFlag; label: string; value: FlagValue; stored: boolean }[]> {
  const db = await getDb();
  const rows = await db
    .select({ key: app_config.key, value: app_config.value })
    .from(app_config)
    .where(inArray(app_config.key, FEATURE_FLAG_NAMES.map(key)));
  const stored = new Map(rows.map((r) => [r.key, r.value]));
  return FEATURE_FLAG_NAMES.map((flag) => ({
    flag,
    label: FEATURE_FLAGS[flag].label,
    value: flagState(flag, stored.get(key(flag))),
    stored: stored.has(key(flag)),
  }));
}

/**
 * Whether a feature is on for this group (or person). Percent rollouts bucket by a stable hash of
 * the community id (else the user id), so a group never flips between states on reload.
 */
export async function isEnabled(flag: FeatureFlag, unit?: { communityId?: string | null; userId?: string | null }): Promise<boolean> {
  try {
    const db = await getDb();
    const [row] = await db.select({ value: app_config.value }).from(app_config).where(inArray(app_config.key, [key(flag)]));
    const state = flagState(flag, row?.value);
    if (!state.enabled) return false;
    if (state.percent >= 100) return true;
    const id = unit?.communityId ?? unit?.userId;
    return id ? rolloutBucket(`${flag}:${id}`) < state.percent : false;
  } catch (err) {
    console.error("flag lookup failed", flag, err);
    return FEATURE_FLAGS[flag].default;
  }
}

export async function setFlag(flag: FeatureFlag, value: FlagValue) {
  const db = await getDb();
  const clean = flagState(flag, value);
  await db
    .insert(app_config)
    .values({ key: key(flag), value: clean, updated_at: new Date().toISOString() })
    .onConflictDoUpdate({ target: app_config.key, set: { value: clean, updated_at: new Date().toISOString() } });
}
