import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { AttendeeStack } from "@/components/shared/attendee-stack";
import { DateTile } from "@/components/shared/date-tile";
import { FillMeter } from "@/components/shared/fill-meter";
import { EmptyState, SectionLabel } from "@/components/shared/states";
import { suggestionsFor, weekEvents } from "@/lib/plans/data";
import { dayAndTime } from "@/lib/time";
import { loadGroup } from "../group-data";
import { SuggestionCard } from "../suggestion-card";

/** F5 Week ahead: this week's meetups, then ideas collecting "I'm in". */
export default async function WeekAheadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await loadGroup(id);
  const [evs, ideas] = await Promise.all([weekEvents(id, g.userId), suggestionsFor(id, g.userId)]);
  const person = (uid: string) => {
    const m = g.members.find((x) => x.id === uid);
    return { id: uid, name: uid === g.userId ? "You" : (m?.name ?? "Member"), avatarUrl: m?.avatarUrl ?? null, hue: g.hues.get(uid) ?? "var(--seam-strong)" };
  };
  const viewer = person(g.userId);
  const upcoming = evs.filter((e) => e.status !== "done");
  const nextId = upcoming.find((e) => e.status === "scheduled")?.id;

  return (
    <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-10 sm:px-8">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-6">
        <section className="flex flex-col gap-3">
          <SectionLabel>This week</SectionLabel>
          {upcoming.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-5" strokeWidth={1.75} aria-hidden />} title="Nothing planned yet" body="Say “I'm in” to an idea below. At 3 people the host finds a time and a public place." />
          ) : (
            <ul className="flex flex-col gap-3">
              {upcoming.map((e) => {
                const going = e.rsvps.filter((r) => r.status === "going");
                const at = e.starts_at ? Date.parse(e.starts_at) : null;
                return (
                  <li key={e.id}>
                    <Link href={`/c/${id}/plans/${e.id}`} className="flex gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-border-strong">
                      {at ? <DateTile at={at} variant={e.id === nextId ? "next" : "default"} /> : <div className="size-12 rounded-xl bg-muted" aria-hidden />}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{e.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {at ? dayAndTime(at) : "Voting on a time"}
                          {e.venue_name ? ` · ${e.venue_name}` : ""}
                        </p>
                        {e.status === "scheduled" ? (
                          <div className="mt-2 flex flex-col gap-2">
                            <AttendeeStack people={going.map((r) => person(r.user_id))} size={22} openSlot={going.length < e.capacity} />
                            <FillMeter value={going.length} target={e.capacity} label={`${going.length} of ${e.capacity} going`} tone="neutral" />
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-primary-ink">Poll open in chat</p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className="flex flex-col gap-3">
          <SectionLabel>Ideas</SectionLabel>
          {ideas.length === 0 ? (
            <p className="text-sm text-muted-foreground">New ideas arrive every Monday morning, or when someone floats one in chat.</p>
          ) : (
            ideas.map((s) => <SuggestionCard key={s.id} viewer={viewer} s={{ id: s.id, title: s.title, day_label: s.day_label, source: s.source, status: s.status, mine: s.mine, event: s.event, inPeople: s.inIds.map(person) }} />)
          )}
        </section>
      </div>
    </main>
  );
}
