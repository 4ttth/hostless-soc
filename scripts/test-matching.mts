// Integration test: two people with overlapping interests land in the same community.
// Run: npm run test:matching   (local D1, mock models: no Meta API cost)
// Live delivery between two signed-in members is covered by the browser end-to-end check.
import { and, eq, inArray } from "drizzle-orm";
import { communities, memberships, nowIso, profiles } from "../db/schema";
import { getDb } from "../lib/db";
import { connectScriptPlatform } from "./lib/platform.mts";
import { expect, finish, newHuman } from "./lib/test-kit.mts";

process.env.MODELS_MODE = "mock";
const { placeUser } = await import("../lib/matching/place");

const { dispose } = await connectScriptPlatform();
const db = await getDb();
const base = { city: "Angeles", onboarded_at: nowIso() };
// Interest tags unique to this run: placement must never depend on (or join, or delete) the
// communities already in the local database. That ambient data made this test flaky.
const run = crypto.randomUUID().slice(0, 8);
const tag = (name: string) => `zz-${run}-${name}`;
const a = await newHuman({ display_name: "Test A", interests: [tag("hiking"), tag("coffee"), tag("photography"), tag("cycling")], ...base });
const b = await newHuman({ display_name: "Test B", interests: [tag("hiking"), tag("coffee"), tag("running")], ...base });
const before = new Set((await db.select({ id: communities.id }).from(communities)).map((c) => c.id));
const created = new Set<string>();
const track = (id: string) => {
  if (!before.has(id)) created.add(id);
};

try {
  const first = await placeUser(a, false);
  track(first.communityId);
  expect("first user gets a new community", !before.has(first.communityId));

  const second = await placeUser(b, false);
  track(second.communityId);
  expect("second user joins the same community", second.communityId === first.communityId);

  const again = await placeUser(a, false);
  expect("placement is idempotent", again.communityId === first.communityId);

  const members = await db
    .select({ is_persona: profiles.is_persona, name: profiles.display_name })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(eq(memberships.community_id, first.communityId));
  const personas = members.filter((m) => m.is_persona).length;
  // Persona seeding is environment state (npm run seed:personas): expect up to 6, never assume.
  const seeded = await db.select({ id: profiles.id, config: profiles.persona_config }).from(profiles).where(eq(profiles.is_persona, true));
  const available = Math.min(6, seeded.filter((p) => (p.config as { role?: string } | null)?.role === "member").length);
  void available;
  expect("real groups have no personas (F1)", personas === 0 && members.length === 2, `${members.length} members, ${personas} personas`);
  const [formed] = await db.select({ status: communities.status }).from(communities).where(eq(communities.id, first.communityId));
  expect("a 2-person group is still forming", formed?.status === "forming");
  expect("bad-actor persona is never auto-matched", !members.some((m) => m.name === "Kyle Mendoza"));

  const demo = await newHuman({ display_name: "Test Demo", interests: [tag("hiking"), tag("coffee")], ...base });
  try {
    const sandbox = await placeUser(demo, true);
    track(sandbox.communityId);
    const [row] = await db
      .select({ owner: communities.sandbox_owner })
      .from(communities)
      .where(and(eq(communities.id, sandbox.communityId)));
    expect("demo users get a private sandbox, never a real group", sandbox.communityId !== first.communityId && row?.owner === demo);
  } finally {
    await db.delete(communities).where(eq(communities.sandbox_owner, demo));
    await db.delete(profiles).where(eq(profiles.id, demo));
  }
} finally {
  if (created.size) await db.delete(communities).where(inArray(communities.id, [...created]));
  await db.delete(profiles).where(inArray(profiles.id, [a, b]));
  await dispose();
}

finish("matching");
