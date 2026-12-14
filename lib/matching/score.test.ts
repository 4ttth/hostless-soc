import { describe, expect, it } from "vitest";
import { chooseCommunity, groupInterests, jaccard, pickPersonas, type CandidatePersona } from "./score";

describe("jaccard", () => {
  it("is 1 for identical sets and 0 for disjoint ones", () => {
    expect(jaccard(["a", "b"], ["b", "a"])).toBe(1);
    expect(jaccard(["a"], ["b"])).toBe(0);
    expect(jaccard([], [])).toBe(0);
  });
  it("ignores duplicates", () => {
    expect(jaccard(["a", "a", "b"], ["a"])).toBe(0.5);
  });
});

describe("chooseCommunity", () => {
  const seeker = { city: "Angeles" as const, interests: ["hiking", "coffee", "photography"] };

  it("joins the most similar open community in the same city", () => {
    const id = chooseCommunity(seeker, [
      { id: "far", city: "Makati", interests: ["hiking", "coffee", "photography"], memberCount: 3 },
      { id: "weak", city: "Angeles", interests: ["hiking", "basketball", "karaoke", "film"], memberCount: 3 },
      { id: "strong", city: "Angeles", interests: ["hiking", "coffee", "cycling"], memberCount: 8 },
    ]);
    expect(id).toBe("strong");
  });

  it("skips full communities", () => {
    expect(
      chooseCommunity(seeker, [{ id: "full", city: "Angeles", interests: seeker.interests, memberCount: 30 }]),
    ).toBeNull();
  });

  it("widens one step at a time: nearby cities, then related interests", () => {
    const near = [{ id: "n", city: "Tarlac City" as const, interests: seeker.interests, memberCount: 2 }];
    expect(chooseCommunity(seeker, near)).toBeNull();
    expect(chooseCommunity(seeker, near, new Map([["n", 1]]))).toBe("n");
    const loose = [{ id: "l", city: "Angeles" as const, interests: ["hiking", "basketball", "karaoke", "film", "books"], memberCount: 2 }];
    expect(chooseCommunity(seeker, loose, new Map([["l", 1]]))).toBeNull();
    expect(chooseCommunity(seeker, loose, new Map([["l", 2]]))).toBe("l");
  });

  it("starts a new community when nothing is similar enough", () => {
    expect(
      chooseCommunity(seeker, [{ id: "x", city: "Angeles", interests: ["karaoke", "basketball"], memberCount: 2 }]),
    ).toBeNull();
  });
});

describe("pickPersonas", () => {
  const personas: CandidatePersona[] = [
    { id: "hiker-angeles", city: "Angeles", interests: ["hiking", "coffee"], activity: 3 },
    { id: "hiker-olongapo", city: "Olongapo", interests: ["hiking", "coffee"], activity: 3 },
    { id: "gamer-angeles", city: "Angeles", interests: ["video games"], activity: 5 },
    { id: "hiker-qc", city: "Quezon City", interests: ["hiking", "coffee"], activity: 5 },
  ];

  it("stays in the seeker's region and ranks by shared interests, then same city", () => {
    const ids = pickPersonas({ city: "Angeles", interests: ["hiking", "coffee"] }, personas, 3);
    expect(ids).toEqual(["hiker-angeles", "hiker-olongapo", "gamer-angeles"]);
    expect(ids).not.toContain("hiker-qc");
  });
});

describe("groupInterests", () => {
  it("returns the most common interests first", () => {
    expect(groupInterests([["a", "b"], ["a", "c"], ["a", "b"]], 2)).toEqual(["a", "b"]);
  });
});
