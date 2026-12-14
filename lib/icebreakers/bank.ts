// F7 question bank: light, inclusive prompts (no personal data asked). Picked deterministically per
// group and day, so no model cost and every group gets variety.

export type Question = { prompt: string; kind: "text" | "poll"; options?: string[] };

const GENERAL: Question[] = [
  { prompt: "What's one small thing that made your week better?", kind: "text" },
  { prompt: "Best merienda in town?", kind: "poll", options: ["Halo-halo", "Turon", "Kwek-kwek", "Something else"] },
  { prompt: "Morning person or night owl?", kind: "poll", options: ["Morning", "Night", "Depends on the coffee"] },
  { prompt: "What's a skill you'd love to learn this year?", kind: "text" },
  { prompt: "Ideal weekend: out and about, or cozy at home?", kind: "poll", options: ["Out and about", "Cozy at home", "Half and half"] },
  { prompt: "Recommend a place nearby everyone should try once.", kind: "text" },
  { prompt: "What song is stuck in your head lately?", kind: "text" },
  { prompt: "Rainy day plan?", kind: "poll", options: ["Movie", "Café", "Nap", "Still go out"] },
];

const BY_INTEREST: Record<string, Question[]> = {
  photography: [{ prompt: "Share the best photo tip you've ever gotten.", kind: "text" }, { prompt: "Golden hour or blue hour?", kind: "poll", options: ["Golden hour", "Blue hour"] }],
  film: [{ prompt: "Which film stock would you shoot forever?", kind: "text" }],
  hiking: [{ prompt: "Dream trail you haven't done yet?", kind: "text" }],
  pickleball: [{ prompt: "Dinks or drives?", kind: "poll", options: ["Dinks", "Drives", "Whatever wins"] }],
  coffee: [{ prompt: "Your usual order, no judgment?", kind: "text" }],
  running: [{ prompt: "What keeps you going on the last kilometer?", kind: "text" }],
  startups: [{ prompt: "One tool you couldn't work without?", kind: "text" }],
  books: [{ prompt: "What are you reading right now?", kind: "text" }],
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export function questionFor(communityId: string, day: string, interests: string[]): Question {
  const pool = [...interests.flatMap((i) => BY_INTEREST[i] ?? []), ...GENERAL];
  return pool[hash(`${communityId}:${day}`) % pool.length];
}
