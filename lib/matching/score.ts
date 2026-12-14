// Pure matching logic: no I/O, unit-tested in score.test.ts.
import { REGION_OF, type City } from "@/lib/taxonomy";

export const MIN_GROUP = 6;
export const MAX_GROUP = 30;
/** Minimum interest similarity to join an existing group instead of starting a new one. */
export const JOIN_THRESHOLD = 0.2;

export type Seeker = { city: City; interests: string[] };

export type CandidatePersona = {
  id: string;
  city: City;
  interests: string[];
  activity: number;
};

export type CandidateCommunity = {
  id: string;
  city: string;
  interests: string[];
  memberCount: number;
};

export function jaccard(a: readonly string[], b: readonly string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 0;
  let shared = 0;
  for (const x of A) if (B.has(x)) shared++;
  return shared / (A.size + B.size - shared);
}

/** Best open community in the same city with enough shared interests, or null. */
/** F1 "Widen search": a forming group that asked for it accepts looser interest matches. */
export const WIDE_JOIN_THRESHOLD = 0.1;

export function chooseCommunity(seeker: Seeker, candidates: CandidateCommunity[], widened: ReadonlyMap<string, number> = new Map()): string | null {
  let best: { id: string; score: number } | null = null;
  for (const c of candidates) {
    const step = widened.get(c.id) ?? 0;
    // Step 1 lets nearby cities (same region) in; step 2 also accepts looser interests.
    const near = c.city === seeker.city || (step >= 1 && REGION_OF[c.city as City] === REGION_OF[seeker.city]);
    if (!near || c.memberCount >= MAX_GROUP) continue;
    const score = jaccard(seeker.interests, c.interests);
    if (score < (step >= 2 ? WIDE_JOIN_THRESHOLD : JOIN_THRESHOLD)) continue;
    // Prefer similar interests, then smaller groups (they need people more).
    const ranked = score - c.memberCount * 0.001 - (c.city === seeker.city ? 0 : 0.05);
    if (!best || ranked > best.score) best = { id: c.id, score: ranked };
  }
  return best?.id ?? null;
}

/** Personas from the seeker's region, most shared interests first; same city breaks ties. */
export function pickPersonas(seeker: Seeker, personas: CandidatePersona[], count: number): string[] {
  const region = REGION_OF[seeker.city];
  return personas
    .filter((p) => REGION_OF[p.city] === region)
    .map((p) => {
      const shared = p.interests.filter((i) => seeker.interests.includes(i)).length;
      return { id: p.id, score: shared * 10 + (p.city === seeker.city ? 3 : 0) + p.activity * 0.1 };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, count)
    .map((p) => p.id);
}

/** The group's identity: its most common interests, most frequent first. */
export function groupInterests(memberInterests: string[][], limit = 4): string[] {
  const counts = new Map<string, number>();
  for (const list of memberInterests) for (const i of new Set(list)) counts.set(i, (counts.get(i) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([i]) => i);
}

/** F3: drop groups where the seeker and a member blocked each other (pairs are never grouped again). */
export function withoutBlocked<T extends { id: string }>(candidates: T[], blockedCommunityIds: ReadonlySet<string>): T[] {
  return candidates.filter((c) => !blockedCommunityIds.has(c.id));
}

/** F3 auto-mute: 3+ open reports from distinct reporters within 7 days. */
export const AUTO_MUTE_REPORTERS = 3;
export function shouldAutoMute(reports: { reporter_id: string; created_at: string; status: string }[], now = Date.now()): boolean {
  const since = now - 7 * 86_400_000;
  const reporters = new Set(reports.filter((r) => r.status === "open" && Date.parse(r.created_at) >= since).map((r) => r.reporter_id));
  return reporters.size >= AUTO_MUTE_REPORTERS;
}
