import { Compass, LogOut, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { HostOrb } from "@/components/orb";
import { NotifyToggle } from "@/components/notify-toggle";

const link = "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink";

/** Top bar for signed-in pages outside a community. */
export function AppHeader() {
  return (
    <header className="flex items-center justify-between gap-2 px-5 py-5 sm:px-10">
      <Link href="/home" className="flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
        <HostOrb size={24} halo={false} still />
        Hostless
      </Link>
      <nav className="flex items-center gap-0.5" aria-label="Account">
        <NotifyToggle vapidKey={process.env.VAPID_PUBLIC_KEY ?? null} compact />
        <Link href="/home" className={link}>
          <UsersRound className="size-4" strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">My groups</span>
        </Link>
        <Link href="/groups" className={link}>
          <Compass className="size-4" strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">Browse</span>
        </Link>
        <Link href="/onboarding" className={link}>
          <UserRound className="size-4" strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">Profile</span>
        </Link>
        <form action={signOut}>
          <button type="submit" className={link}>
            <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </form>
      </nav>
    </header>
  );
}
