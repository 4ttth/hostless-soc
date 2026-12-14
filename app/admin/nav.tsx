"use client";

import { Bot, CalendarCheck, Database, Flag, Flame, ThumbsUp, FlaskConical, Gauge, History, Inbox, MessageSquareWarning, Settings, ShieldAlert, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Overview", Gauge],
  ["/admin/communities", "Communities", UsersRound],
  ["/admin/models", "Models & usage", Bot],
  ["/admin/safety", "Safety & requests", ShieldAlert],
  ["/admin/demo", "Demo", FlaskConical],
  ["/admin/spending", "Spending", Flame],
  ["/admin/reports", "Reports", MessageSquareWarning],
  ["/admin/meetups", "Meetups", CalendarCheck],
  ["/admin/outbox", "Outbox", Inbox],
  ["/admin/host-quality", "Host quality", ThumbsUp],
  ["/admin/features", "Features", Flag],
  ["/admin/settings", "Settings", Settings],
  ["/admin/db", "Database", Database],
  ["/admin/audit", "Audit log", History],
] as const;

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto md:flex-col md:overflow-visible" aria-label="Admin">
      {LINKS.map(([href, label, Icon]) => {
        const on = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
              on ? "bg-raised font-medium text-ink ring-1 ring-seam" : "text-ink-2 hover:text-ink"
            }`}
          >
            <Icon className="size-4" strokeWidth={1.75} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
