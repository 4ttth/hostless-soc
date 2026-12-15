import { MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppGate } from "@/components/app-gate";
import { NotifyToggle } from "@/components/notify-toggle";
import { HostOrb } from "@/components/orb";
import { AccountLinks } from "./account-links";
import { GroupMenu } from "./group-menu";
import { loadGroup } from "./group-data";
import { GroupTabs } from "./group-tabs";
import { LiveBadge } from "./host-panel";
import { HostPulseProvider } from "./host-pulse";
import { LiveProvider } from "./live";
import { LiveRefresh } from "./live-refresh";
import { HostRestingBadge } from "@/components/shared/host-resting";

/** The group shell: header, tabs, and the live connection shared by every tab. */
export default async function GroupLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await loadGroup(id);
  const { community } = g;

  return (
    <LiveProvider communityId={community.id}>
      <HostPulseProvider communityId={community.id} initialActions={g.actions} memberIds={g.members.map((m) => m.id)}>
        <LiveRefresh />
        <AppGate vapidKey={process.env.VAPID_PUBLIC_KEY ?? null} />
        <div className="app-shell flex h-app flex-col">
          <header className="flex h-16 shrink-0 items-center gap-3 border-b border-seam px-4 sm:px-6">
            <Link href="/home" aria-label="My groups" className="shrink-0">
              <HostOrb size={24} halo={false} still />
            </Link>
            <div className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-3">
              <h1 className="truncate text-[1.0625rem] font-semibold tracking-tight">{community.name}</h1>
              <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-ink-3 sm:text-sm">
                <MapPin className="hidden size-3.5 shrink-0 md:block" strokeWidth={1.75} aria-hidden />
                <span className="truncate">
                  {community.city} · {community.interests.join(" · ")}
                </span>
              </p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              {community.host_state === "resting" ? <HostRestingBadge /> : <LiveBadge />}
              <NotifyToggle vapidKey={process.env.VAPID_PUBLIC_KEY ?? null} compact />
              {g.role && !community.sandbox_owner && (
                <GroupMenu
                  communityId={community.id}
                  role={g.role}
                  name={community.name}
                  description={community.description}
                  visibility={community.visibility}
                />
              )}
              <div className="hidden items-center gap-1 sm:flex">
                <AccountLinks compact />
              </div>
            </div>
          </header>
          <GroupTabs communityId={community.id} home={g.tabs.home} weekAhead={g.tabs.weekAhead} memberCount={g.members.length} />
          {children}
        </div>
      </HostPulseProvider>
    </LiveProvider>
  );
}
