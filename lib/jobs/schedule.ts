// Which scheduled jobs run on a given cron minute (pure; unit-tested). The Worker's cron fires
// every minute; each job declares its own cadence here, in Manila time (IMPLEMENTATION-PLAN §9.2).

import { manilaHour, manilaWeekday } from "@/lib/time";

export const JOB_NAMES = [
  "outbox", // F2 email sender, every minute
  "jobs", // H4 background jobs (R2 purge), every minute
  "host_heartbeat", // existing host ticks, every 2 min
  "checkin", // F9 codes at start time, every 2 min
  "spend_check", // F4 spike detector, every 5 min
  "plan_lifecycle", // F5 sweep, every 10 min
  "icebreaker_post", // F7 daily post check, hourly
  "energy", // F10 energy score, hourly
  "meetup_feedback", // F9 next-day 09:00 private card, hourly check
  "weekly_planner", // F5, Mondays 06:00
  "icebreaker_batch", // F7, Mondays 05:00
  "weekly_wrap", // F10, Sundays 18:00
  "r2_orphan_sweep", // H4, nightly 03:00
] as const;

export type JobName = (typeof JOB_NAMES)[number];

export function dueJobs(scheduledTime: number): JobName[] {
  const minute = new Date(scheduledTime).getUTCMinutes(); // Manila is UTC+8: minutes match.
  const hour = manilaHour(scheduledTime);
  const weekday = manilaWeekday(scheduledTime); // 0 = Sunday
  const due: JobName[] = ["outbox", "jobs"];
  if (minute % 2 === 0) due.push("host_heartbeat", "checkin");
  if (minute % 5 === 0) due.push("spend_check");
  if (minute % 10 === 0) due.push("plan_lifecycle");
  if (minute === 0) due.push("icebreaker_post", "energy", "meetup_feedback");
  if (minute === 0 && weekday === 1 && hour === 6) due.push("weekly_planner");
  if (minute === 0 && weekday === 1 && hour === 5) due.push("icebreaker_batch");
  if (minute === 0 && weekday === 0 && hour === 18) due.push("weekly_wrap");
  if (minute === 0 && hour === 3) due.push("r2_orphan_sweep");
  return due;
}
