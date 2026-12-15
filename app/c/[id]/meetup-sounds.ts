"use client";

import { useEffect, useRef } from "react";
import { play } from "@/lib/sound/engine";
import type { EventData } from "./card-data";

// Meetup sounds that come from the event itself rather than a chat message: the time or place
// changing, and "2 hours to go" for someone who's going (that one isn't posted in the chat).
// Confirmations, reminders and cancellations arrive as host messages and sound in the chat.

const TWO_HOURS = 2 * 3600_000;

export function useMeetupSounds(event: EventData | null, mine: string | undefined) {
  const prev = useRef<{ status: string; starts_at: string | null; venue: string | null } | null>(null);
  useEffect(() => {
    if (!event) return;
    const p = prev.current;
    prev.current = { status: event.status, starts_at: event.starts_at, venue: event.venue_name };
    if (!p) return; // first load: nothing changed
    if (p.status === "scheduled" && event.status === "scheduled" && (p.starts_at !== event.starts_at || p.venue !== event.venue_name))
      play("notif-changed", { gapMs: 1500, lateMs: 2000 });
  }, [event]);

  const id = event?.id;
  const startsAt = event?.starts_at;
  const scheduled = event?.status === "scheduled";
  useEffect(() => {
    if (!id || !startsAt || !scheduled || mine !== "going") return;
    const wait = Date.parse(startsAt) - TWO_HOURS - Date.now();
    if (wait <= 0 || wait > 24 * 3600_000) return; // only while this page is open across the mark
    const key = `hostless:sound-2h:${id}`;
    const t = setTimeout(() => {
      if (localStorage.getItem(key)) return; // once per meetup, even with several cards open
      localStorage.setItem(key, "1");
      play("notif-2h", { gapMs: 1500, lateMs: 2000 });
    }, wait);
    return () => clearTimeout(t);
  }, [id, startsAt, scheduled, mine]);
}
