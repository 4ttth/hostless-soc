// Pure F5/F6 rules (unit-tested in core.test.ts).

import { SUGGESTION_LIMITS } from "@/constants/suggestions";
import { movesToMessenger, otherAppMention } from "@/lib/safety/heuristics";
import { INTERESTS } from "@/lib/taxonomy";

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
  weekday_afternoons: "Weekday afternoon",
  weekday_evenings: "Weekday evening",
  weekend_mornings: "Saturday morning",
  weekend_afternoons: "Saturday afternoon",
  weekend_evenings: "Saturday evening",
};

/** The weekly planner's ideas: the group's top interests at the slot most members are free. */
export function weeklyIdeas(interests: string[], availability: string[][], max = 2, offset = 0): { title: string; day_label: string }[] {
  const counts = new Map<string, number>();
  for (const slots of availability) for (const s of slots) counts.set(s, (counts.get(s) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const slots = ranked.length ? ranked : ["weekend_mornings"];
  const titles = interests.map((i) => IDEAS[i] ?? `${i[0]?.toUpperCase() ?? ""}${i.slice(1)} meetup`).filter((t, i, a) => a.indexOf(t) === i);
  if (!titles.length) titles.push("Coffee and catch-up");
  // `offset` rotates through the group's interests so later weeks don't repeat the first one.
  return Array.from({ length: Math.min(max, titles.length) }, (_, i) => ({
    title: titles[(offset + i) % titles.length],
    day_label: SLOT_LABEL[slots[(offset + i) % slots.length]] ?? "This weekend",
  }));
}

/** How long a private suggestion waits before the host posts it. `random` is 0..1. */
export function publishDelayMs(random: number): number {
  const { minDelayMinutes: min, maxDelayMinutes: max } = SUGGESTION_LIMITS;
  return Math.round((min + random * (max - min)) * 60_000);
}

/** F5: an idea most people passed on gets swapped for another one. */
export function shouldReplaceIdea(ins: number, outs: number): boolean {
  const total = ins + outs;
  return total >= PLAN_QUORUM && outs / total >= 0.6;
}

/** F6: a chat idea is dropped once two people say "Not now" and nobody but its author said yes. */
export function ideaDeclined(ins: number, outs: number): boolean {
  return outs >= 2 && ins <= 1;
}

export const IDEA_COOLDOWN_MS = 14 * 86_400_000;

const IDEA_PATTERNS = [
  /\b(we|let'?s)\s+(should|could)\s+(\w+\s+){0,4}(go|try|do|have|play|hike|run|walk|eat|watch|meet)/i,
  /\banyone\s+(want|wanna|up for|free)\b/i,
  /\blet'?s\s+(go|try|do|have|play|hike|run|walk|grab|watch|meet)\b/i,
  /\btara\b/i,
  // "I want to go to a concert", "we wanna have band practice", "who's down for karaoke"
  /\b(i|we)\s+(want|wanna|would like|'d like)\s+(to\s+)?(go\s+(to|\w+ing)|try|have|play|hike|run|watch|see|attend|join|grab)\b/i,
  /\bwho'?s\s+(down|in|up)\b/i,
  // Taglish: "gusto ko punta sa concert", "sino sasama", "punta tayo", "laro tayo"
  /\b(gusto|gsto)\s+(ko|namin|natin|nyo|niyo)\s+(\w+\s+){0,2}(pumunta|punta|mag\w*|manood|maglaro|kumain|sumama)\b/i,
  /\bsino\s+(sasama|g|game|free)\b/i,
  /\b(punta|laro|kain|nood|lakad|takbo)\s+tayo\b/i,
];

/** F6: does this member message float an activity? Returns a short title for the idea card. */
export function detectIdea(body: string): string | null {
  const text = body.trim();
  if (text.length < 12 || text.length > 300) return null;
  // "@Host ..." is a request to the host, which answers or plans it itself; a card would duplicate it.
  if (/(^|[^\w@.])@host\b/i.test(text)) return null;
  if (!IDEA_PATTERNS.some((p) => p.test(text))) return null;
  // "Tara lipat tayo ng Messenger" is a move to another app, not an activity to plan.
  if (movesToMessenger(text) || otherAppMention(text)) return null;
  const cleaned = text
    .replace(/@\w+/g, "")
    .replace(/^(hey|hi|guys|uy)[,!\s]+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const title = cleaned.length > 60 ? `${cleaned.slice(0, 57).trimEnd()}…` : cleaned;
  return title.replace(/[.!]+$/, "");
}

/** Everyday words for an activity, mapped to the interest they mean. */
const ACTIVITY_ALIASES: Record<string, string> = {
  hike: "hiking",
  hikes: "hiking",
  run: "running",
  jog: "running",
  bike: "cycling",
  ride: "cycling",
  swim: "swimming",
  kape: "coffee",
  boardgames: "board games",
  karaoke: "karaoke",
  videoke: "karaoke",
  beach: "beach trips",
  camp: "camping",
  surf: "surfing",
  thrift: "thrifting",
};

// Longest first so "board games" wins over "games"; "ai" is skipped (too easy to match by accident).
const IDEA_INTERESTS = [...INTERESTS].filter((i) => i !== "ai").sort((a, b) => b.length - a.length);

/** F6: the activity an idea is about ("hiking"), or null when the message doesn't name one. */
export function ideaActivity(text: string): string | null {
  const lower = text.toLowerCase();
  const named = IDEA_INTERESTS.find((i) => new RegExp(`(^|[^a-z])${i}([^a-z]|$)`).test(lower));
  if (named) return named;
  const word = lower.match(/[a-z]+/g)?.find((w) => ACTIVITY_ALIASES[w]);
  return word ? ACTIVITY_ALIASES[word] : null;
}

/** "Mika", "Mika and Rafa", "Mika, Rafa and Kyle". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** F6: what the host says on an "Idea spotted" card. */
export function ideaPrompt(title: string, names: string[]): string {
  const activity = ideaActivity(title);
  const who = joinNames(names);
  if (activity && names.length > 1) return `Looks like ${activity} is something several of you want to do: ${who}. Should I organize a ${activity} meetup?`;
  const isUp = who === "you" ? "you're" : `${who || "someone"} is`;
  if (activity) return `Looks like ${isUp} up for ${activity}. Anyone else in? Should I organize a ${activity} meetup?`;
  const are = names.length > 1 || who === "you" ? "are" : "is";
  return `Sounds like a plan is brewing: \u201c${title}\u201d. ${who ? `${who} ${are} in. ` : ""}Should I organize it?`;
}

/** F6: the host's note when an idea reaches quorum and it starts planning. */
export function ideaPromotedNote(title: string, inCount: number): string {
  const activity = ideaActivity(title);
  const what = activity ? `a ${activity} meetup` : `\u201c${title}\u201d`;
  return `${inCount} of you are in for ${what}. I'll find a time and a public place and post a quick poll.`;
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

export type OpenDecision = { kind: "event"; id: string; title: string; startsAt: string } | { kind: "idea"; id: string; title: string; dayLabel: string | null };

/** The one question Week ahead asks: the soonest meetup you haven't answered, else this week's first unanswered idea. */
export function openDecision(
  events: { id: string; title: string; status: string; starts_at: string | null; rsvps: { user_id: string }[] }[],
  ideas: { id: string; title: string; status: string; later: boolean; mine: string | null; day_label: string | null }[],
  viewerId: string,
  now: number,
): OpenDecision | null {
  const meetup = events
    .filter((e) => e.status === "scheduled" && e.starts_at && Date.parse(e.starts_at) > now && !e.rsvps.some((r) => r.user_id === viewerId))
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!))[0];
  if (meetup) return { kind: "event", id: meetup.id, title: meetup.title, startsAt: meetup.starts_at! };
  const idea = ideas.find((s) => s.status === "open" && !s.later && s.mine === null);
  return idea ? { kind: "idea", id: idea.id, title: idea.title, dayLabel: idea.day_label } : null;
}
