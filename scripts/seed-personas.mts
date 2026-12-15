// Creates/updates the simulated members. Idempotent (persona ids are derived from their keys).
// Run: npm run seed:personas                      (local; profiles only)
//      npm run seed:personas -- --avatars          (also generate missing avatars with Muse Image)
//      npm run seed:personas -- --remote --avatars (the deployed database and bucket)
import { eq } from "drizzle-orm";
import { profiles } from "../db/schema";
import { getDb } from "../lib/db";
import { metaImage } from "../lib/models/meta";
import { personaAvailability, personaId } from "../lib/personas/ids";
import { PERSONAS } from "../lib/personas/library";
import { getObjectBytes, keys, mediaUrl, putObject } from "../lib/storage";
import { connectScriptPlatform } from "./lib/platform.mts";

const { dispose } = await connectScriptPlatform();
const withAvatars = process.argv.includes("--avatars");
const db = await getDb();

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
      availability: personaAvailability(p.key),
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
