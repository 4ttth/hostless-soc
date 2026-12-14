import { LogOut, MapPin, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { HostOrb } from "@/components/orb";
import { UUID } from "@/lib/authz";
import { loadCommunityPage } from "@/lib/data/member";
import { requireOnboardedUserId } from "@/lib/session";
import { demoModeOn } from "@/lib/config";
import { roleIn } from "@/lib/groups/data";
import { GroupMenu } from "./group-menu";
import { NotifyToggle } from "@/components/notify-toggle";
import { assignHues } from "@/lib/ui/hue";
import { CommunityIntro } from "./banner";
import { Chat, type ChatMember } from "./chat";
import { DemoControls } from "./demo-controls";
import { HostPanel, LiveBadge, MobileHostButton, type PanelMember } from "./host-panel";
import { HostPulseProvider } from "./host-pulse";
import { LiveProvider } from "./live";

export default async function CommunityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const userId = await requireOnboardedUserId();

  // Non-members get a 404 (the data layer returns nothing for them).
  const page = await loadCommunityPage(userId, id);
  if (!page) notFound();
  const { community, messages, actions } = page;
  const [demo, role] = await Promise.all([demoModeOn(), roleIn(userId, id)]);

  const members: ChatMember[] = page.members
    .map((m) => ({
      id: m.id,
      name: m.display_name,
      avatarUrl: m.avatar_url,
      bio: m.bio,
      isPersona: m.is_persona,
    }))
    .sort((a, b) => Number(b.id === userId) - Number(a.id === userId) || a.name.localeCompare(b.name));

  const memberIds = members.map((m) => m.id);
  const hues = assignHues(memberIds);
  const panelMembers: PanelMember[] = members.map((m) => ({ ...m, hue: hues.get(m.id)!, you: m.id === userId }));
  const headerLink =
    "flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink";
  const account = (
    <>
      <Link href="/home" className={headerLink}>
        <UsersRound className="size-4" strokeWidth={1.75} aria-hidden />
        My groups
      </Link>
      <Link href="/onboarding" className={headerLink}>
        <UserRound className="size-4" strokeWidth={1.75} aria-hidden />
        Profile
      </Link>
      <form action={signOut}>
        <button type="submit" className={headerLink}>
          <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
          Sign out
        </button>
      </form>
    </>
  );

  return (
    <LiveProvider communityId={community.id}>
    <HostPulseProvider communityId={community.id} initialActions={actions} memberIds={memberIds}>
      <div className="flex h-dvh flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-seam px-4 sm:px-6">
          <Link href="/" aria-label="Hostless home" className="shrink-0">
            <HostOrb size={24} halo={false} still />
          </Link>
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 className="truncate text-[1.0625rem] font-semibold tracking-tight">{community.name}</h1>
            <p className="hidden min-w-0 items-center gap-1.5 truncate text-sm text-ink-3 md:flex">
              <MapPin className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
              <span className="truncate">
                {community.city} · {community.interests.join(" · ")}
              </span>
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <LiveBadge />
            <NotifyToggle vapidKey={process.env.VAPID_PUBLIC_KEY ?? null} compact />
            {role && !community.sandbox_owner && (
              <GroupMenu
                communityId={community.id}
                role={role}
                name={community.name}
                description={community.description}
                visibility={community.visibility}
              />
            )}
            {/* On phones these live in the host sheet, with their labels. */}
            <div className="hidden items-center gap-1 sm:flex">{account}</div>
          </div>
        </header>
        <MobileHostButton members={panelMembers} footer={account} />

        <div className="flex min-h-0 flex-1">
          <Chat
            communityId={community.id}
            simulate={demo && community.simulation_enabled}
            intro={<CommunityIntro communityId={community.id} description={community.description} />}
            dock={
              demo && community.sandbox_owner === userId ? (
                <DemoControls
                  communityId={community.id}
                  simulationEnabled={community.simulation_enabled}
                  viewerId={userId}
                  members={members.map((m) => ({ id: m.id, name: m.name }))}
                />
              ) : undefined
            }
            viewerId={userId}
            members={members}
            initialMessages={messages}
          />
          <HostPanel members={panelMembers} />
        </div>
      </div>
    </HostPulseProvider>
    </LiveProvider>
  );
}
