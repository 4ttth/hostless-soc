import { describe, expect, it } from "vitest";
import { flagState, rolloutBucket } from "./flags-core";

describe("feature flags", () => {
  it("defaults when nothing valid is stored", () => {
    expect(flagState("week_ahead", undefined)).toEqual({ enabled: true, percent: 100 });
    expect(flagState("week_ahead", "yes")).toEqual({ enabled: true, percent: 100 });
  });
  it("clamps percent and keeps explicit off", () => {
    expect(flagState("checkin", { enabled: false, percent: 250 })).toEqual({ enabled: false, percent: 100 });
    expect(flagState("checkin", { enabled: true, percent: -5 })).toEqual({ enabled: true, percent: 0 });
  });
  it("buckets are stable and spread", () => {
    expect(rolloutBucket("week_ahead:abc")).toBe(rolloutBucket("week_ahead:abc"));
    const buckets = new Set(Array.from({ length: 200 }, (_, i) => rolloutBucket(`f:${i}`)));
    expect(buckets.size).toBeGreaterThan(70);
    for (const b of buckets) expect(b).toBeGreaterThanOrEqual(0);
  });
});
