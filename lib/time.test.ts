import { describe, expect, it } from "vitest";
import { dayChip, manilaAt, manilaDate, manilaWeekStart, minutesPhrase, namesPhrase, relativeDay, slotAt } from "./time";

// 2026-12-17 is a Thursday. 10:00 Manila = 02:00 UTC.
const thu10 = Date.parse("2026-12-17T02:00:00Z");

describe("time words", () => {
  it("relative days follow the Manila calendar, not UTC", () => {
    // 23:30 Manila Thursday vs 00:30 Manila Friday are "tomorrow" though 1 hour apart.
    const late = Date.parse("2026-12-17T15:30:00Z");
    const early = Date.parse("2026-12-17T16:30:00Z");
    expect(relativeDay(early, late)).toBe("tomorrow");
    expect(relativeDay(thu10, thu10)).toBe("today");
    expect(relativeDay(thu10 + 2 * 86_400_000, thu10)).toBe("in 2 days");
    expect(relativeDay(thu10 - 3 * 86_400_000, thu10)).toBe("3 days ago");
  });

  it("day chip reads like a person would say it", () => {
    expect(dayChip(thu10 + 2 * 86_400_000, thu10)).toBe("Saturday · in 2 days");
    expect(dayChip(thu10 + 6 * 3600_000, thu10)).toMatch(/^Today · 4:00\sPM$/);
  });

  it("week starts Monday 00:00 Manila", () => {
    expect(new Date(manilaWeekStart(thu10)).toISOString()).toBe("2026-12-13T16:00:00.000Z");
    expect(manilaDate(manilaWeekStart(thu10))).toBe("2026-12-14");
  });

  it("manilaAt builds wall-clock times", () => {
    expect(new Date(manilaAt(thu10, 16)).toISOString()).toBe("2026-12-17T08:00:00.000Z");
  });

  it("minutes phrase replaces live timers", () => {
    expect(minutesPhrase(thu10, thu10 + 5 * 60_000)).toBe("Started 5 min ago");
    expect(minutesPhrase(thu10, thu10 - 10 * 60_000)).toBe("Starts in 10 min");
  });

  it("names phrase", () => {
    expect(namesPhrase(["Ana"])).toBe("Ana");
    expect(namesPhrase(["Ana", "Paolo"])).toBe("Ana and Paolo");
    expect(namesPhrase(["Ana", "Paolo", "Mika"], 5)).toBe("Ana, Paolo and 3 others");
    expect(namesPhrase(["Ana", "Paolo"], 3)).toBe("Ana, Paolo and 1 other");
  });
});

describe("slotAt", () => {
  it("names the onboarding free-time tile for a Manila time", () => {
    // 2026-12-16 is a Wednesday, 2026-12-19 a Saturday (Manila, UTC+8).
    expect(slotAt(Date.parse("2026-12-16T09:00:00+08:00"))).toBe("weekday_mornings");
    expect(slotAt(Date.parse("2026-12-16T12:00:00+08:00"))).toBe("weekday_afternoons");
    expect(slotAt(Date.parse("2026-12-16T18:30:00+08:00"))).toBe("weekday_evenings");
    expect(slotAt(Date.parse("2026-12-19T16:59:00+08:00"))).toBe("weekend_afternoons");
    expect(slotAt(Date.parse("2026-12-20T17:00:00+08:00"))).toBe("weekend_evenings");
  });
});
