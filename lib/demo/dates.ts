// Dates for Mindcraft's seeded calendar (lib/demo/mindcraft.ts). Pure.
import { manilaAt, manilaWeekday } from "@/lib/time";

/**
 * Saturday 2 PM Manila. `weeks` = 0: the next Saturday at least 2 days away (so the meetup is
 * clearly upcoming, with time for its reminder); 1 the one after; -1 the one before.
 */
export function saturdayAt2(now: number, weeks: number): number {
  let days = (6 - manilaWeekday(now) + 7) % 7;
  if (days < 2) days += 7;
  return manilaAt(now + (days + 7 * weeks) * 86_400_000, 14);
}
