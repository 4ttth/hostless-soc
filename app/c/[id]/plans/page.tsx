import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { AttendeeStack } from "@/components/shared/attendee-stack";
import { DateTile } from "@/components/shared/date-tile";
import { FillMeter } from "@/components/shared/fill-meter";
import { EmptyState, SectionLabel } from "@/components/shared/states";
import { openDecision } from "@/lib/plans/core";
import { suggestionsFor, weekEvents } from "@/lib/plans/data";
import { dayAndTime, TIME_ZONE } from "@/lib/time";
import { loadGroup } from "../group-data";
import { SuggestionCard } from "../suggestion-card";
import { SuggestPlanButton } from "../suggest-sheet";
import { WeekDecision } from "./week-decision";

const currentTime = () => Date.now();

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
  const visible = ideas.filter((s) => s.status !== "dismissed");
  const now = visible.filter((s) => !s.later);
  const later = visible.filter((s) => s.later);
  const chip = new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, month: "short", day: "numeric" });
  const upcoming = evs.filter((e) => e.status !== "done");
  const nextId = upcoming.find((e) => e.status === "scheduled")?.id;
  const decision = openDecision(upcoming, ideas, g.userId, currentTime());

  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-6 sm:px-8">
      <div className="mx-auto flex min-h-full w-full max-w-[680px] flex-col gap-6">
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
          <div className="flex items-center justify-between gap-3">
            <SectionLabel>Ideas</SectionLabel>
            {g.canSuggest && <SuggestPlanButton communityId={id} />}
          </div>
          {now.length === 0 ? (
            <p className="text-sm text-muted-foreground">New ideas arrive every Monday morning, or when someone floats one.</p>
          ) : (
            now.map((s) => <SuggestionCard key={s.id} viewer={viewer} s={{ id: s.id, title: s.title, day_label: s.day_label, source: s.source, status: s.status, mine: s.mine, event: s.event, inPeople: s.inIds.map(person) }} />)
          )}
        </section>
        {later.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby="coming-up">
            <SectionLabel id="coming-up">Coming up</SectionLabel>
            <ul className="rounded-2xl border border-dashed border-border">
              {later.map((s) => (
                <li key={s.id} className="flex items-center gap-3 border-b border-dashed border-border px-4 py-3 last:border-0">
                  <DateTile at={Date.parse(s.week_start)} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{s.title}</p>
                    <p className="text-sm text-muted-foreground">Idea for that week · opens {chip.format(Date.parse(s.week_start))}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        {decision ? (
          <div className="mt-auto">
          <WeekDecision
            key={decision.id}
            decision={decision}
            context={decision.kind === "event" ? dayAndTime(Date.parse(decision.startsAt)) : (decision.dayLabel ?? "Idea for this week")}
          />
          </div>
        ) : (
          <div className="pb-10" />
        )}
      </div>
    </main>
  );
}
