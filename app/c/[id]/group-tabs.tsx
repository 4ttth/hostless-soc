"use client";

import { CalendarDays, Home, MessageCircle, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type Tab = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean };

/** Home · Chat · Week ahead · Members. Equal-width, icon + label, lime underline on the current one. */
export function GroupTabs({ communityId, home, weekAhead, memberCount }: { communityId: string; home: boolean; weekAhead: boolean; memberCount: number }) {
  const path = usePathname();
  const base = `/c/${communityId}`;
  const tabs: Tab[] = [
    ...(home ? [{ href: `${base}/home`, label: "Home", icon: Home, match: (p: string) => p === `${base}/home` }] : []),
    { href: base, label: "Chat", icon: MessageCircle, match: (p: string) => p === base },
    ...(weekAhead
      ? [{ href: `${base}/plans`, label: "Week ahead", icon: CalendarDays, match: (p: string) => p.startsWith(`${base}/plans`) }]
      : []),
    { href: `${base}/members`, label: "Members", icon: UsersRound, match: (p: string) => p === `${base}/members` },
  ];
  return (
    <nav aria-label="Group" className="flex shrink-0 border-b border-border px-1 sm:px-4">
      {tabs.map((t) => {
        const on = t.match(path);
        const Icon = t.icon;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs transition-colors sm:min-h-11 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-4 sm:text-sm",
              on ? "font-semibold text-foreground shadow-[inset_0_-2px_var(--primary)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            <span className="truncate">{t.label}</span>
            {t.label === "Members" && <span className="tabular hidden text-xs text-subtle-foreground sm:inline">{memberCount}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
