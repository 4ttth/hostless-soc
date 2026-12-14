// Every member keeps one firefly hue across chat, roster, orb motes and photo tags.
// The host's own colour (lime) and the guard coral are never handed to a member, so a member's
// colour never reads as a host action or a safety signal.

const HUES = ["amber", "violet", "teal", "pink", "sky", "mint", "gold"] as const;
const hueVar = (i: number) => `var(--ff-${HUES[i % HUES.length]})`;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** A stable hue for one id (interest tags, members not in the roster yet). */
export function hueFor(id: string): string {
  return hueVar(hash(id));
}

/**
 * Distinct hues across a roster: members are ordered by id (stable on every screen) and dealt the
 * palette in turn, so neighbours never share a colour until the palette runs out.
 */
export function assignHues(ids: string[]): Map<string, string> {
  return new Map([...new Set(ids)].sort().map((id, i) => [id, hueVar(i)]));
}
