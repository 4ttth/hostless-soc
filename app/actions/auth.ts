"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { demoModeOn } from "@/lib/config";

export type AuthState = { error?: string } | undefined;

const credentials = z.object({
  email: z.email("Enter a valid email").max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

/**
 * "Try the demo": a real email-and-password account marked as demo (so it can sign in again from
 * the Home Screen app), then the normal onboarding, then the shared Mindcraft group.
 */
export async function startDemo() {
  if (!(await demoModeOn())) redirect(`/login?error=${encodeURIComponent("The demo is closed. Create an account to join.")}`);
  redirect("/login?demo=1");
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const auth = await getAuth();
  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (err) {
    // One generic message: don't reveal whether the email exists.
    if (err instanceof APIError) return { error: "Wrong email or password" };
    throw err;
  }
  redirect("/home");
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  // From "Try the demo": a demo account (only while demo mode is on; lib/auth.ts checks it again).
  const isDemo = form.get("demo") === "1" && (await demoModeOn());
  const auth = await getAuth();
  try {
    await auth.api.signUpEmail({
      body: { ...parsed.data, name: parsed.data.email.split("@")[0].slice(0, 40), isDemo },
      headers: await headers(),
    });
  } catch (err) {
    if (err instanceof APIError) {
      // Same answer whether or not the email exists, so sign-up can't be used to probe accounts.
      return { error: "Couldn't create that account. If you already have one, sign in instead." };
    }
    throw err;
  }
  redirect("/onboarding");
}

export async function signOut() {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
