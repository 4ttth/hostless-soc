// The end-to-end test world (e2e/README.md), on its own local database (.cloudflare/e2e).
//   tsx scripts/e2e-world.mts migrate              apply migrations/*.sql
//   tsx scripts/e2e-world.mts setup                wipe and seed people + groups, print ids as JSON
//   tsx scripts/e2e-world.mts fixture <name> [json] run one scenario fixture, print its JSON result
// Never point this at the dev or production database: it deletes every row.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { account, communities, community_memory, memberships, nowIso, profiles, user } from "../db/schema";
import { getDb } from "../lib/db";
import { platform } from "../lib/platform";
import { connectScriptPlatform } from "./lib/platform.mts";
import { FIXTURES } from "./e2e/fixtures.mts";
import { E2E_PASSWORD, PEOPLE, GROUPS, type World } from "./e2e/world-data.mts";

if (!process.env.HOSTLESS_STATE_DIR?.includes("e2e")) {
  console.error("Refusing to run: set HOSTLESS_STATE_DIR to the e2e state (.cloudflare/e2e/v3).");
  process.exit(2);
}
process.env.MODELS_MODE = "mock";

const [command, name, rawArgs] = process.argv.slice(2);
const { dispose } = await connectScriptPlatform();

async function migrate() {
  const { DB } = await platform();
  await DB.prepare("create table if not exists d1_migrations (id integer primary key autoincrement, name text unique, applied_at text not null default current_timestamp)").run();
  const applied = new Set((await DB.prepare("select name from d1_migrations").all<{ name: string }>()).results.map((r) => r.name));
  const dir = join(process.cwd(), "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(dir, file), "utf8");
    const statements = sql
      .split("--> statement-breakpoint")
      .flatMap((chunk) => chunk.split(/;\s*$/m))
      .map((s) => s.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n").trim())
      .filter(Boolean);
    await DB.batch([...statements.map((s) => DB.prepare(s)), DB.prepare("insert into d1_migrations (name) values (?1)").bind(file)]);
    console.error(`migrated ${file}`);
  }
}

async function wipe() {
  const { DB } = await platform();
  const tables = (
    await DB.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_cf_%' and name <> 'd1_migrations'").all<{ name: string }>()
  ).results.map((r) => r.name);
  await DB.batch([DB.prepare("PRAGMA defer_foreign_keys = on"), ...tables.map((t) => DB.prepare(`delete from "${t}"`))]);
}

async function setup(): Promise<World> {
  await wipe();
  const db = await getDb();
  const hash = await hashPassword(E2E_PASSWORD);
  const now = new Date();
  const people: World["people"] = {};
  for (const p of PEOPLE) {
    const id = crypto.randomUUID();
    await db.insert(user).values({ id, name: p.name, email: p.email, emailVerified: true, createdAt: now, updatedAt: now });
    await db.insert(account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash, createdAt: now, updatedAt: now });
    await db.insert(profiles).values({
      id,
      display_name: p.name,
      city: "Angeles",
      interests: p.interests,
      availability: ["weekend_mornings", "weekend_afternoons"],
      bio: p.bio,
      onboarded_at: nowIso(),
    });
    people[p.key] = { id, email: p.email, name: p.name };
  }
  const groups: World["groups"] = {};
  for (const g of GROUPS) {
    const [row] = await db
      .insert(communities)
      .values({ name: g.name, city: "Angeles", interests: g.interests, description: g.description, simulation_enabled: false })
      .returning({ id: communities.id });
    await db.insert(community_memory).values({ community_id: row.id });
    await db.insert(memberships).values(
      g.members.map((key, i) => ({
        community_id: row.id,
        user_id: people[key].id,
        joined_at: new Date(Date.now() - (g.members.length - i) * 86_400_000).toISOString(),
        welcomed_at: nowIso(),
        role: i === 0 ? ("owner" as const) : ("member" as const),
      })),
    );
    groups[g.key] = { id: row.id, name: g.name };
  }
  // app_config was wiped, so demo mode is off: no simulated chatter in tests.
  return { people, groups };
}

try {
  if (command === "migrate") {
    await migrate();
  } else if (command === "setup") {
    await migrate();
    console.log(JSON.stringify(await setup()));
  } else if (command === "fixture") {
    const fixture = FIXTURES[name];
    if (!fixture) throw new Error(`unknown fixture ${name}`);
    console.log(JSON.stringify((await fixture(rawArgs ? JSON.parse(rawArgs) : {})) ?? {}));
  } else {
    throw new Error("usage: e2e-world.mts migrate | setup | fixture <name> [json]");
  }
} finally {
  await dispose();
}
