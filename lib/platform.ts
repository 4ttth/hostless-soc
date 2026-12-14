import type { CommunityRoom } from "@/lib/live/room";

// The Cloudflare bindings the app runs on. Inside the Worker they come from `cloudflare:workers`;
// Node scripts and tests inject their own (a local or remote proxy) with setPlatform().

export type Platform = {
  DB: D1Database;
  MEDIA: R2Bucket;
  /** Live rooms (Durable Objects). Null in scripts: nobody is connected there. */
  rooms: DurableObjectNamespace<CommunityRoom> | null;
  /** Cloudflare Email Sending. Null in scripts (mail stays in the outbox preview). */
  email?: SendEmail | null;
};

let injected: Platform | null = null;

/** Scripts and tests only. */
export function setPlatform(platform: Platform | null) {
  injected = platform;
}

export async function platform(): Promise<Platform> {
  if (injected) return injected;
  // A variable specifier keeps bundlers for Node (tsx, vitest) from trying to resolve it.
  const specifier = "cloudflare:workers";
  const cf = (await import(/* @vite-ignore */ specifier)) as typeof import("cloudflare:workers");
  return {
    DB: cf.env.DB,
    MEDIA: cf.env.MEDIA,
    rooms: cf.exports.CommunityRoom as unknown as DurableObjectNamespace<CommunityRoom>,
    email: (cf.env as { SEND_EMAIL?: SendEmail }).SEND_EMAIL ?? null,
  };
}
