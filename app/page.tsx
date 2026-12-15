import { ArrowRight, LogIn } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startDemo } from "@/app/actions/auth";
import { HostOrb } from "@/components/orb";
import { OrbShowcase } from "@/components/orb-showcase";
import { demoModeOn } from "@/lib/config";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Landing({ searchParams }: PageProps<"/">) {
  // Signed in already: skip the pitch (/home sends anyone mid-onboarding on to /onboarding).
  if (await currentUser()) redirect("/home");
  const demo = await demoModeOn();
  const { deleted } = await searchParams;
  return (
    <main className="flex flex-1 flex-col">
      {deleted === "1" && (
        <p role="status" className="mx-5 mt-4 rounded-xl border border-seam bg-raised px-4 py-3 text-sm sm:mx-10">
          Your account and personal data have been deleted.
        </p>
      )}
      <header className="flex items-center justify-between px-5 py-5 sm:px-10">
        <p className="flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
          <HostOrb size={24} halo={false} still />
          Hostless
        </p>
        <Link href="/login" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink">
          <LogIn className="size-4" strokeWidth={1.75} aria-hidden /> Sign in
        </Link>
      </header>

      <OrbShowcase size={320}>
        <h1 className="mt-12 max-w-[21ch] text-[2.375rem] leading-[1.06] font-semibold tracking-[-0.035em] text-balance sm:text-[3.25rem]">
          Communities run by an AI host, safe to meet in person.
        </h1>
        <p className="mt-4 max-w-[56ch] text-lg text-ink-2">
          Tell us what you&apos;re into and where you live. We place you in a small local group, and an AI host
          welcomes everyone, gets people talking, plans meetups, and keeps scams out.
        </p>

        <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          {demo && (
          <form action={startDemo} className="w-full sm:w-auto">
            <button
              type="submit"
              className="group flex w-full items-center justify-center gap-2 rounded-full bg-host px-6 py-3.5 font-semibold text-on-host transition-transform duration-300 ease-(--ease-flow) hover:scale-[1.03] active:scale-[0.98]"
            >
              Try the demo
              <ArrowRight className="size-4 transition-transform duration-300 ease-(--ease-flow) group-hover:translate-x-0.5" strokeWidth={2} aria-hidden />
            </button>
          </form>
          )}
          <Link
            href="/login"
            className="w-full rounded-full border border-seam px-6 py-3.5 font-medium transition-colors hover:border-seam-strong sm:w-auto"
          >
            Sign in or create an account
          </Link>
        </div>
        {demo && (
          <p className="mt-4 text-sm text-ink-3">The demo uses simulated members and seed data only. No real personal data.</p>
        )}
      </OrbShowcase>
      <footer className="flex justify-center gap-4 px-5 py-6 text-sm text-ink-3">
        <Link href="/terms" className="hover:text-ink">Terms and Conditions</Link>
        <Link href="/privacy" className="hover:text-ink">Privacy Policy</Link>
      </footer>
    </main>
  );
}
