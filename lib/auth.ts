import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { anonymous } from "better-auth/plugins";
import { profiles } from "@/db/schema";
import { getDb, schema, type Db } from "@/lib/db";

// Sign-in for Hostless: email + password, and anonymous "Try the demo" sessions.
// Sessions live in D1 (session table) behind an HttpOnly cookie. Server actions call auth.api
// directly; there is no public /api/auth endpoint to attack.

function createAuth(db: Db) {
  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 72, autoSignIn: true },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // A short-lived signed cache of the session in a cookie, so most requests skip the D1 lookup.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    advanced: {
      cookiePrefix: "hostless",
      // UUIDs, like every other id in Hostless (profiles, photo tags and actions validate them).
      database: { generateId: () => crypto.randomUUID() },
    },
    plugins: [
      anonymous({ emailDomainName: "demo.hostless.invalid" }),
      // Must be last: lets server actions set the session cookie through next/headers.
      nextCookies(),
    ],
    databaseHooks: {
      user: {
        create: {
          // Every account gets a profile; onboarding fills it in.
          after: async (user) => {
            const guest = `Guest ${user.id.replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase()}`;
            await db.insert(profiles).values({ id: user.id, display_name: guest }).onConflictDoNothing();
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

const cache = new WeakMap<Db, Auth>();

export async function getAuth(): Promise<Auth> {
  const db = await getDb();
  let auth = cache.get(db);
  if (!auth) {
    auth = createAuth(db);
    cache.set(db, auth);
  }
  return auth;
}
