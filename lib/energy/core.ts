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

/** Streak: consecutive weeks (newest last) where the group met or was active. Returns count + 8 cells. */
export function streak(activeWeeks: boolean[]): { count: number; cells: boolean[] } {
  let count = 0;
  for (let i = activeWeeks.length - 1; i >= 0 && activeWeeks[i]; i--) count++;
  const cells = activeWeeks.slice(-8);
  while (cells.length < 8) cells.unshift(false);
  return { count, cells };
}
