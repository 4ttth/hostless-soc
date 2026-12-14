import "server-only";
import { eq } from "drizzle-orm";
import { app_config } from "@/db/schema";
import { getDb } from "@/lib/db";

// Runtime settings an admin can change without a deploy (app_config rows), each with an env or
// built-in default. Values are validated here, so a bad row can't disable a safety limit.

export const SETTINGS = {
  /** Simulated members, "Try the demo", and the demo director. Off = no demo anywhere. */
  demo_mode: { kind: "boolean", fallback: () => false, help: "Simulated members and 'Try the demo' sign-in" },
  agent_daily_token_budget: {
    kind: "number",
    min: 0,
    max: 50_000_000,
    fallback: () => Number(process.env.AGENT_DAILY_TOKEN_BUDGET ?? 2_000_000),
    help: "Host agent tokens per day across all communities (Manila day)",
  },
  agent_max_actions_per_hour: {
    kind: "number",
    min: 0,
    max: 120,
    fallback: () => Number(process.env.AGENT_MAX_ACTIONS_PER_HOUR ?? 12),
    help: "Host actions per community per hour",
  },
} as const;

export type SettingKey = keyof typeof SETTINGS;

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}

/** Checks a value against the setting's type and range; null if invalid. */
export function validSetting(key: SettingKey, value: unknown): boolean | number | null {
  const def = SETTINGS[key];
  if (def.kind === "boolean") return typeof value === "boolean" ? value : null;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value >= def.min && value <= def.max ? Math.round(value) : null;
}

export async function getSetting(key: "demo_mode"): Promise<boolean>;
export async function getSetting(key: Exclude<SettingKey, "demo_mode">): Promise<number>;
export async function getSetting(key: SettingKey): Promise<boolean | number> {
  const db = await getDb();
  const [row] = await db.select({ value: app_config.value }).from(app_config).where(eq(app_config.key, key));
  return (row && validSetting(key, row.value)) ?? SETTINGS[key].fallback();
}

export const demoModeOn = () => getSetting("demo_mode");
