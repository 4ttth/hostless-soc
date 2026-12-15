import "server-only";
import { eq, inArray } from "drizzle-orm";
import { profiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { pickPersonas, type CandidatePersona } from "@/lib/matching/score";
import type { City } from "@/lib/taxonomy";
import { personaAvailability, personaId } from "./ids";
import { PERSONAS } from "./library";

/**
 * Makes sure every simulated member in the library exists as a profile (no avatar: the seed script
 * adds those). Called before demo groups need them, so a fresh database works without running the
 * seed script first. Existing rows are left as they are.
 */
export async function ensurePersonas(): Promise<Map<string, string>> {
  const db = await getDb();
  const ids = new Map<string, string>();
  for (const p of PERSONAS) ids.set(p.key, await personaId(p.key));
  const existing = new Set(
    (await db.select({ id: profiles.id }).from(profiles).where(inArray(profiles.id, [...ids.values()]))).map((r) => r.id),
  );
  const now = new Date().toISOString();
  const missing = PERSONAS.filter((p) => !existing.has(ids.get(p.key) as string));
  for (const p of missing) {
    await db
      .insert(profiles)
      .values({
        id: ids.get(p.key) as string,
        display_name: p.displayName,
        city: p.city,
        interests: p.interests,
        availability: personaAvailability(p.key),
        photo_opt_out: !!p.photoOptOut,
        bio: p.bio,
        is_persona: true,
        persona_config: { key: p.key, role: p.role, ...p.config },
        onboarded_at: now,
      })
      .onConflictDoNothing();
  }
  return ids;
}

/**
 * Simulated members who fit a new demo group (city region and interests), for groups that demo
 * accounts start: the group feels alive before friends arrive. Bad actors are never picked.
 */
export async function pickDemoPersonas(seeker: { city: City; interests: string[] }, count: number): Promise<string[]> {
  await ensurePersonas();
  const db = await getDb();
  const rows = await db
    .select({ id: profiles.id, city: profiles.city, interests: profiles.interests, persona_config: profiles.persona_config })
    .from(profiles)
    .where(eq(profiles.is_persona, true));
  const candidates: CandidatePersona[] = rows
    .filter((p) => (p.persona_config as { role?: string } | null)?.role === "member")
    .map((p) => ({
      id: p.id,
      city: p.city as City,
      interests: p.interests,
      activity: Number((p.persona_config as { activity?: number } | null)?.activity ?? 3),
    }));
  return pickPersonas(seeker, candidates, count);
}
