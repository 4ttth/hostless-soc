import { ShieldAlert, Sparkles, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HostOrb } from "@/components/orb";
import { INVITE_CODE_PATTERN, INVITE_COOKIE } from "@/constants/invites";
import { demoModeOn } from "@/lib/config";
import { peekInvite } from "@/lib/groups/forming";
import { appUrl } from "@/lib/notify/outbox";
import { currentUser } from "@/lib/session";
import { mediaUrl } from "@/lib/storage";
import { AuthForm } from "./auth-form";
import { LoginScene } from "./scene";

export async function generateMetadata({ searchParams }: PageProps<"/login">): Promise<Metadata> {
  const { invite: code } = await searchParams;
  const invite = typeof code === "string" && INVITE_CODE_PATTERN.test(code) ? await peekInvite(code) : null;
  if (!invite) return {};
  const title = `Join ${invite.groupName} on Hostless`;
  const description = "You're invited to a small group that meets up in person, run by an AI host.";
  const images = invite.bannerPath ? [appUrl(mediaUrl(invite.bannerPath))] : undefined;
  return { title, description, openGraph: { title, description, images }, twitter: { card: "summary_large_image", title, description, images } };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await currentUser()) redirect("/home");
  const { error, demo: demoParam } = await searchParams;
  const demo = demoParam === "1" && (await demoModeOn());
  const code = (await cookies()).get(INVITE_COOKIE)?.value;
  const invite = code && INVITE_CODE_PATTERN.test(code) ? await peekInvite(code) : null;
  return (
    <main className="relative flex min-h-app flex-1 flex-col">
      <LoginScene />
      <header className="px-5 pt-5 sm:px-10">
        <Link href="/" className="inline-flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
          <HostOrb size={24} halo={false} still />
          Hostless
        </Link>
      </header>
      <div className="flex flex-1 items-end px-5 pt-[36vh] pb-10 sm:px-10 lg:items-center lg:pt-6">
        <div className="enter w-full lg:ml-auto lg:w-[min(30rem,45vw)] lg:pr-16">
          <div className="flex flex-col gap-6 rounded-[1.75rem] border border-seam/70 bg-ground/70 p-6 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.45)] backdrop-blur-xl sm:p-8">
            <div className="flex flex-col gap-2">
              <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">Meet people near you, safely</h1>
              <p className="text-ink-2">Sign in, or create an account and your AI host will get to know you next.</p>
            </div>
            {invite && (
              <p className="flex items-start gap-2 rounded-xl border border-host/40 bg-host/10 px-3.5 py-2.5 text-sm">
                <UsersRound className="mt-0.5 size-4 shrink-0 text-host-ink" strokeWidth={1.75} aria-hidden />
                <span>
                  You&apos;re invited to <strong className="font-semibold">{invite.groupName}</strong>. Create an account or sign in, and you&apos;ll join right after setting up your profile.
                </span>
              </p>
            )}
            {demo && (
              <p className="flex items-start gap-2 rounded-xl border border-host/40 bg-host/10 px-3.5 py-2.5 text-sm">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-host-ink" strokeWidth={1.75} aria-hidden />
                <span>
                  <strong className="font-semibold">Demo account.</strong> Use any email you&apos;ll remember and a password of 8+
                  characters. After setting up your profile you&apos;ll join <strong className="font-semibold">Mindcraft</strong> with
                  everyone here.
                </span>
              </p>
            )}
            {typeof error === "string" && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-guard/40 px-3.5 py-2.5 text-sm text-guard-ink">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                {error}
              </p>
            )}
            <AuthForm demo={demo} />
          </div>
        </div>
      </div>
    </main>
  );
}
