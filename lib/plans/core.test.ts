import { describe, expect, it } from "vitest";
import { detectIdea, trackerStep, weeklyIdeas } from "./core";

describe("weeklyIdeas", () => {
  it("uses top interests at the most common free slot", () => {
    const ideas = weeklyIdeas(["photography", "coffee", "hiking"], [["weekend_mornings"], ["weekend_mornings", "weekday_evenings"], ["weekday_evenings"], ["weekend_mornings"]]);
    expect(ideas).toEqual([
      { title: "Golden-hour photo walk", day_label: "Saturday morning" },
      { title: "Coffee and catch-up", day_label: "Weekday evening" },
    ]);
  });
});

describe("detectIdea", () => {
  it("spots activity ideas", () => {
    expect(detectIdea("We should go hiking at Mt. Arayat sometime")).toBeTruthy();
    expect(detectIdea("Anyone want to play pickleball Sunday?")).toBeTruthy();
    expect(detectIdea("Let's grab coffee after work!")).toBe("Let's grab coffee after work");
  });
  it("ignores ordinary chat", () => {
    expect(detectIdea("haha same")).toBeNull();
    expect(detectIdea("I had a great weekend, thanks for asking")).toBeNull();
  });
});

describe("trackerStep", () => {
  it("moves along the five steps", () => {
    expect(trackerStep({ inCount: 1, eventStatus: null, hasVenue: false })).toBe(0);
    expect(trackerStep({ inCount: 2, eventStatus: null, hasVenue: false })).toBe(1);
    expect(trackerStep({ inCount: 3, eventStatus: null, hasVenue: false })).toBe(2);
    expect(trackerStep({ inCount: 3, eventStatus: "polling", hasVenue: true })).toBe(3);
    expect(trackerStep({ inCount: 3, eventStatus: "scheduled", hasVenue: true })).toBe(4);
  });
});
