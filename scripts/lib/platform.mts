// Gives Node scripts the same D1 + R2 bindings the Worker has.
//   default    → the local dev state (what `npm run dev` uses)
//   --remote   → the deployed database and bucket on Cloudflare (needs `wrangler login`)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import { setPlatform } from "../../lib/platform";

// Must match cloudflare.config.ts.
const D1_ID = "05da8100-0e38-4194-9696-3ecd513bb958";
const BUCKET = "hostless-media";

export const isRemote = process.argv.includes("--remote");

export async function connectScriptPlatform() {
  const dir = join(process.cwd(), ".cloudflare", "scripts");
  mkdirSync(dir, { recursive: true });
  const configPath = join(dir, "wrangler.json");
  writeFileSync(
    configPath,
    JSON.stringify({
      name: "hostless-scripts",
      compatibility_date: "2026-12-12",
      compatibility_flags: ["nodejs_compat"],
      d1_databases: [{ binding: "DB", database_name: "hostless-db", database_id: D1_ID, remote: isRemote }],
      r2_buckets: [{ binding: "MEDIA", bucket_name: BUCKET, remote: isRemote }],
    }),
  );
  const proxy = await getPlatformProxy<{ DB: D1Database; MEDIA: R2Bucket }>({
    configPath,
    envFiles: [],
    // HOSTLESS_STATE_DIR points scripts at another local state (the E2E database, see e2e/README.md).
    persist: { path: process.env.HOSTLESS_STATE_DIR ?? join(process.cwd(), ".cloudflare", "state", "v3") },
    remoteBindings: isRemote,
  });
  setPlatform({ DB: proxy.env.DB, MEDIA: proxy.env.MEDIA, rooms: null });
  console.log(isRemote ? "Using the REMOTE (deployed) database and bucket." : "Using the local dev database and bucket.");
  return { dispose: () => proxy.dispose() };
}
