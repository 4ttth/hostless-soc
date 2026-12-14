import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { event_rsvps, events, nowIso, profiles } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { getDb } from "@/lib/db";
import { isEnabled } from "@/lib/flags";
import { formatters } from "@/lib/time";
import { buildIcs } from "./ics";
import { appUrl, cancelQueued, enqueueEmail, registerEmail } from "./outbox";
import { getPrefs, type PrefKey } from "./prefs";

// F2: meetup emails. Which mails a member should get is derived from event_rsvps (the one record
// of attendance), so syncMeetupEmails() is safe to call after any change: dedupe keys make it idempotent.

export const MEETUP_KINDS = ["meetup_confirmed", "meetup_day_before", "meetup_2h", "meetup_changed", "meetup_cancelled", "meetup_promoted", "time_to_leave"] as const;
type MeetupKind = (typeof MEETUP_KINDS)[number];

const PREF_FOR: Record<MeetupKind, PrefKey> = {
  meetup_confirmed: "email_confirmed",
  meetup_day_before: "email_day_before",
  meetup_2h: "email_2h",
  meetup_changed: "email_changes",
  meetup_cancelled: "email_changes",
  meetup_promoted: "email_changes",
  time_to_leave: "email_2h",
};

const key = (eventId: string, userId: string, kind: string, seq: number) => `meetup:${eventId}:${userId}:${kind}:${seq}`;

async function loadEvent(eventId: string) {
  const db = await getDb();
  const [e] = await db.select().from(events).where(eq(events.id, eventId));
  return e ?? null;
}

/** Queues confirmed + 24h + 2h mails for everyone going; cancels them for everyone who isn't. */
export async function syncMeetupEmails(eventId: string) {
  try {
    const e = await loadEvent(eventId);
    if (!e || e.status !== "scheduled" || !e.starts_at || !(await isEnabled("reminders", { communityId: e.community_id }))) return;
    const db = await getDb();
    const rsvps = await db.select({ user_id: event_rsvps.user_id, status: event_rsvps.status }).from(event_rsvps).where(eq(event_rsvps.event_id, eventId));
    const starts = Date.parse(e.starts_at);
    for (const r of rsvps) {
      if (r.status !== "going") {
        await cancelQueued(`meetup:${eventId}:${r.user_id}:`);
        continue;
      }
      const at = (ms: number) => new Date(Math.max(Date.now(), ms));
      await enqueueEmail({ kind: "meetup_confirmed", userId: r.user_id, payload: { eventId }, dedupeKey: key(eventId, r.user_id, "confirmed", e.ics_sequence) });
      if (starts - 24 * 3600_000 > Date.now()) await enqueueEmail({ kind: "meetup_day_before", userId: r.user_id, payload: { eventId }, dedupeKey: key(eventId, r.user_id, "day_before", e.ics_sequence), sendAfter: at(starts - 24 * 3600_000) });
      if (starts - 2 * 3600_000 > Date.now()) await enqueueEmail({ kind: "meetup_2h", userId: r.user_id, payload: { eventId }, dedupeKey: key(eventId, r.user_id, "2h", e.ics_sequence), sendAfter: at(starts - 2 * 3600_000) });
    }
  } catch (err) {
    console.error("syncMeetupEmails failed", eventId, err);
  }
}

/** F2: someone moved off the waitlist. */
export async function enqueuePromoted(eventId: string, userId: string) {
  try {
    const e = await loadEvent(eventId);
    if (!e || !(await isEnabled("reminders", { communityId: e.community_id }))) return;
    await enqueueEmail({ kind: "meetup_promoted", userId, payload: { eventId }, dedupeKey: key(eventId, userId, "promoted", e.ics_sequence) });
  } catch (err) {
    console.error("enqueuePromoted failed", eventId, err);
  }
}

