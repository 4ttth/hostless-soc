// Creates/updates the simulated members. Idempotent (persona ids are derived from their keys).
// Run: npm run seed:personas                      (local; profiles only)
//      npm run seed:personas -- --avatars          (also generate missing avatars with Muse Image)
//      npm run seed:personas -- --remote --avatars (the deployed database and bucket)
import { eq } from "drizzle-orm";
import { profiles } from "../db/schema";
import { getDb } from "../lib/db";
import { metaImage } from "../lib/models/meta";
import { PERSONAS } from "../lib/personas/library";
import { getObjectBytes, keys, mediaUrl, putObject } from "../lib/storage";
import { connectScriptPlatform } from "./lib/platform.mts";

const { dispose } = await connectScriptPlatform();
const withAvatars = process.argv.includes("--avatars");
const db = await getDb();

// Deterministic 2-3 free-time slots per persona (weekend-leaning, like most barkadas).
const SLOTS = ["weekend_mornings", "weekend_afternoons", "weekday_evenings", "weekend_evenings", "weekday_mornings"];
function availabilityFor(key: string): string[] {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const picks = new Set([SLOTS[h % 3], SLOTS[(h >> 3) % SLOTS.length]]);
  if (h % 2) picks.add(SLOTS[(h >> 7) % SLOTS.length]);
  return [...picks];
}

/** Stable UUID per persona key, so re-runs update rows instead of duplicating them. */
async function personaId(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`hostless-persona:${key}`)));
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5-style
  hash[8] = (hash[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

try {
  for (const p of PERSONAS) {
    const id = await personaId(p.key);
    const [existing] = await db.select({ avatar_url: profiles.avatar_url }).from(profiles).where(eq(profiles.id, id));
    let avatarUrl = existing?.avatar_url ?? null;

    if (withAvatars) {
      const key = keys.avatar(p.key, "webp");
      if (!(await getObjectBytes(key))) {
        const img = await metaImage.generate({ prompt: p.config.avatarPrompt, size: "1024x1024" });
        await putObject(key, img.bytes, img.mimeType);
      }
      avatarUrl = mediaUrl(key);
    }

    const values = {
      display_name: p.displayName,
      city: p.city,
      interests: p.interests,
      availability: availabilityFor(p.key),
      photo_opt_out: !!p.photoOptOut,
      bio: p.bio,
      avatar_url: avatarUrl,
      is_persona: true,
      persona_config: { key: p.key, role: p.role, ...p.config },
      onboarded_at: new Date().toISOString(),
    };
    await db.insert(profiles).values({ id, ...values }).onConflictDoUpdate({ target: profiles.id, set: values });
    console.log(`${existing ? "updated" : "created"}  ${p.displayName.padEnd(18)} ${p.city}${avatarUrl ? "  (avatar)" : ""}`);
  }
} finally {
  await dispose();
}
