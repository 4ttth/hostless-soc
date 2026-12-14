import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { AppHeader } from "@/components/app-header";
import { GroupCard } from "@/components/group-card";
import { profiles } from "@/db/schema";
import { getDb } from "@/lib/db";
import { browseGroups } from "@/lib/groups/data";
import { requireOnboardedUserId } from "@/lib/session";
import { CITIES } from "@/lib/taxonomy";
import { JoinButton } from "./join-button";

export default async function BrowseGroups({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userId = await requireOnboardedUserId();
  const sp = await searchParams;
  const db = await getDb();
  const [me] = await db.select({ city: profiles.city }).from(profiles).where(eq(profiles.id, userId));
  const city = typeof sp.city === "string" ? sp.city : (me?.city ?? "");
  const q = typeof sp.q === "string" ? sp.q.slice(0, 40) : "";
  const groups = await browseGroups(userId, { city: city === "all" ? undefined : city, q });
  const field = "rounded-full border border-seam bg-raised px-4 py-2 text-sm focus:border-host-ink focus:outline-none";

  return (
    <main className="flex flex-1 flex-col">
      <AppHeader />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 pb-24 sm:px-10">
        <div className="flex flex-col gap-1 pt-2">
          <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Browse groups</h1>
          <p className="text-ink-2">Public groups let you in right away. For private ones, the group&apos;s AI host reviews your request.</p>
        </div>

        <form className="flex flex-wrap items-center gap-2" role="search">
          <label className="sr-only" htmlFor="q">Search groups</label>
          <span className={`${field} flex min-w-0 flex-1 items-center gap-2`}>
            <Search className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
            <input id="q" name="q" defaultValue={q} placeholder="Search by name or interest" maxLength={40} className="min-w-0 flex-1 bg-transparent focus:outline-none" />
          </span>
          <label className="sr-only" htmlFor="city">City</label>
          <select id="city" name="city" defaultValue={city || "all"} className={field}>
            <option value="all">All cities</option>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button type="submit" className="rounded-full bg-host px-5 py-2 text-sm font-semibold text-on-host">
            Search
          </button>
        </form>

        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-seam-strong px-6 py-14 text-center">
            <p className="text-ink-2">No groups here yet{city && city !== "all" ? ` in ${city}` : ""}. Start one and your AI host will help it grow.</p>
            <Link href="/groups/new" className="flex items-center gap-2 rounded-full bg-host px-5 py-2.5 text-sm font-semibold text-on-host">
              <Plus className="size-4" strokeWidth={2} aria-hidden /> Start a group
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((g, i) => (
              <li key={g.id} className="enter" style={{ animationDelay: `${Math.min(i, 12) * 50}ms` }}>
                <GroupCard
                  group={g}
                  footer={<JoinButton communityId={g.id} visibility={g.visibility} requested={g.requested} full={g.full} />}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
