import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "@/db/schema";
import { platform } from "@/lib/platform";

export type Db = DrizzleD1Database<typeof schema>;

const cache = new WeakMap<D1Database, Db>();

/**
 * The database. Server-only, with full access: member-facing code must go through lib/data/*,
 * which applies the membership and visibility rules (the old RLS policies).
 */
export async function getDb(): Promise<Db> {
  const { DB } = await platform();
  let db = cache.get(DB);
  if (!db) {
    db = drizzle(DB, { schema });
    cache.set(DB, db);
  }
  return db;
}

export { schema };
