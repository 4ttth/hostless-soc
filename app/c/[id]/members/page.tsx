import { UsersRound } from "lucide-react";
import { SectionLabel, EmptyState } from "@/components/shared/states";
import { RosterList, type RosterPerson } from "@/components/shared/roster-list";
import { reliability } from "@/lib/checkin/data";
import { loadGroup } from "../group-data";

/** The Members tab: everyone in the group, with one line about each. */
export default async function MembersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await loadGroup(id);
  const rel = await reliability(g.members.map((m) => m.id));
  const showedUp = (id: string) => {
    const r = rel.get(id);
    return r && r.going > 0 ? `Showed up to ${Math.min(r.here, r.going)} of ${r.going} meetups` : null;
  };
  const people: RosterPerson[] = g.members.map((m) => ({
    id: m.id,
    name: m.name,
    avatarUrl: m.avatarUrl,
    hue: g.hues.get(m.id)!,
    me: m.id === g.userId,
    context: m.isPersona ? "Simulated member" : [m.bio, showedUp(m.id)].filter(Boolean).join(" · ") || null,
  }));
  const humans = g.members.filter((m) => !m.isPersona).length;

  return (
    <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-10 sm:px-8">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3">
        <SectionLabel>
          Members · <span className="tabular">{g.members.length}</span>
        </SectionLabel>
        {people.length === 0 ? (
          <EmptyState icon={<UsersRound className="size-5" strokeWidth={1.75} aria-hidden />} title="It's just you for now" body="Invite a friend from the Group menu to get things started." />
        ) : (
          <RosterList people={people} />
        )}
        {humans < g.members.length && (
          <p className="mt-2 text-xs text-muted-foreground">
            Simulated members are AI personas that make the demo feel lived-in. They are always labeled.
          </p>
        )}
      </div>
    </main>
  );
}
