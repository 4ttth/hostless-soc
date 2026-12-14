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
const a = await newHuman({ display_name: "Test A", interests: ["hiking", "coffee", "photography", "cycling"], ...base });
const b = await newHuman({ display_name: "Test B", interests: ["hiking", "coffee", "running"], ...base });
const created = new Set<string>();

try {
  const first = await placeUser(a, false);
  created.add(first.communityId);
  expect("first user gets a new community", Boolean(first.communityId));

  const second = await placeUser(b, false);
  created.add(second.communityId);
  expect("second user joins the same community", second.communityId === first.communityId);

  const again = await placeUser(a, false);
  expect("placement is idempotent", again.communityId === first.communityId);

  const members = await db
    .select({ is_persona: profiles.is_persona, name: profiles.display_name })
    .from(memberships)
    .innerJoin(profiles, eq(profiles.id, memberships.user_id))
    .where(eq(memberships.community_id, first.communityId));
  const personas = members.filter((m) => m.is_persona).length;
  expect("group has 6 personas + 2 people", personas === 6 && members.length === 8, `${members.length} members`);
  expect("bad-actor persona is never auto-matched", !members.some((m) => m.name === "Kyle Mendoza"));

  const demo = await newHuman({ display_name: "Test Demo", interests: ["hiking", "coffee"], ...base });
  try {
    const sandbox = await placeUser(demo, true);
    created.add(sandbox.communityId);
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
