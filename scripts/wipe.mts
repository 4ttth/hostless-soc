// Stops the demo and clears community data: every community (with its media in R2), every simulated
// member, and every "Try the demo" account. Real email accounts and their profiles stay. Also turns
// demo mode off. Back up first: npx wrangler d1 export hostless-db --remote --output <file>.sql
// Run: npm run wipe -- --remote --yes     (without --remote it runs against the local dev database)
import { app_config, nowIso } from "../db/schema";
import { wipeAll } from "../lib/admin/wipe";
import { drainJobs } from "../lib/jobs/queue";
import { getDb } from "../lib/db";
import { connectScriptPlatform, isRemote } from "./lib/platform.mts";

if (!process.argv.includes("--yes")) {
  console.log("This deletes every community, simulated member and demo account. Re-run with --yes to proceed.");
  process.exit(1);
}
const { dispose } = await connectScriptPlatform();
try {
  const db = await getDb();
  const result = await wipeAll();
  // Scripts have no cron: run the queued media purge now.
  const purged = await drainJobs(50);
  await db
    .insert(app_config)
    .values({ key: "demo_mode", value: false, updated_at: nowIso() })
    .onConflictDoUpdate({ target: app_config.key, set: { value: false, updated_at: nowIso() } });
  console.log(`${isRemote ? "REMOTE" : "local"} wipe done:`, result, purged, "· demo mode off");
} finally {
  await dispose();
}
