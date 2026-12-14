import "server-only";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { admin_audit, user } from "@/db/schema";
import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";

// The admin console is unlisted and answers 404 to everyone else, so it can't be discovered by
// probing. Access is an allowlist of account emails in the ADMIN_EMAILS secret (comma-separated),
// checked on the server for every page and every action. Anonymous demo sessions never qualify.

export type Admin = { id: string; email: string };

export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** The signed-in admin, or null. */
export async function currentAdmin(): Promise<Admin | null> {
  const allowed = adminEmails();
  if (allowed.size === 0) return null;
  const session = await currentUser();
  if (!session || session.isDemo) return null;
  const db = await getDb();
  const [row] = await db.select({ email: user.email, isAnonymous: user.isAnonymous }).from(user).where(eq(user.id, session.id));
  if (!row || row.isAnonymous || !allowed.has(row.email.toLowerCase())) return null;
  return { id: session.id, email: row.email };
}

/** For admin pages and actions: the admin, or a plain 404. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) notFound();
  return admin;
}

/** Every change made from the console is recorded with who made it. */
export async function audit(admin: Admin, action: string, target: string | null, detail: Record<string, unknown> | null = null) {
  const db = await getDb();
  await db.insert(admin_audit).values({ admin_id: admin.id, admin_email: admin.email, action, target, detail });
}
