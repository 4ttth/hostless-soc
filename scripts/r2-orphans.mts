// R2 orphan report (IMPLEMENTATION-PLAN H4): lists media no row points to.
// Run: npm run r2:orphans            (report only, local)
//      npm run r2:orphans -- --delete (also delete them)
//      add --remote for the deployed bucket.
import { deleteKeys, findOrphanKeys } from "../lib/media-purge";
import { drainJobs } from "../lib/jobs/queue";
import { connectScriptPlatform } from "./lib/platform.mts";

const { dispose } = await connectScriptPlatform();
try {
  // Finish any queued purges first, so the report shows what the queue can't fix.
  await drainJobs(50);
  const orphans = await findOrphanKeys();
  console.log(`${orphans.length} orphan R2 key(s)`);
  for (const k of orphans.slice(0, 50)) console.log("  ", k);
  if (orphans.length && process.argv.includes("--delete")) {
    const n = await deleteKeys(orphans);
    console.log(`deleted ${n}`);
  }
} finally {
  await dispose();
}
