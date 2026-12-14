import { Bell, LogOut, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";

const headerLink = "flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink";

/** Account links: in the header on larger screens, in the host sheet on phones. */
export function AccountLinks() {
  return (
    <>
      <Link href="/home" className={headerLink}>
        <UsersRound className="size-4" strokeWidth={1.75} aria-hidden />
        My groups
      </Link>
      <Link href="/onboarding" className={headerLink}>
        <UserRound className="size-4" strokeWidth={1.75} aria-hidden />
        Profile
      </Link>
      <Link href="/settings/notifications" className={headerLink}>
        <Bell className="size-4" strokeWidth={1.75} aria-hidden />
        Notifications
      </Link>
      <form action={signOut}>
        <button type="submit" className={headerLink}>
          <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
          Sign out
        </button>
      </form>
    </>
  );
}

