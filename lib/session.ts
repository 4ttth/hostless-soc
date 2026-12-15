import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { profiles } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

export type SessionUser = { id: string; isDemo: boolean };

/** The signed-in user, verified against the session store, or null. */
export async function currentUser(requestHeaders?: Headers): Promise<SessionUser | null> {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders ?? (await headers()) });
  if (!session) return null;
  // Demo = a "Try the demo" account, or a legacy anonymous demo session.
  return { id: session.user.id, isDemo: session.user.isAnonymous === true || session.user.isDemo === true };
}

/** Verified user, or a redirect to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}

/** Whether this user has finished onboarding (profile saved at least once). */
export async function isOnboarded(userId: string): Promise<boolean> {
  const db = await getDb();
  const [p] = await db.select({ onboarded: profiles.onboarded_at }).from(profiles).where(eq(profiles.id, userId));
  return Boolean(p?.onboarded);
}

/** Signed in AND finished onboarding; anyone else goes to /onboarding first (e.g. right after sign-up). */
export async function requireOnboardedUserId(): Promise<string> {
  const user = await requireUser();
  const db = await getDb();
  const [p] = await db.select({ onboarded: profiles.onboarded_at }).from(profiles).where(eq(profiles.id, user.id));
  if (!p?.onboarded) redirect("/onboarding");
  return user.id;
}
