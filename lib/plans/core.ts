// Pure F5/F6 rules (unit-tested in core.test.ts).

export const PLAN_QUORUM = 3;

const IDEAS: Record<string, string> = {
  photography: "Golden-hour photo walk",
  film: "Film photo walk",
  hiking: "Easy morning hike",
  running: "Easy group run",
  cycling: "Weekend bike ride",
  coffee: "Coffee and catch-up",
  pickleball: "Pickleball doubles",
  books: "Book swap at a café",
  startups: "Builders' coffee",
  boardgames: "Board game afternoon",
  food: "Food crawl",
  music: "Live music night",
};

const SLOT_LABEL: Record<string, string> = {
  weekday_mornings: "Weekday morning",
  weekday_evenings: "Weekday evening",
  weekend_mornings: "Saturday morning",
  weekend_afternoons: "Saturday afternoon",
  weekend_evenings: "Saturday evening",
};

/** The weekly planner's ideas: the group's top interests at the slot most members are free. */
export function weeklyIdeas(interests: string[], availability: string[][], max = 2): { title: string; day_label: string }[] {
  const counts = new Map<string, number>();
  for (const slots of availability) for (const s of slots) counts.set(s, (counts.get(s) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const slots = ranked.length ? ranked : ["weekend_mornings"];
  const titles = interests.map((i) => IDEAS[i] ?? `${i[0]?.toUpperCase() ?? ""}${i.slice(1)} meetup`).filter((t, i, a) => a.indexOf(t) === i);
  if (!titles.length) titles.push("Coffee and catch-up");
  return titles.slice(0, max).map((title, i) => ({ title, day_label: SLOT_LABEL[slots[i % slots.length]] ?? "This weekend" }));
}

const IDEA_PATTERNS = [
  /\b(we|let'?s)\s+(should|could)\s+(\w+\s+){0,4}(go|try|do|have|play|hike|run|walk|eat|watch|meet)/i,
  /\banyone\s+(want|wanna|up for|free)\b/i,
  /\blet'?s\s+(go|try|do|have|play|hike|run|walk|grab|watch|meet)\b/i,
  /\btara\b/i,
];

/** F6: does this member message float an activity? Returns a short title for the idea card. */
export function detectIdea(body: string): string | null {
  const text = body.trim();
  if (text.length < 12 || text.length > 300) return null;
  if (!IDEA_PATTERNS.some((p) => p.test(text))) return null;
  const cleaned = text
    .replace(/@\w+/g, "")
    .replace(/^(hey|hi|guys|uy)[,!\s]+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const title = cleaned.length > 60 ? `${cleaned.slice(0, 57).trimEnd()}…` : cleaned;
  return title.replace(/[.!]+$/, "");
}

export type TrackerStep = "idea" | "interest" | "time" | "place" | "confirmed";
export const TRACKER_STEPS: { key: TrackerStep; label: string }[] = [
  { key: "idea", label: "Idea" },
  { key: "interest", label: "Interest" },
  { key: "time", label: "Time" },
  { key: "place", label: "Place" },
  { key: "confirmed", label: "Confirmed" },
];

/** F6 decision tracker: how far an idea has come. */
export function trackerStep(s: { inCount: number; eventStatus: string | null; hasVenue: boolean }): number {
  if (s.eventStatus === "scheduled" || s.eventStatus === "done") return 4;
  if (s.eventStatus && s.hasVenue) return 3;
  if (s.eventStatus) return 2;
  if (s.inCount >= PLAN_QUORUM) return 2;
  if (s.inCount > 1) return 1;
  return 0;
}
