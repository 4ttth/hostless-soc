import { describe, expect, it } from "vitest";
import { dropDeadKinds, fallbackRoundup, icebreakerContext, nameList, pollRoundup, postHourFrom, roundupState } from "./core";

describe("postHourFrom", () => {
  it("defaults to 9 without enough history", () => {
    expect(postHourFrom([20, 20, 20])).toBe(9);
  });
  it("picks the busiest waking hour", () => {
    expect(postHourFrom([...Array(8).fill(19), ...Array(4).fill(12), ...Array(20).fill(2)])).toBe(19);
  });
});

describe("dropDeadKinds", () => {
  it("drops a kind only after enough unanswered tries", () => {
    expect(dropDeadKinds([{ kind: "poll", posted: 4, answers: 0 }, { kind: "text", posted: 9, answers: 5 }])).toEqual(["poll"]);
    expect(dropDeadKinds([{ kind: "poll", posted: 2, answers: 0 }])).toEqual([]);
    expect(dropDeadKinds([{ kind: "poll", posted: 5, answers: 0 }, { kind: "text", posted: 5, answers: 0 }])).toHaveLength(1);
  });
});

describe("icebreakerContext", () => {
  it("trims notes and topics and drops empty ones", () => {
    const c = icebreakerContext({ interests: ["film"], notes: "x".repeat(900), recent: ["  hello \n there ", "", ...Array(30).fill("m")], asked: Array(20).fill("q") });
    expect(c.host_notes).toHaveLength(600);
    expect(c.recent_topics[0]).toBe("hello there");
    expect(c.recent_topics).toHaveLength(20);
    expect(c.already_asked).toHaveLength(14);
  });
});

describe("roundupState", () => {
  const H = 3_600_000;
  it("waits until answers have had their time, and only posts in waking hours", () => {
    expect(roundupState(0, 2 * H, 12)).toBe("wait");
    expect(roundupState(0, 6 * H, 15)).toBe("due");
    expect(roundupState(0, 8 * H, 23)).toBe("wait");
    expect(roundupState(0, 20 * H, 9)).toBe("due");
  });
  it("closes a question that is too old to round up", () => {
    expect(roundupState(0, 31 * H, 12)).toBe("stale");
  });
});

describe("roundup text", () => {
  it("lists names like a person would", () => {
    expect(nameList(["Ana"])).toBe("Ana");
    expect(nameList(["Ana", "Ben", "Cy"])).toBe("Ana, Ben and Cy");
    expect(nameList(["Ana", "Ben", "Cy", "Di", "Ed"])).toBe("Ana, Ben and 3 others");
  });
  it("calls a poll, ties included", () => {
    expect(pollRoundup("Beach or hills?", ["Beach", "Hills"], [0, 0, 1])).toContain("Beach takes it with 2 of 3 votes");
    expect(pollRoundup("Beach or hills?", ["Beach", "Hills"], [0, 1])).toContain("a tie between Beach and Hills");
    expect(pollRoundup("Beach or hills?", ["Beach", "Hills"], [])).toBeNull();
  });
  it("quotes a few answers and counts the rest and the photos", () => {
    const text = fallbackRoundup("Song?", [
      { name: "Ana", body: "Golden Hour" },
      { name: "Ben", body: null },
      ...["Cy", "Di", "Ed", "Fe"].map((name) => ({ name, body: "x" })),
    ]);
    expect(text).toContain('Ana: "Golden Hour"');
    expect(text).toContain("Ben answered with a photo");
    expect(text).toContain("plus 1 more");
    expect(fallbackRoundup("Song?", [])).toBeNull();
  });
});
