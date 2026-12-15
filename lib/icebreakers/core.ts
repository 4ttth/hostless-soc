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

// ---------------------------------------------------------------- the host's roundup

const HOUR_MS = 3_600_000;
/** Answers get this long before the host sums them up. */
export const ROUNDUP_AFTER_HOURS = 6;
/** Past this the moment has gone: the question is closed without a roundup. */
const ROUNDUP_STALE_HOURS = 30;
const ROUNDUP_EARLIEST = 9;
const ROUNDUP_LATEST = 21;

/** Whether a posted question's roundup is due now, should wait, or has gone stale. */
export function roundupState(postedAt: number, now: number, manilaHourNow: number): "due" | "wait" | "stale" {
  const age = now - postedAt;
  if (age >= ROUNDUP_STALE_HOURS * HOUR_MS) return "stale";
  if (age < ROUNDUP_AFTER_HOURS * HOUR_MS) return "wait";
  return manilaHourNow >= ROUNDUP_EARLIEST && manilaHourNow <= ROUNDUP_LATEST ? "due" : "wait";
}

/** "Ana", "Ana and Ben", "Ana, Ben and Cy", "Ana, Ben and 3 others". */
export function nameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= 3) return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} others`;
}

/** A poll needs no model: the result is the roundup. */
export function pollRoundup(prompt: string, options: string[], picks: number[]): string | null {
  const counts = options.map((_, i) => picks.filter((p) => p === i).length);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const top = Math.max(...counts);
  const winners = options.filter((_, i) => counts[i] === top);
  const result =
    winners.length > 1 ? `it's a tie between ${nameList(winners)}` : `${winners[0]} takes it with ${top} of ${total} ${total === 1 ? "vote" : "votes"}`;
  return `Roundup on today's poll, "${prompt}": ${result}. Thanks for voting!`;
}

/** The plain roundup, when the model is off or says nothing usable. */
export function fallbackRoundup(prompt: string, answers: { name: string; body: string | null }[]): string | null {
  if (!answers.length) return null;
  const clip = (s: string) => (s.length > 70 ? `${s.slice(0, 67).trimEnd()}…` : s);
  const quoted = answers.filter((a) => a.body).slice(0, 4).map((a) => `${a.name}: "${clip(a.body!.replace(/\s+/g, " ").trim())}"`);
  const photos = answers.filter((a) => !a.body).map((a) => a.name);
  const parts = [...quoted, ...(photos.length ? [`${nameList(photos)} answered with a photo`] : [])];
  const more = answers.filter((a) => a.body).length - quoted.length;
  return `Roundup on today's question, "${prompt}": ${parts.join("; ")}${more > 0 ? `, plus ${more} more` : ""}. Thanks for sharing!`;
}
