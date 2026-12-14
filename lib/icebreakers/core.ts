// Pure F7 scheduling rules (unit-tested in core.test.ts).

/** This many member messages today means the chat doesn't need a starter. */
export const BUSY_DAY_MESSAGES = 10;
export const DEFAULT_POST_HOUR = 9;
const EARLIEST = 8;
const LATEST = 21;

/** The group's most active hour (Manila), kept within waking hours; 9 AM until there's history. */
export function postHourFrom(messageHours: number[]): number {
  if (messageHours.length < 10) return DEFAULT_POST_HOUR;
  const counts = new Map<number, number>();
  for (const h of messageHours) if (h >= EARLIEST && h <= LATEST) counts.set(h, (counts.get(h) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? DEFAULT_POST_HOUR;
}

/** Question kinds nobody answers here (4+ tries, no answers). Never drops every kind. */
export function dropDeadKinds(rates: { kind: string; posted: number; answers: number }[]): string[] {
  const dead = rates.filter((r) => r.posted >= 4 && r.answers === 0).map((r) => r.kind);
  return dead.length < 2 ? dead : dead.slice(0, 1);
}

/** What the question writer may see: the host's notes, recent chat (no names) and past questions. */
export function icebreakerContext(input: { interests: string[]; notes: string; recent: string[]; asked: string[] }) {
  const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
  return {
    interests: input.interests,
    host_notes: clip(input.notes, 600),
    recent_topics: input.recent.map((m) => clip(m, 140)).filter(Boolean).slice(0, 20),
    already_asked: input.asked.slice(0, 14),
  };
}
