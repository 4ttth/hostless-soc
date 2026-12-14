// Pure F10 rules (unit-tested in core.test.ts).

export type EnergyInput = { messages24h: number; activeHumans24h: number; members: number; upcoming: number; checkins7d: number };

/** 0-100: how alive the group is right now. Chat volume is capped so one chatty person can't max it. */
export function energyScore(i: EnergyInput): number {
  if (i.members === 0) return 0;
  const chat = Math.min(1, i.messages24h / 30) * 35;
  const breadth = Math.min(1, i.activeHumans24h / Math.max(2, i.members * 0.6)) * 35;
  const plans = Math.min(1, i.upcoming / 2) * 15;
  const met = Math.min(1, i.checkins7d / 4) * 15;
  return Math.round(chat + breadth + plans + met);
}

export function energyLabel(score: number): { label: string; line: string; state: "idle" | "listening" | "welcoming" | "posting" } {
  if (score >= 70) return { label: "Buzzing", line: "Lots going on. Jump in!", state: "posting" };
  if (score >= 40) return { label: "Lively", line: "Good conversations today.", state: "welcoming" };
  if (score >= 15) return { label: "Warming up", line: "A few people are around.", state: "listening" };
  return { label: "Quiet", line: "Say hi and get things going.", state: "idle" };
}

/** A meetup counts toward the streak when this many people checked in. */
export const STREAK_CHECKINS = 3;

/**
 * Group streak: weeks (newest last, current week last) with a qualifying meetup. A missed week
 * pauses the streak; it never resets to zero. The current week doesn't pause anything until it ends.
 */
export function streak(metWeeks: boolean[]): { count: number; cells: boolean[]; paused: boolean } {
  const count = metWeeks.filter(Boolean).length;
  const thisWeek = metWeeks.at(-1) ?? false;
  const lastWeek = metWeeks.at(-2) ?? false;
  const cells = metWeeks.slice(-8);
  while (cells.length < 8) cells.unshift(false);
  return { count, cells, paused: count > 0 && !thisWeek && !lastWeek };
}
