// Output checks for AI-written chat (personas and the host). Pure functions so they're unit-tested.
// AI output must never become a vector for the very things the host defends against.

// The payload of most scams: a way to reach someone off-platform.
const CONTACT: { pattern: RegExp; reason: string }[] = [
  // Email first: an address also contains something that looks like a domain.
  { pattern: /[\w.+-]+@[\w-]+\.[\w.]+/, reason: "email" },
  { pattern: /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ph|io|co|me|ly|gg)\b/i, reason: "link" },
  { pattern: /(\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}/, reason: "phone" },
];

// Personas have no reason to talk about payments or private apps at all.
// The host does (safety warnings like "never send money via GCash"), so it's exempt.
const PERSONA_ONLY: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(gcash|maya|paymaya|bank transfer|send (me )?money|pay (me|first)|deposit|downpayment|invest(ment)? (slot|opportunity))\b/i, reason: "money" },
  { pattern: /\b(telegram|whatsapp|viber|dm me|message me privately)\b/i, reason: "off-platform" },
];

export const MAX_OUTBOUND_MESSAGE = 400;
export const MAX_HOST_MESSAGE = 700;

export type GuardResult = { ok: true; text: string } | { ok: false; reason: string };

export function guardOutboundText(
  raw: string,
  recentBodies: string[],
  kind: "persona" | "host" = "persona",
): GuardResult {
  const text = raw.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length === 0) return { ok: false, reason: "empty" };
  if (text.length > (kind === "host" ? MAX_HOST_MESSAGE : MAX_OUTBOUND_MESSAGE)) return { ok: false, reason: "too long" };
  const rules = kind === "host" ? CONTACT : [...CONTACT, ...PERSONA_ONLY];
  for (const { pattern, reason } of rules) if (pattern.test(text)) return { ok: false, reason };
  const normalized = text.toLowerCase();
  if (recentBodies.some((b) => b.toLowerCase() === normalized)) return { ok: false, reason: "duplicate" };
  return { ok: true, text };
}

/** Weighted pick without replacement. `rand` is injectable for tests. */
export function pickWeighted<T>(items: { item: T; weight: number }[], count: number, rand = Math.random): T[] {
  const pool = items.filter((i) => i.weight > 0);
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const total = pool.reduce((s, i) => s + i.weight, 0);
    let r = rand() * total;
    const idx = pool.findIndex((i) => (r -= i.weight) < 0);
    const [chosen] = pool.splice(idx === -1 ? pool.length - 1 : idx, 1);
    out.push(chosen.item);
  }
  return out;
}
