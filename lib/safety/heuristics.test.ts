import { describe, expect, it } from "vitest";
import {
  assessEventRisk,
  assessMessage,
  FAKE_PROFILE_THRESHOLD,
  holdReason,
  isRepeatSpam,
  profileRisk,
  suggestsPrivateMeetup,
} from "./heuristics";
import { SAFE, SCAMS } from "./samples";

describe("holdReason (instant DB-level hold)", () => {
  it.each(SCAMS)("holds: %s", (text) => {
    expect(holdReason(text)).not.toBeNull();
  });
  it.each(SAFE.filter((s) => !s.startsWith("Never")))("lets through: %s", (text) => {
    expect(holdReason(text)).toBeNull();
  });
});

describe("assessMessage", () => {
  it("rates a classic scam high, with reasons", () => {
    const a = assessMessage(SCAMS[0]);
    expect(a.severity).toBe("high");
    expect(a.reasons).toContain("pressure tactic");
    expect(a.reasons).toContain("investment pitch");
  });
  it("rates everyday chat as none", () => {
    expect(assessMessage(SAFE[0]).severity).toBe("none");
    expect(assessMessage(SAFE[1]).severity).toBe("none");
  });
});

describe("suggestsPrivateMeetup", () => {
  it("catches home meetups in English and Taglish", () => {
    expect(suggestsPrivateMeetup("let's just do it at my place, I'll send the address")).toBe(true);
    expect(suggestsPrivateMeetup("sa bahay ko na lang tayo mag games")).toBe(true);
    expect(suggestsPrivateMeetup("I can pick you up at 10pm")).toBe(true);
  });
  it("ignores public plans", () => {
    expect(suggestsPrivateMeetup("let's meet at the cafe near Nepo Mart")).toBe(false);
  });
});

describe("isRepeatSpam", () => {
  it("flags the same long message posted 3 times", () => {
    const m = "Join my group for amazing deals today!!";
    expect(isRepeatSpam(m, [m, m.toUpperCase()])).toBe(true);
    expect(isRepeatSpam(m, [m])).toBe(false);
    expect(isRepeatSpam("hi", ["hi", "hi"])).toBe(false);
  });
});

describe("profileRisk", () => {
  it("scores a scammer-style profile above the threshold", () => {
    const r = profileRisk({
      displayName: "Kyle Mendoza",
      bio: "Helping friends grow their savings 💰 DM me",
      accountAgeMs: 3600_000,
      messageCount: 2,
      flaggedMessageCount: 2,
    });
    expect(r.score).toBeGreaterThanOrEqual(FAKE_PROFILE_THRESHOLD);
    expect(r.reasons.length).toBeGreaterThan(1);
  });
  it("leaves a normal new member alone", () => {
    const r = profileRisk({ displayName: "Ana", bio: "Hiking and coffee", accountAgeMs: 3600_000, messageCount: 3, flaggedMessageCount: 0 });
    expect(r.score).toBeLessThan(FAKE_PROFILE_THRESHOLD);
  });
});

describe("assessEventRisk", () => {
  const sat3pm = Date.parse("2026-10-31T15:00:00+08:00");
  it("is clean for a verified public afternoon meetup", () => {
    expect(assessEventRisk({ venueType: "public", venueVerified: true, startsAt: sat3pm, isFirstMeetup: true })).toEqual({ level: "none", reasons: [] });
  });
  it("flags a first meetup at a private place late at night as high", () => {
    const r = assessEventRisk({ venueType: "private", venueVerified: false, startsAt: Date.parse("2026-10-31T23:00:00+08:00"), isFirstMeetup: true });
    expect(r.level).toBe("high");
    expect(r.reasons).toEqual(expect.arrayContaining(["Private location", "Very late or very early hour"]));
  });
  it("notes an unverified venue as low risk", () => {
    expect(assessEventRisk({ venueType: "public", venueVerified: false, startsAt: sat3pm, isFirstMeetup: false }).level).toBe("low");
  });
});
