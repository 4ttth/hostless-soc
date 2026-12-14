import "server-only";
import { onEventChanged } from "@/lib/notify/meetup";
import { and, count, eq } from "drizzle-orm";
import { event_rsvps, events as eventsTable, memberships, polls } from "@/db/schema";
import { insertAction } from "@/lib/data/actions";
import { loadEventsDetailed } from "@/lib/data/community";
import { insertMessage } from "@/lib/data/messages";
import { setRsvp } from "@/lib/data/rsvp";
import { getDb } from "@/lib/db";
import { publishEvent, publishPoll } from "@/lib/live/publish";
import type { Venue } from "@/lib/venues/find";
import { assessEventRisk } from "@/lib/safety/heuristics";
import { decidePoll, EVENT_LENGTH_MS, nextScheduleStep, quorumFor } from "./decide";

// Deterministic event engine, run at the start of every host tick (no model call needed):
// polling → confirmed/cancelled, reminders, post-event follow-up. Each step is posted by the
// host and logged to agent_actions with its reason, like any other host decision.

type EventOption = { starts_at: string; venue: Venue | null };

const when = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  weekday: "long",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const SAFETY_TIPS =
  "Safety first: we meet inside the venue as a group, tell a friend where you'll be, and never send money to anyone for \"slots\" or deposits.";

export type LifecycleResult = { actions: number; invites: string[] };

export async function runEventLifecycle(communityId: string, runId: string, now = Date.now()): Promise<LifecycleResult> {
  const db = await getDb();
  const result: LifecycleResult = { actions: 0, invites: [] };

  const events = await loadEventsDetailed(communityId, { statuses: ["polling", "scheduled"] });

  async function post(body: string, eventId: string, tool: string, reason: string, extra: Record<string, unknown> = {}) {
    const msg = await insertMessage({ community_id: communityId, sender_type: "host", sender_id: null, body, event_id: eventId });
    await insertAction({
      run_id: runId,
      community_id: communityId,
      tool,
      reason,
      status: "executed",
      args: { event_id: eventId },
      result: { message_id: msg.id, ...extra },
    });
    result.actions++;
  }

  const setEvent = async (eventId: string, values: Partial<typeof eventsTable.$inferInsert>) => {
    await db.update(eventsTable).set(values).where(eq(eventsTable.id, eventId));
    await publishEvent(communityId, eventId);
  };

  for (const event of events) {
    if (event.status === "polling") {
      const poll = event.polls.find((p) => p.status === "open");
      if (!poll) continue;
      const counts = poll.options.map((_, i) => poll.poll_votes.filter((v) => v.option_index === i).length);
      const [{ n: members }] = await db.select({ n: count() }).from(memberships).where(eq(memberships.community_id, communityId));
      const decision = decidePoll(counts, now, poll.closes_at ? Date.parse(poll.closes_at) : null, quorumFor(members));
      if (decision.action === "wait") continue;

      await db.update(polls).set({ status: "closed" }).where(eq(polls.id, poll.id));
      await publishPoll(communityId, poll.id);

      if (decision.action === "cancel") {
        await setEvent(event.id, { status: "cancelled" });
        await onEventChanged(event.id, "cancelled");
        await post(
          `Not enough people could make "${event.title}" this time, so I'm calling it off. I'll suggest something that fits more schedules soon!`,
          event.id,
          "cancel_event",
          `Voting closed with only ${decision.topVotes} vote(s) for the top option, below the minimum of 3.`,
        );
        continue;
      }

      const option = (event.options as unknown as EventOption[])[decision.option];
      if (!option) continue;
      const startsAt = Date.parse(option.starts_at);
      const venue = option.venue;
      const [{ n: pastEvents }] = await db
        .select({ n: count() })
        .from(eventsTable)
        .where(and(eq(eventsTable.community_id, communityId), eq(eventsTable.status, "done")));
      const risk = assessEventRisk({
        venueType: venue ? "public" : "online",
        venueVerified: venue ? venue.verified : true,
        startsAt,
        isFirstMeetup: pastEvents === 0,
      });
      await setEvent(event.id, {
          status: "scheduled",
          confirmed_option: decision.option,
          starts_at: option.starts_at,
          ends_at: new Date(startsAt + EVENT_LENGTH_MS).toISOString(),
          venue_name: venue?.name ?? event.venue_name,
          venue_address: venue?.address ?? null,
          venue_maps_url: venue?.mapsUrl ?? null,
          venue_place_id: venue?.placeId ?? null,
          venue_verified: venue?.verified ?? false,
          risk_level: risk.level,
          risk_reasons: risk.reasons,
        });

      // Everyone who voted for the winning option agreed to it: RSVP them (the DB enforces capacity).
      const agreed = poll.poll_votes.filter((v) => v.option_index === decision.option).map((v) => v.user_id);
      for (const userId of agreed) await setRsvp(communityId, event.id, userId, "going");

      const where = venue ? ` at ${venue.name}` : "";
      await post(
        `It's official! 🎉 "${event.title}" is on for ${when.format(startsAt)}${where}. ` +
          `Everyone who voted for it is marked Going; tap the card to change your RSVP (max ${event.capacity}).\n\n${SAFETY_TIPS}`,
        event.id,
        "confirm_event",
        decision.why === "quorum"
          ? `${decision.votes} members agreed on the same option, which meets the quorum of 4.`
          : `Voting closed and the top option had ${decision.votes} votes (minimum 3).`,
        { option: decision.option },
      );
      result.invites.push(event.id);
      continue;
    }

    // Scheduled: reminder and follow-up.
    if (!event.starts_at) continue;
    const step = nextScheduleStep(
      now,
      Date.parse(event.starts_at),
      event.ends_at ? Date.parse(event.ends_at) : null,
      !!event.reminder_sent_at,
      !!event.followup_sent_at,
    );
    if (step === "remind") {
      await setEvent(event.id, { reminder_sent_at: new Date(now).toISOString() });
      const [{ n: going }] = await db
        .select({ n: count() })
        .from(event_rsvps)
        .where(and(eq(event_rsvps.event_id, event.id), eq(event_rsvps.status, "going")));
      await post(
        `Reminder: "${event.title}" is ${when.format(Date.parse(event.starts_at))}` +
          `${event.venue_name ? ` at ${event.venue_name}` : ""}. ${going} going so far. ${SAFETY_TIPS}`,
        event.id,
        "send_reminder",
        "The meetup starts within 24 hours, so members get one reminder.",
      );
    } else if (step === "follow_up") {
      await setEvent(event.id, { status: "done", followup_sent_at: new Date(now).toISOString() });
      await post(
        `Hope "${event.title}" was fun! 📸 Share your photos here. Anyone who chose "blur my face" is blurred automatically. What should we do next?`,
        event.id,
        "follow_up",
        "The meetup has ended, so the host checks in and invites photos and ideas for next time.",
      );
    }
  }
  return result;
}
