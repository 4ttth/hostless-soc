import { AppGate } from "@/components/app-gate";
import { INVITE_CODE_PATTERN, INVITE_COOKIE } from "@/constants/invites";
import { Compass, Plus } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { findMyCommunity } from "@/app/actions/profile";
import { AppHeader } from "@/components/app-header";
import { GroupCard } from "@/components/group-card";
import { profiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { listMyGroups, listMyInvites, listMyRequests } from "@/lib/groups/data";
import { requireUserId } from "@/lib/session";
import { FindButton } from "./find-button";
import { InviteRow, RequestRow } from "./rows";

export default async function HomePage() {
  const userId = await requireUserId();
  const db = await getDb();
  const [profile] = await db
    .select({ display_name: profiles.display_name, city: profiles.city, onboarded_at: profiles.onboarded_at })
    .from(profiles)
    .where(eq(profiles.id, userId));
  if (!profile?.onboarded_at) redirect("/onboarding");
  // F1: someone opened an invite link before signing in.
  const pendingInvite = (await cookies()).get(INVITE_COOKIE)?.value;
  if (pendingInvite && INVITE_CODE_PATTERN.test(pendingInvite)) redirect(`/i/${pendingInvite}`);

  const [groups, invites, requests] = await Promise.all([listMyGroups(userId), listMyInvites(userId), listMyRequests(userId)]);
  const button = "flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-transform duration-300 ease-(--ease-flow) hover:scale-[1.03] active:scale-[0.98]";

  return (
    <main className="flex flex-1 flex-col">
      <AppGate vapidKey={process.env.VAPID_PUBLIC_KEY ?? null} />
      <AppHeader />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-5 pb-24 sm:px-10">
        {groups.length === 0 ? (
          <form action={findMyCommunity} className="flex flex-col items-center gap-6 pt-6 text-center">
            <FindButton name={profile.display_name} city={profile.city ?? "your city"} />
          </form>
        ) : (
          <div className="flex flex-col gap-1 pt-2">
            <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Hi, {profile.display_name}</h1>
            <p className="text-ink-2">Your groups, and what their hosts are up to.</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Link href="/groups/new" className={`${button} bg-host text-on-host`}>
            <Plus className="size-4" strokeWidth={2} aria-hidden /> Start a group
          </Link>
          <Link href="/groups" className={`${button} border border-seam hover:border-seam-strong`}>
            <Compass className="size-4" strokeWidth={1.75} aria-hidden /> Browse groups
          </Link>
        </div>

        {invites.length > 0 && (
          <section className="flex flex-col gap-3" aria-labelledby="invites-h">
            <h2 id="invites-h" className="font-semibold">Invites</h2>
            <ul className="flex flex-col gap-2">
              {invites.map((i) => (
                <InviteRow key={i.id} invite={i} />
              ))}
            </ul>
          </section>
        )}

        {groups.length > 0 && (
          <section className="flex flex-col gap-3" aria-labelledby="groups-h">
            <h2 id="groups-h" className="font-semibold">Your groups</h2>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groups.map((g, i) => (
                <li key={g.id} className="enter" style={{ animationDelay: `${i * 60}ms` }}>
                  <Link href={`/c/${g.id}`} className="block h-full rounded-2xl">
                    <GroupCard
                      group={g}
                      badge={
                        g.role === "owner" ? (
                          <span className="rounded-full bg-ground/85 px-2.5 py-1 text-xs font-medium backdrop-blur">Owner</span>
                        ) : undefined
                      }
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {requests.length > 0 && (
          <section className="flex flex-col gap-3" aria-labelledby="requests-h">
            <h2 id="requests-h" className="font-semibold">Requests to join</h2>
            <ul className="flex flex-col gap-2">
              {requests.map((r) => (
                <RequestRow key={r.id} request={r} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
