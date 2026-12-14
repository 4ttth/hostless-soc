import { FEATURE_FLAGS, type FeatureFlag } from "@/constants/flags";

// Pure flag logic (unit-tested in flags.test.ts).

export type FlagValue = { enabled: boolean; percent: number };

/** A stored value, validated; anything malformed falls back to the flag's default. */
export function flagState(flag: FeatureFlag, raw: unknown): FlagValue {
  const def = { enabled: FEATURE_FLAGS[flag].default, percent: 100 };
  if (!raw || typeof raw !== "object") return def;
  const v = raw as Partial<FlagValue>;
  const enabled = typeof v.enabled === "boolean" ? v.enabled : def.enabled;
  const percent = typeof v.percent === "number" && Number.isFinite(v.percent) ? Math.max(0, Math.min(100, Math.round(v.percent))) : 100;
  return { enabled, percent };
}

/** Stable 0-99 bucket for a string (FNV-1a). */
export function rolloutBucket(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100;
}
