"use client";

import { ArrowRight, LoaderCircle, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, signUp } from "@/app/actions/auth";

const field =
  "flex items-center gap-2.5 rounded-xl border border-seam bg-raised px-3.5 transition-colors focus-within:border-host-ink";

/** `demo`: reached from "Try the demo", so it opens on sign-up and the new account is a demo account. */
export function AuthForm({ demo = false }: { demo?: boolean }) {
  const [mode, setMode] = useState<"signin" | "signup">(demo ? "signup" : "signin");
  const [state, action, pending] = useActionState(mode === "signin" ? signIn : signUp, undefined);
  // Kept in state: React clears a form after its action runs, and a failed sign-in shouldn't lose the email.
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="flex flex-col gap-4">
      {demo && mode === "signup" && <input type="hidden" name="demo" value="1" />}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Email
        <span className={field}>
          <Mail className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-base font-normal focus:outline-none"
          />
        </span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Password
        <span className={field}>
          <Lock className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-base font-normal focus:outline-none"
          />
        </span>
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-guard-ink">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 flex items-center justify-center gap-2 rounded-full bg-host px-6 py-3 font-semibold text-on-host transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="size-4 animate-spin" strokeWidth={2} aria-hidden />
        ) : (
          <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
        )}
        {pending ? "Please wait…" : mode === "signin" ? "Sign in" : demo ? "Create demo account" : "Create account"}
      </button>
      {mode === "signup" && (
        <p className="text-center text-xs text-ink-3">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-ink">
            Terms and Conditions
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">
            Privacy Policy
          </Link>
          , including how we store your personal information and photos.
        </p>
      )}
      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline"
      >
        {mode === "signin" ? "New here? Create an account" : "Have an account? Sign in"}
      </button>
    </form>
  );
}
