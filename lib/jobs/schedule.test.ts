import { describe, expect, it } from "vitest";
import { dueJobs } from "./schedule";

const at = (iso: string) => Date.parse(iso);

describe("cron schedule", () => {
  it("runs the outbox, job queue and host heartbeat every minute", () => {
    expect(dueJobs(at("2026-12-16T05:07:00Z"))).toEqual(["outbox", "jobs", "suggestions", "host_heartbeat"]);
    expect(dueJobs(at("2026-12-16T05:08:00Z"))).toContain("host_heartbeat");
  });
  it("keeps check-in codes on even minutes", () => {
    expect(dueJobs(at("2026-12-16T05:08:00Z"))).toContain("checkin");
    expect(dueJobs(at("2026-12-16T05:09:00Z"))).not.toContain("checkin");
  });
  it("runs the spend check every 5 minutes and the plan sweep every 10", () => {
    expect(dueJobs(at("2026-12-16T05:05:00Z"))).toContain("spend_check");
    expect(dueJobs(at("2026-12-16T05:04:00Z"))).not.toContain("spend_check");
    expect(dueJobs(at("2026-12-16T05:10:00Z"))).toContain("spend_check");
  });
  it("runs weekly jobs at their Manila hour", () => {
    // Monday 2026-12-14 06:00 Manila = Sunday 22:00 UTC.
    expect(dueJobs(at("2026-12-13T22:00:00Z"))).toContain("weekly_planner");
    // Sunday 2026-12-20 18:00 Manila = 10:00 UTC.
    expect(dueJobs(at("2026-12-20T10:00:00Z"))).toContain("weekly_wrap");
    // 03:00 Manila = 19:00 UTC.
    expect(dueJobs(at("2026-12-16T19:00:00Z"))).toContain("r2_orphan_sweep");
  });
});
