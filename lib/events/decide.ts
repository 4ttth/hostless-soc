// Pure rules for when the host locks in a meetup. Unit-tested in decide.test.ts.

export const QUORUM = 4; // confirm as soon as this many pick the same option
export const MIN_AT_DEADLINE = 3; // otherwise, at the deadline the top option needs this many

export type PollDecision =
  | { action: "wait" }
  | { action: "confirm"; option: number; votes: number; why: "quorum" | "deadline" }
  | { action: "cancel"; topVotes: number };

export function decidePoll(voteCounts: number[], now: number, closesAt: number | null): PollDecision {
  let best = -1;
  let bestVotes = 0;
  voteCounts.forEach((v, i) => {
    if (v > bestVotes) {
      best = i;
      bestVotes = v; // ties keep the earliest option
    }
  });
  if (bestVotes >= QUORUM) return { action: "confirm", option: best, votes: bestVotes, why: "quorum" };
  if (closesAt !== null && now >= closesAt) {
    return bestVotes >= MIN_AT_DEADLINE
      ? { action: "confirm", option: best, votes: bestVotes, why: "deadline" }
      : { action: "cancel", topVotes: bestVotes };
  }
  return { action: "wait" };
}

export const REMINDER_LEAD_MS = 24 * 3600_000;
export const EVENT_LENGTH_MS = 3 * 3600_000;

export type ScheduleStep = "remind" | "follow_up" | null;

export function nextScheduleStep(
  now: number,
  startsAt: number,
  endsAt: number | null,
  reminderSent: boolean,
  followUpSent: boolean,
): ScheduleStep {
  const end = endsAt ?? startsAt + EVENT_LENGTH_MS;
  if (now >= end) return followUpSent ? null : "follow_up";
  if (!reminderSent && now < startsAt && startsAt - now <= REMINDER_LEAD_MS) return "remind";
  return null;
}
