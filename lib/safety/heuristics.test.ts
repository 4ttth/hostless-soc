import { describe, expect, it } from "vitest";
import {
  assessEventRisk,
  assessMessage,
  FAKE_PROFILE_THRESHOLD,
  holdReason,
  isRepeatSpam,
  MESSENGER_REASON,
  movesToMessenger,
  otherAppMention,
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

describe("Messenger counts as private messages", () => {
  it.each(["Tara lipat tayo ng Messenger mas maganda dun mga ungas", "PM me sa messenger", "chat tayo sa m.me/ana.cruz"])(
    "holds: %s",
    (text) => {
      expect(movesToMessenger(text)).toBe(true);
      expect(holdReason(text)).toBe(MESSENGER_REASON);
    },
  );
  it("leaves everyday chat alone", () => {
    expect(movesToMessenger("Tara sunrise hike sa Sabado?")).toBe(false);
  });
});

describe("otherAppMention (warn, don't hold)", () => {
  it.each([
    ["follow me on IG", "Instagram"],
    ["add me on Instagram para updated kayo", "Instagram"],
    ["may TikTok ako about this", "TikTok"],
    ["add me on Discord", "Discord"],
    ["message me on WhatsApp", "WhatsApp"],
  ])("%s → %s", (text, app) => {
    expect(otherAppMention(text)).toBe(app);
    expect(holdReason(text)).toBeNull();
  });
  it("still holds a scam that names Telegram", () => {
    expect(holdReason("Earn 5k a day!! add me on Telegram, limited slots")).not.toBeNull();
  });
  it.each(["Saan maganda mag kape after?", "big hike this weekend", "fixed the bug"])("ignores: %s", (text) => {
    expect(otherAppMention(text)).toBeNull();
    expect(movesToMessenger(text)).toBe(false);
  });
});
