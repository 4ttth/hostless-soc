import { ArrowLeft, CalendarPlus, MapPin, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AttendeeStack } from "@/components/shared/attendee-stack";
import { DateTile } from "@/components/shared/date-tile";
import { FillMeter } from "@/components/shared/fill-meter";
import { UUID } from "@/lib/authz";
import { eventDetail } from "@/lib/plans/data";
import { dayAndTime } from "@/lib/time";
import { loadGroup } from "../../group-data";
import { PollCard } from "../../poll-card";
import { CheckinPanel } from "./checkin-panel";
import { PlanDock } from "./plan-dock";
import { TripSheet } from "./trip-sheet";

/** RSVPs stay open until 3 hours after the start. */
function stillOpen(at: number) {
  return at > Date.now() - 3 * 3600_000;
}

/** F5 plan page: one meetup, who's going, your trip, and (F9) check-in on the day. */
export default async function PlanPage({ params }: { params: Promise<{ id: string; eventId: string }> }) {
  const { id, eventId } = await params;
  if (!UUID.test(eventId)) notFound();
  const g = await loadGroup(id);
  const e = await eventDetail(id, eventId, g.userId);
  if (!e) notFound();
  const person = (uid: string) => {
    const m = g.members.find((x) => x.id === uid);
    return { id: uid, name: uid === g.userId ? "You" : (m?.name ?? "Member"), avatarUrl: m?.avatarUrl ?? null, hue: g.hues.get(uid) ?? "var(--seam-strong)" };
  };
  const going = e.rsvps.filter((r) => r.status === "going");
  const mine = e.rsvps.find((r) => r.user_id === g.userId)?.status ?? null;
  const at = e.starts_at ? Date.parse(e.starts_at) : null;
  const friend = going.map((r) => g.members.find((m) => m.id === r.user_id)).find((m) => m && m.id !== g.userId) ?? null;
  const when = at ? dayAndTime(at) : "Time not set yet";

  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-4 sm:px-8">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-5">
        <Link href={`/c/${id}/plans`} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Week ahead
        </Link>
        <header className="flex gap-4">
          {at && <DateTile at={at} variant="next" />}
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{e.title}</h2>
            <p className="text-muted-foreground">{when}</p>
          </div>
        </header>
        {e.venue_name && (
          <p className="flex items-start gap-2 text-sm">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span>
              {e.venue_name}
              {e.venue_maps_url && (
                <>
                  {" · "}
                  <a href={e.venue_maps_url} target="_blank" rel="noreferrer" className="text-primary-ink underline-offset-4 hover:underline">
                    Map
                  </a>
                </>
              )}
              {!e.venue_verified && <span className="block text-xs text-attention">Venue not verified yet</span>}
            </span>
          </p>
        )}
        {e.description && <p className="text-sm">{e.description}</p>}
        <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
          <AttendeeStack people={going.map((r) => person(r.user_id))} openSlot={going.length < e.capacity} />
          <FillMeter value={going.length} target={e.capacity} label={`${going.length} of ${e.capacity} going`} />
        </section>
        {e.status === "polling" && e.pollId && (
          <section aria-labelledby="poll-title">
            <h3 id="poll-title" className="text-sm font-semibold">Vote for a time and place</h3>
            <PollCard pollId={e.pollId} viewerId={g.userId} />
          </section>
        )}
        {e.status === "scheduled" && at && <CheckinPanel eventId={e.id} startsAt={e.starts_at!} endsAt={e.ends_at} going={mine === "going"} />}
        {e.status === "scheduled" && mine === "going" && at && (
          <div className="flex flex-col gap-2">
            <TripSheet eventId={e.id} startsAt={e.starts_at!} friend={friend ? { id: friend.id, name: friend.name } : null} saved={e.trip ? { mode: e.trip.mode, leave_at: e.trip.leave_at } : null} />
            <a href={`/api/ics/${e.id}`} className="flex min-h-11 items-center justify-center gap-1.5 text-sm text-primary-ink underline-offset-4 hover:underline">
              <CalendarPlus className="size-4" aria-hidden /> Add to calendar
            </a>
          </div>
        )}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-private" aria-hidden /> Meet in public · Tell a friend where you&apos;re going
        </p>
        {e.status === "scheduled" && at && stillOpen(at) ? (
          <PlanDock eventId={e.id} title={e.title} context={`${when}${e.venue_name ? ` · ${e.venue_name}` : ""}`} mine={mine} />
        ) : (
          <div className="pb-10" />
        )}
      </div>
    </main>
  );
}
