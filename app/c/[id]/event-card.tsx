"use client";

import {
  BadgeCheck,
  CalendarCheck,
  CalendarDays,
  CalendarX,
  CircleCheck,
  CircleHelp,
  CircleX,
  ExternalLink,
  Image as ImageIcon,
  MapPin,
  ShieldAlert,
  Users,
  Vote,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { fetchEvent, rsvp as sendRsvp } from "@/app/actions/chat";
import { RemindRow } from "./remind-row";
import { safeMapsUrl } from "@/lib/venues/checks";
import { usePreloadedCards, type EventData, type EventRsvp } from "./card-data";
import { useLiveEvents } from "./live";
import { useMeetupSounds } from "./meetup-sounds";
import { play } from "@/lib/sound/engine";

type EventRow = EventData;
type Rsvp = EventRsvp;

const when = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  weekday: "long",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const CHOICES = [
  { status: "going", label: "Going", icon: CircleCheck },
  { status: "maybe", label: "Maybe", icon: CircleHelp },
  { status: "not_going", label: "Can't go", icon: CircleX },
] as const;

export function EventCard({ eventId, viewerId }: { eventId: string; viewerId: string }) {
  const pre = usePreloadedCards().events?.[eventId];
  const [event, setEvent] = useState<EventRow | null>(pre?.event ?? null);
  const [rsvps, setRsvps] = useState<Rsvp[]>(pre?.rsvps ?? []);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await fetchEvent(eventId);
    if (!data) return;
    setEvent(data.event);
    setRsvps(data.rsvps);
  }, [eventId]);

  useEffect(() => {
    if (pre) return;
    let cancelled = false;
    fetchEvent(eventId).then((data) => {
      if (cancelled || !data) return;
      setEvent(data.event);
      setRsvps(data.rsvps);
    });
    return () => {
      cancelled = true;
    };
  }, [pre, eventId]);
  // RSVPs, confirmation and the invite image arrive live; after a reconnect, reload once.
  useLiveEvents((event) => {
    if ((event.type === "event" && event.eventId === eventId) || event.type === "resync") void load();
  });

  const mine = rsvps.find((r) => r.user_id === viewerId)?.status;
  useMeetupSounds(event, mine);

  if (!event) return <div className="mt-3 h-48 animate-pulse rounded-2xl border border-seam" />;

  const going = rsvps.filter((r) => r.status === "going").length;
  const waitlist = rsvps.filter((r) => r.status === "waitlist").length;
  const open = event.status === "scheduled";
  const maps = safeMapsUrl(event.venue_maps_url);

  async function rsvp(status: string) {
    setError(null);
    if (status === "going" && mine !== "going") play("rsvp");
    // The server checks membership and applies capacity (it may answer "waitlist").
    const res = await sendRsvp(eventId, status);
    if (!res.status) setError("RSVP not saved. Try again.");
    void load();
  }

  const verifiedBy = event.venue_verified
    ? event.venue_place_id?.startsWith("osm:")
      ? "Verified on OpenStreetMap"
      : "Found online"
    : "Unverified venue";

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-seam">
      <div className="relative aspect-[3/1] w-full border-b border-seam bg-raised">
        {event.invite_image_path ? (
          <Image
            src={event.invite_image_path}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 640px"
            className="object-cover motion-safe:animate-[fadein_900ms_ease-out]"
            unoptimized
          />
        ) : (
          <p className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-ink-3">
            <ImageIcon className="size-4" strokeWidth={1.75} aria-hidden /> Invite on its way
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4">
        <p className="text-[1.0625rem] font-semibold tracking-tight">{event.title}</p>
        <dl className="flex flex-col gap-1.5 text-sm">
          {event.starts_at && (
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">When</dt>
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
              <dd>{when.format(new Date(event.starts_at))}</dd>
            </div>
          )}
          {event.venue_name && (
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">Where</dt>
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden />
              <dd className="min-w-0">
                {event.venue_name}
                {event.venue_address && <span className="text-ink-2"> · {event.venue_address}</span>}
                <span
                  className={`mt-1 flex items-center gap-1.5 text-xs ${event.venue_verified ? "text-ok-ink" : "text-ink-3"}`}
                >
                  {event.venue_verified ? (
                    <BadgeCheck className="size-3.5" strokeWidth={1.75} aria-hidden />
                  ) : (
                    <CircleHelp className="size-3.5" strokeWidth={1.75} aria-hidden />
                  )}
                  {verifiedBy}
                  {maps && (
                    <a
                      href={maps}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 inline-flex items-center gap-1 text-ink-2 underline decoration-seam-strong underline-offset-4 hover:text-ink"
                    >
                      Map <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden />
                    </a>
                  )}
                </span>
              </dd>
            </div>
          )}
          {event.risk_level !== "none" && event.risk_reasons.length > 0 && (
            <div className="flex items-start gap-2.5 text-guard-ink">
              <dt className="sr-only">Safety notes</dt>
              <ShieldAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
              <dd>{event.risk_reasons.join(" · ")}</dd>
            </div>
          )}
        </dl>

        {open ? (
          <>
            <div className="flex flex-wrap gap-2">
              {CHOICES.map((c) => {
                const on = mine === c.status || (c.status === "going" && mine === "waitlist");
                const Icon = c.icon;
                return (
                  <button
                    key={c.status}
                    type="button"
                    aria-pressed={on}
                    onClick={() => rsvp(c.status)}
                    className={`flex flex-1 basis-[6.5rem] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-sm transition-colors ${
                      on ? "border-host bg-host font-semibold text-on-host" : "border-seam hover:border-seam-strong"
                    }`}
                  >
                    <Icon className="size-4" strokeWidth={1.75} aria-hidden />
                    {c.label}
                  </button>
                );
              })}
            </div>
            <p className="flex items-center gap-2 text-xs text-ink-3">
              <Users className="size-3.5" strokeWidth={1.75} aria-hidden />
              <span>
                <span className="tabular">
                  {going}/{event.capacity}
                </span>{" "}
                going
                {waitlist ? (
                  <>
                    {" · "}
                    <span className="tabular">{waitlist}</span> waitlisted
                  </>
                ) : null}
              </span>
              {mine === "waitlist" && <span>· you&apos;re on the waitlist and move up if a spot opens</span>}
            </p>
            {mine === "going" && event.status === "scheduled" && <RemindRow eventId={eventId} />}
          </>
        ) : (
          <p className="flex items-center gap-2 text-xs text-ink-3">
            {event.status === "done" ? (
              <>
                <CalendarCheck className="size-3.5" strokeWidth={1.75} aria-hidden /> This meetup has ended
              </>
            ) : event.status === "cancelled" ? (
              <>
                <CalendarX className="size-3.5" strokeWidth={1.75} aria-hidden /> This meetup was called off
              </>
            ) : (
              <>
                <Vote className="size-3.5" strokeWidth={1.75} aria-hidden /> Voting on a time
              </>
            )}
          </p>
        )}
        {error && <p className="text-xs text-guard-ink">{error}</p>}
      </div>
    </div>
  );
}
