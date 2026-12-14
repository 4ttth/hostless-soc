import { describe, expect, it } from "vitest";
import { chooseCommunity, shouldAutoMute, withoutBlocked } from "./score";

describe("F3 blocked pairs are never matched", () => {
  it("skips the best group if it holds someone the seeker blocked", () => {
    const seeker = { city: "Angeles" as const, interests: ["film", "photography"] };
    const rows = [
      { id: "best", city: "Angeles", interests: ["film", "photography"], memberCount: 5 },
      { id: "other", city: "Angeles", interests: ["film", "coffee"], memberCount: 5 },
    ];
    expect(chooseCommunity(seeker, rows)).toBe("best");
    expect(chooseCommunity(seeker, withoutBlocked(rows, new Set(["best"])))).toBe("other");
  });
});

describe("F3 auto-mute", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const r = (id: string, daysAgo: number, status = "open") => ({ reporter_id: id, created_at: new Date(now - daysAgo * 86_400_000).toISOString(), status });
  it("needs 3 distinct reporters in 7 days", () => {
    expect(shouldAutoMute([r("a", 1), r("a", 2), r("b", 1)], now)).toBe(false);
    expect(shouldAutoMute([r("a", 1), r("b", 2), r("c", 3)], now)).toBe(true);
    expect(shouldAutoMute([r("a", 1), r("b", 2), r("c", 9)], now)).toBe(false);
    expect(shouldAutoMute([r("a", 1), r("b", 2), r("c", 3, "dismissed")], now)).toBe(false);
  });
});
