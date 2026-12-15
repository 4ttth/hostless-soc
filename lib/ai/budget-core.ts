// Pure spending-guard rules (unit-tested in budget.test.ts).

/** Host tokens per group per Manila day. Every host call runs on Claude Haiku (about $0.10 per 1M input tokens), so a busy day costs cents. */
export const COMMUNITY_DAILY_CAP = 3_000_000;
export const SAFETY_DAILY_RESERVE = 100_000;
export const GLOBAL_PAUSE_RATIO = 0.8;
export const LOOP_THRESHOLD = 5;
export const SPIKE_MULTIPLIER = 3;

export type SpendState = {
  bucket: "host" | "safety" | "persona" | "other";
  globalKill: boolean;
  communityResting: boolean;
  communityUsed: number;
  communityCap: number;
  globalUsed: number;
  globalBudget: number;
  safetyUsed: number;
};

export type SpendDecision = { ok: true } | { ok: false; reason: "global_kill" | "resting" | "community_cap" | "global_threshold" | "safety_reserve" };

/** Order: safety reserve (safety only) → global kill → resting → community cap → global 80%. */
export function decideSpend(s: SpendState, est: number): SpendDecision {
  if (s.bucket === "safety") return s.safetyUsed + est > SAFETY_DAILY_RESERVE ? { ok: false, reason: "safety_reserve" } : { ok: true };
  if (s.globalKill) return { ok: false, reason: "global_kill" };
  if (s.communityResting) return { ok: false, reason: "resting" };
  if (s.communityUsed + est > s.communityCap) return { ok: false, reason: "community_cap" };
  if (s.globalUsed + est >= s.globalBudget * GLOBAL_PAUSE_RATIO) return { ok: false, reason: "global_threshold" };
  return { ok: true };
}

/** Consecutive host messages at the end of the transcript (newest first), with nobody else in between. */
export function hostStreak(senders: ("member" | "host" | "system")[]): number {
  let n = 0;
  for (const s of senders) {
    if (s === "host") n++;
    else if (s === "member") break;
  }
  return n;
}

/** Spike: last hour > 3× the trailing hourly average, and big enough to matter (≥ 2% of budget). */
export function isSpike(lastHour: number, trailing24h: number, budget: number): boolean {
  const avg = trailing24h / 24;
  return lastHour >= budget * 0.02 && lastHour > avg * SPIKE_MULTIPLIER;
}

/** The Manila calendar day (YYYY-MM-DD) budgets reset on. */
export function manilaDay(at = Date.now()): string {
  return new Date(at + 8 * 3600_000).toISOString().slice(0, 10);
}

/** Next Manila midnight as an ISO timestamp. */
export function nextManilaMidnight(at = Date.now()): string {
  const day = Date.parse(`${manilaDay(at)}T00:00:00.000Z`) - 8 * 3600_000;
  return new Date(day + 86_400_000).toISOString();
}
