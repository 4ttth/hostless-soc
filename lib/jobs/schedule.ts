// Which scheduled jobs run on a given cron minute (pure; unit-tested). The Worker's cron fires
// every minute; each job declares its own cadence here, in Manila time (IMPLEMENTATION-PLAN §9.2).

import { manilaHour, manilaWeekday } from "@/lib/time";

export const JOB_NAMES = [
  "outbox", // F2 email sender, every minute
  "jobs", // H4 background jobs (R2 purge), every minute
  "host_heartbeat", // existing host ticks, every minute
  "checkin", // F9 codes at start time, every 2 min
  "spend_check", // F4 spike detector, every 5 min
  "icebreaker_post", // F7 daily post check and the host's roundup, hourly
  "energy", // F10 energy score, hourly
  "weekly_planner", // F5, Mondays 06:00
  "plan_maintenance", // F5 stale and unpopular ideas, hourly
  "suggestions", // private plan suggestions whose wait is over, every minute
  "weekly_wrap", // F10, Sundays 18:00
  "r2_orphan_sweep", // H4, nightly 03:00
] as const;

export type JobName = (typeof JOB_NAMES)[number];

export function dueJobs(scheduledTime: number): JobName[] {
  const minute = new Date(scheduledTime).getUTCMinutes(); // Manila is UTC+8: minutes match.
  const hour = manilaHour(scheduledTime);
  const weekday = manilaWeekday(scheduledTime); // 0 = Sunday
  const due: JobName[] = ["outbox", "jobs", "suggestions", "host_heartbeat"];
  if (minute % 2 === 0) due.push("checkin");
  if (minute % 5 === 0) due.push("spend_check");
  if (minute === 0) due.push("icebreaker_post", "energy", "plan_maintenance");
  if (minute === 0 && weekday === 1 && hour === 6) due.push("weekly_planner");
  if (minute === 0 && weekday === 0 && hour === 18) due.push("weekly_wrap");
  if (minute === 0 && hour === 3) due.push("r2_orphan_sweep");
  return due;
}
