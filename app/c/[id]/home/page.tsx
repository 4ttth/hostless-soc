import { notFound } from "next/navigation";
import { SectionLabel } from "@/components/shared/states";
import { homeData, type WrapData } from "@/lib/energy/data";
import { dayChip } from "@/lib/time";
import { LivingOrb } from "./living-orb";
import { cn } from "@/lib/utils";
import { loadGroup } from "../group-data";
import { WaveList } from "./wave-list";
import { WrapStory } from "./wrap-story";

/** F10 Home: the living group orb (one dot per member, lit when around), the streak, the wrap. */
export default async function GroupHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await loadGroup(id);
  const h = await homeData(id, g.userId);
  if (!h) notFound();
  const active = new Set(h.activeIds);
  const motes = g.members.map((m) => ({ id: m.id, hue: active.has(m.id) ? (g.hues.get(m.id) ?? "var(--seam-strong)") : "var(--seam-strong)", you: m.id === g.userId }));
  const others = g.members
    .filter((m) => m.id !== g.userId && !m.isPersona)
    .map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl, hue: g.hues.get(m.id) ?? "var(--seam-strong)", active: active.has(m.id) }))
    .sort((a, b) => Number(b.active) - Number(a.active));

  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-10 sm:px-8">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-6">
        <section className="flex flex-col items-center gap-2 text-center" aria-labelledby="energy">
          <LivingOrb communityId={id} state={h.state} motes={motes} label={`${g.community.name} is ${h.label.toLowerCase()}`} names={Object.fromEntries(g.members.map((m) => [m.id, m.name]))} viewerId={g.userId} />
          <h2 id="energy" className="text-2xl font-semibold tracking-tight">{h.label}</h2>
          <p className="text-muted-foreground">{h.line}</p>
          <p className="tabular text-xs text-subtle-foreground">
            {active.size} of {g.members.length} around today
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="streak">
          <div className="flex items-baseline justify-between">
            <SectionLabel id="streak">Streak</SectionLabel>
            <span className="tabular text-sm font-semibold">{h.streak.count} {h.streak.count === 1 ? "week" : "weeks"}</span>
          </div>
          <ol className="mt-3 grid grid-cols-8 gap-1.5" aria-label="Last 8 weeks">
            {h.streak.cells.map((on, i) => (
              <li key={i} className={cn("h-7 rounded-lg", on ? "bg-primary" : "border border-dashed border-border-strong")} aria-label={`Week ${i + 1}: ${on ? "active" : "quiet"}`} />
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">
            {h.streak.paused ? "Paused, not lost. It picks up at your next meetup." : "A week counts when 3 or more check in at a meetup."}
          </p>
        </section>

        {h.wrap && <WrapStory groupName={g.community.name} data={h.wrap.data as WrapData} names={Object.fromEntries(g.members.map((m) => [m.id, m.name]))} />}

        {h.memories.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby="memories">
            <SectionLabel id="memories">Memories</SectionLabel>
            <ul className="rounded-2xl border border-border">
              {h.memories.map((w) => {
                const d = w.data as WrapData;
                return (
                  <li key={w.id} className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3 text-sm last:border-0">
                    <span className="font-semibold">Week of {dayChip(Date.parse(w.week_start))}</span>
                    <span className="min-w-0 truncate text-muted-foreground">{d.meetups.length ? d.meetups.join(" · ") : `${d.messages} messages`}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="flex flex-col gap-2">
          <SectionLabel>Say hi</SectionLabel>
          <WaveList communityId={id} people={others} />
        </section>
      </div>
    </main>
  );
}
