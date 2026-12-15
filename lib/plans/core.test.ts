import { describe, expect, it } from "vitest";
import { detectIdea, ideaActivity, ideaPromotedNote, ideaPrompt, joinNames, trackerStep, weeklyIdeas, ideaDeclined, publishDelayMs, shouldReplaceIdea, openDecision } from "./core";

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
  it("spots English and Taglish wants", () => {
    expect(detectIdea("parang gusto ko punta sa concert sa dec 20")).toBeTruthy();
    expect(detectIdea("I want to go to a concert on Dec 20")).toBeTruthy();
    expect(detectIdea("we wanna have band practice this weekend")).toBeTruthy();
    expect(detectIdea("who's down for karaoke tonight?")).toBeTruthy();
    expect(detectIdea("sino sasama mag-badminton bukas?")).toBeTruthy();
    expect(detectIdea("kain tayo sa Clark later")).toBeTruthy();
  });
  it("ignores ordinary chat and requests to the host", () => {
    expect(detectIdea("haha same")).toBeNull();
    expect(detectIdea("I had a great weekend, thanks for asking")).toBeNull();
    expect(detectIdea("I want to go home already, so tired")).toBeNull();
    expect(detectIdea("@Host i want to have band practice on dec 20")).toBeNull();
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

describe("idea spotted copy", () => {
  it("finds the activity a message is about", () => {
    expect(ideaActivity("We should go hiking at Mt. Arayat sometime")).toBe("hiking");
    expect(ideaActivity("tara hike tayo sa Pinatubo")).toBe("hiking");
    expect(ideaActivity("Anyone up for board games tonight?")).toBe("board games");
    expect(ideaActivity("g tara, plan mo nga this weekend")).toBeNull();
  });
  it("joins names like a person would", () => {
    expect(joinNames(["Mika"])).toBe("Mika");
    expect(joinNames(["Mika", "Rafa"])).toBe("Mika and Rafa");
    expect(joinNames(["Mika", "Rafa", "Kyle"])).toBe("Mika, Rafa and Kyle");
  });
  it("names the activity when an idea reaches quorum", () => {
    expect(ideaPromotedNote("We should go hiking at Mt. Arayat", 3)).toBe("3 of you are in for a hiking meetup. I'll find a time and a public place and post a quick poll.");
    expect(ideaPromotedNote("g tara this weekend", 3)).toBe("3 of you are in for \u201cg tara this weekend\u201d. I'll find a time and a public place and post a quick poll.");
  });
  it("writes the host's question", () => {
    expect(ideaPrompt("We should go hiking", ["Mika", "Rafa", "Kyle"])).toBe(
      "Looks like hiking is something several of you want to do: Mika, Rafa and Kyle. Should I organize a hiking meetup?",
    );
    expect(ideaPrompt("Let's play pickleball", ["you"])).toBe("Looks like you're up for pickleball. Anyone else in? Should I organize a pickleball meetup?");
    expect(ideaPrompt("We should go hiking", ["Mika", "you"])).toContain("several of you want to do: Mika and you.");
    expect(ideaPrompt("Let's play pickleball", ["Kyle"])).toBe("Looks like Kyle is up for pickleball. Anyone else in? Should I organize a pickleball meetup?");
    expect(ideaPrompt("g tara, plan mo nga this weekend", ["Kyle", "Queson"])).toBe(
      "Sounds like a plan is brewing: \u201cg tara, plan mo nga this weekend\u201d. Kyle and Queson are in. Should I organize it?",
    );
  });
});

describe("private suggestions and idea rules", () => {
  it("waits a random few minutes before posting", () => {
    expect(publishDelayMs(0)).toBe(3 * 60_000);
    expect(publishDelayMs(1)).toBe(30 * 60_000);
  });
  it("replaces an idea only when most people passed", () => {
    expect(shouldReplaceIdea(1, 2)).toBe(true);
    expect(shouldReplaceIdea(2, 1)).toBe(false);
    expect(shouldReplaceIdea(0, 2)).toBe(false);
  });
  it("drops a chat idea after two 'Not now' with no other yes", () => {
    expect(ideaDeclined(1, 2)).toBe(true);
    expect(ideaDeclined(2, 2)).toBe(false);
    expect(ideaDeclined(1, 1)).toBe(false);
  });
  it("rotates interests across later weeks", () => {
    expect(weeklyIdeas(["hiking", "coffee"], [], 1, 0)[0].title).toBe("Easy morning hike");
    expect(weeklyIdeas(["hiking", "coffee"], [], 1, 1)[0].title).toBe("Coffee and catch-up");
  });
});

describe("openDecision", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const meetup = { id: "e", title: "Walk", status: "scheduled", starts_at: "2026-12-16T00:00:00Z", rsvps: [] as { user_id: string }[] };
  const idea = { id: "i", title: "Coffee", status: "open", later: false, mine: null as string | null, day_label: null };
  it("asks about an unanswered meetup before an idea", () => {
    expect(openDecision([meetup], [idea], "me", now)?.id).toBe("e");
    expect(openDecision([{ ...meetup, rsvps: [{ user_id: "me" }] }], [idea], "me", now)?.id).toBe("i");
  });
  it("asks nothing once everything is answered, past or for a later week", () => {
    expect(openDecision([{ ...meetup, starts_at: "2026-12-14T00:00:00Z" }], [{ ...idea, mine: "in" }, { ...idea, later: true }], "me", now)).toBeNull();
  });
});
