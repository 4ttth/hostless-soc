import { Bell, LogOut, ShieldUser, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";

const headerLink = "flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink";

/** Account links: in the header on larger screens, in the host sheet on phones. */
export function AccountLinks({ compact = false }: { compact?: boolean }) {
  // In the header, screens under 1280px get icons only so the group name keeps its space.
  const label = compact ? "sr-only xl:not-sr-only" : undefined;
  return (
    <>
      <Link href="/home" className={headerLink}>
        <UsersRound className="size-4" strokeWidth={1.75} aria-hidden />
        <span className={label}>My groups</span>
      </Link>
      <Link href="/onboarding" className={headerLink}>
        <UserRound className="size-4" strokeWidth={1.75} aria-hidden />
        <span className={label}>Profile</span>
      </Link>
      <Link href="/settings/notifications" className={headerLink}>
        <Bell className="size-4" strokeWidth={1.75} aria-hidden />
        <span className={label}>Notifications</span>
      </Link>
      <Link href="/settings/account" className={headerLink}>
        <ShieldUser className="size-4" strokeWidth={1.75} aria-hidden />
        <span className={label}>Account</span>
      </Link>
      <form action={signOut}>
        <button type="submit" className={headerLink}>
          <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
          <span className={label}>Sign out</span>
        </button>
      </form>
    </>
  );
}