/** Time, place or status changed: new SEQUENCE, old reminders dropped, a "changed"/"cancelled" mail. */
export async function onEventChanged(eventId: string, kind: "changed" | "cancelled") {
  try {
    const db = await getDb();
    const [e] = await db.update(events).set({ ics_sequence: sql`${events.ics_sequence} + 1` }).where(eq(events.id, eventId)).returning();
    if (!e) return;
    await cancelQueued(`meetup:${eventId}:`);
    const going = await db.select({ user_id: event_rsvps.user_id }).from(event_rsvps).where(and(eq(event_rsvps.event_id, eventId), inArray(event_rsvps.status, ["going", "waitlist"])));
    for (const g of going) {
      await enqueueEmail({ kind: kind === "cancelled" ? "meetup_cancelled" : "meetup_changed", userId: g.user_id, payload: { eventId }, dedupeKey: key(eventId, g.user_id, kind, e.ics_sequence) });
    }
    if (kind === "changed") await syncMeetupEmails(eventId);
  } catch (err) {
    console.error("onEventChanged failed", eventId, err);
  }
}

export async function icsFor(eventId: string) {
  const e = await loadEvent(eventId);
  if (!e?.starts_at) return null;
  return buildIcs({
    id: e.id,
    title: e.title,
    description: e.description,
    location: [e.venue_name, e.venue_address].filter(Boolean).join(", ") || null,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    sequence: e.ics_sequence,
    url: appUrl(`/c/${e.community_id}/plans/${e.id}`),
    cancelled: e.status === "cancelled",
  });
}

const HEADINGS: Record<MeetupKind, (title: string) => string> = {
  meetup_confirmed: (t) => `You're going: ${t}`,
  meetup_day_before: (t) => `Tomorrow: ${t}`,
  meetup_2h: (t) => `In 2 hours: ${t}`,
  meetup_changed: (t) => `Updated: ${t}`,
  meetup_cancelled: (t) => `Called off: ${t}`,
  meetup_promoted: (t) => `A spot opened: you're in for ${t}`,
  time_to_leave: (t) => `Time to leave for ${t}`,
};

for (const kind of MEETUP_KINDS) {
  registerEmail(kind, async (payload, { userId }) => {
    const eventId = String(payload.eventId ?? "");
    const e = await loadEvent(eventId);
    if (!e || !userId || !e.starts_at) return null;
    const prefs = await getPrefs(userId);
    if (!prefs[PREF_FOR[kind]]) return null;
    if (kind !== "meetup_cancelled" && e.status !== "scheduled") return null;
    const when = `${formatters.dateLong.format(new Date(e.starts_at))} · ${formatters.time.format(new Date(e.starts_at))}`;
    const ics = await icsFor(eventId);
    const db = await getDb();
    const [p] = await db.select({ name: profiles.display_name }).from(profiles).where(eq(profiles.id, userId));
    await track("email_queued_render", { kind }, { userId, communityId: e.community_id });
    return {
      subject: HEADINGS[kind](e.title),
      heading: HEADINGS[kind](e.title),
      intro: kind === "meetup_cancelled" ? `Sorry ${p?.name ?? ""}, this meetup won't happen. The host will suggest another soon.` : `Hi ${p?.name ?? "there"}, here are the details.`,
      facts: [
        { label: "When", value: when },
        { label: "Where", value: e.venue_name ?? "To be decided" },
      ],
      primary: { label: "Open in Hostless", url: appUrl(`/c/${e.community_id}/plans/${e.id}`) },
      secondary: kind === "meetup_cancelled" ? undefined : { label: "Can't make it, free my spot", url: appUrl(`/cant/${e.id}?t=${prefs.unsub_token}`) },
      footerSafety: true,
      unsubscribeUrl: appUrl(`/unsubscribe/${prefs.unsub_token}`),
      attachments: ics ? [{ filename: "meetup.ics", type: "text/calendar", content: ics }] : undefined,
    };
  });
}

registerEmail("group_ready", async (p) => ({
  subject: `A group near you is ready: ${String(p.name ?? "")}`,
  heading: "A group that fits you is ready",
  intro: `${String(p.name ?? "A group")} just reached enough people to start meeting up. Want in?`,
  primary: { label: "Join the group", url: String(p.url ?? appUrl("/home")) },
  footerSafety: true,
}));

export const markedAt = nowIso;
