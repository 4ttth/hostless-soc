import { describe, expect, it } from "vitest";
import { decideSpend, hostStreak, isSpike, manilaDay, nextManilaMidnight, type SpendState } from "./budget-core";

const base: SpendState = { bucket: "host", globalKill: false, communityResting: false, communityUsed: 0, communityCap: 50_000, globalUsed: 0, globalBudget: 2_000_000, safetyUsed: 0 };

describe("decideSpend", () => {
  it("allows normal spend", () => expect(decideSpend(base, 1000)).toEqual({ ok: true }));
  it("checks kill before cap", () => expect(decideSpend({ ...base, globalKill: true, communityUsed: 60_000 }, 1)).toEqual({ ok: false, reason: "global_kill" }));
  it("caps a community", () => expect(decideSpend({ ...base, communityUsed: 49_900 }, 500)).toEqual({ ok: false, reason: "community_cap" }));
  it("stops at 80% globally", () => expect(decideSpend({ ...base, globalUsed: 1_600_000 }, 1)).toEqual({ ok: false, reason: "global_threshold" }));
  it("safety ignores the kill switch but has a reserve", () => {
    expect(decideSpend({ ...base, bucket: "safety", globalKill: true }, 1000)).toEqual({ ok: true });
    expect(decideSpend({ ...base, bucket: "safety", safetyUsed: 99_999 }, 10)).toEqual({ ok: false, reason: "safety_reserve" });
  });
});

describe("loop + spike", () => {
  it("counts consecutive host messages, ignoring system lines", () => {
    expect(hostStreak(["host", "host", "system", "host", "host", "host", "member", "host"])).toBe(5);
    expect(hostStreak(["member", "host"])).toBe(0);
  });
  it("detects spikes only when material", () => {
    expect(isSpike(100_000, 240_000, 2_000_000)).toBe(true);
    expect(isSpike(1_000, 0, 2_000_000)).toBe(false);
  });
  it("Manila day boundaries", () => {
    expect(manilaDay(Date.parse("2026-12-14T16:30:00Z"))).toBe("2026-12-15");
    expect(nextManilaMidnight(Date.parse("2026-12-14T16:30:00Z"))).toBe("2026-12-15T16:00:00.000Z");
  });
});
