import { describe, expect, it } from "vitest";
import { manilaWeekday } from "@/lib/time";
import { saturdayAt2 } from "./dates";

const DAY = 86_400_000;
const manilaHour = (t: number) => new Date(t + 8 * 3600_000).getUTCHours();

describe("saturdayAt2", () => {
  // Mon 2026-12-14 .. Sun 2026-12-20, at 10:00 Manila (02:00 UTC).
  const days = Array.from({ length: 7 }, (_, i) => Date.parse("2026-12-14T02:00:00Z") + i * DAY);

  it("is always a Saturday at 2 PM Manila", () => {
    for (const now of days) {
      for (const weeks of [-1, 0, 1]) {
        const t = saturdayAt2(now, weeks);
        expect(manilaWeekday(t)).toBe(6);
        expect(manilaHour(t)).toBe(14);
      }
    }
  });

  it("puts the upcoming meetup at least 2 days ahead, and the past one before now", () => {
    for (const now of days) {
      expect(saturdayAt2(now, 0) - now).toBeGreaterThanOrEqual(2 * DAY - 4 * 3600_000);
      expect(saturdayAt2(now, 0) - now).toBeLessThan(9 * DAY);
      expect(saturdayAt2(now, -1)).toBeLessThan(now + 2 * DAY);
    }
  });
});
