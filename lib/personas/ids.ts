// Stable ids and free times for simulated members, shared by the seed script and the app (so both
// create the same rows). Pure: no database.

/** Stable UUID per persona key, so re-runs update rows instead of duplicating them. */
export async function personaId(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`hostless-persona:${key}`)));
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5-style
  hash[8] = (hash[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// Deterministic 2-3 free-time slots per persona (weekend-leaning, like most barkadas).
const SLOTS = ["weekend_mornings", "weekend_afternoons", "weekday_evenings", "weekend_evenings", "weekday_mornings"];

export function personaAvailability(key: string): string[] {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const picks = new Set([SLOTS[h % 3], SLOTS[(h >> 3) % SLOTS.length]]);
  if (h % 2) picks.add(SLOTS[(h >> 7) % SLOTS.length]);
  return [...picks];
}
