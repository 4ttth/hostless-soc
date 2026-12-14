import { describe, expect, it } from "vitest";
import { decidePoll, nextScheduleStep } from "./decide";

const H = 3600_000;
const now = Date.parse("2026-10-30T10:00:00Z");

describe("decidePoll", () => {
  it("confirms as soon as 4 people agree", () => {
    expect(decidePoll([1, 4, 2], now, now + H)).toEqual({ action: "confirm", option: 1, votes: 4, why: "quorum" });
  });
  it("waits while voting is open and no quorum", () => {
    expect(decidePoll([3, 2], now, now + H)).toEqual({ action: "wait" });
  });
  it("at the deadline, confirms a top option with at least 3 votes", () => {
    expect(decidePoll([1, 3, 0], now, now - 1)).toEqual({ action: "confirm", option: 1, votes: 3, why: "deadline" });
  });
  it("at the deadline, cancels when too few can make it", () => {
    expect(decidePoll([2, 1], now, now - 1)).toEqual({ action: "cancel", topVotes: 2 });
    expect(decidePoll([0, 0], now, now - 1)).toEqual({ action: "cancel", topVotes: 0 });
  });
  it("breaks ties toward the earlier option", () => {
    expect(decidePoll([4, 4], now, null)).toMatchObject({ action: "confirm", option: 0 });
  });
});

describe("nextScheduleStep", () => {
  it("reminds within 24 hours of the start, once", () => {
    expect(nextScheduleStep(now, now + 20 * H, null, false, false)).toBe("remind");
    expect(nextScheduleStep(now, now + 20 * H, null, true, false)).toBeNull();
    expect(nextScheduleStep(now, now + 30 * H, null, false, false)).toBeNull();
  });
  it("follows up after the event ends (default 3 hours), once", () => {
    expect(nextScheduleStep(now, now - 4 * H, null, true, false)).toBe("follow_up");
    expect(nextScheduleStep(now, now - 2 * H, null, true, false)).toBeNull();
    expect(nextScheduleStep(now, now - 4 * H, null, true, true)).toBeNull();
  });
  it("skips a missed reminder once the event has ended", () => {
    expect(nextScheduleStep(now, now - 4 * H, null, false, false)).toBe("follow_up");
  });
});
