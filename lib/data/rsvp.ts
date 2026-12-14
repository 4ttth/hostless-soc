import "server-only";
import { enqueuePromoted, syncMeetupEmails } from "@/lib/notify/meetup";
import { publishEvent } from "@/lib/live/publish";
import { platform } from "@/lib/platform";

// Event capacity + waitlist (were the enforce_event_capacity / promote_waitlist triggers).
// "going" becomes "waitlist" when the event is full; when someone stops going, the earliest
// waitlisted member moves up. The statements run as one D1 batch, which is a transaction, so
// concurrent RSVPs can't overbook.

export type RsvpChoice = "going" | "maybe" | "not_going";

const GOING = `insert into event_rsvps (event_id, user_id, status, updated_at)
  values (?1, ?2,
    case when (select count(*) from event_rsvps r where r.event_id = ?1 and r.status = 'going' and r.user_id <> ?2)
              >= (select capacity from events where id = ?1)
         then 'waitlist' else 'going' end,
    ?3)
  on conflict (event_id, user_id) do update set
    status = case when event_rsvps.status = 'going' then 'going' else excluded.status end,
    updated_at = case when event_rsvps.status = 'going' then event_rsvps.updated_at else excluded.updated_at end`;

const OTHER = `insert into event_rsvps (event_id, user_id, status, updated_at) values (?1, ?2, ?3, ?4)
  on conflict (event_id, user_id) do update set status = excluded.status, updated_at = excluded.updated_at`;

// Fill an open seat from the waitlist (no-op when the event is full or nobody is waiting).
// F9: two or more no-shows (said Going, never checked in at a meetup where others did) move a
// member behind everyone else waiting. It's never shown to anyone.
const PROMOTE = `update event_rsvps set status = 'going', updated_at = ?2
  where rowid = (
      select w.rowid from event_rsvps w where w.event_id = ?1 and w.status = 'waitlist'
      order by (
        select count(*) from event_rsvps p join events e on e.id = p.event_id
        where p.user_id = w.user_id and p.status = 'going' and e.status = 'done'
          and exists (select 1 from checkins c where c.event_id = e.id and c.status = 'here')
          and not exists (select 1 from checkins c where c.event_id = e.id and c.user_id = w.user_id)
      ) >= 2 asc, w.updated_at asc
      limit 1)
    and (select count(*) from event_rsvps where event_id = ?1 and status = 'going') < (select capacity from events where id = ?1)
  returning user_id`;

const STATUS = `select status from event_rsvps where event_id = ?1 and user_id = ?2`;

export async function setRsvp(communityId: string, eventId: string, userId: string, choice: RsvpChoice): Promise<string> {
  const { DB } = await platform();
  const now = new Date().toISOString();
  const results = await DB.batch<{ status: string; user_id: string }>([
    choice === "going" ? DB.prepare(GOING).bind(eventId, userId, now) : DB.prepare(OTHER).bind(eventId, userId, choice, now),
    DB.prepare(PROMOTE).bind(eventId, now),
    DB.prepare(STATUS).bind(eventId, userId),
  ]);
  await publishEvent(communityId, eventId);
  // F2: reminders follow attendance (also covers waitlist promotions done by PROMOTE above).
  await syncMeetupEmails(eventId);
  const promoted = results[1].results[0]?.user_id;
  if (promoted) await enqueuePromoted(eventId, promoted);
  return results[2].results[0]?.status ?? choice;
}

/** Undo a first-time answer: remove it (not "can't go"), and let the waitlist move up. */
export async function clearRsvp(communityId: string, eventId: string, userId: string): Promise<void> {
  const { DB } = await platform();
  const now = new Date().toISOString();
  const results = await DB.batch<{ user_id: string }>([
    DB.prepare("delete from event_rsvps where event_id = ?1 and user_id = ?2").bind(eventId, userId),
    DB.prepare(PROMOTE).bind(eventId, now),
  ]);
  await publishEvent(communityId, eventId);
  await syncMeetupEmails(eventId);
  const promoted = results[1].results[0]?.user_id;
  if (promoted) await enqueuePromoted(eventId, promoted);
}
