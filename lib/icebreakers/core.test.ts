import { describe, expect, it } from "vitest";
import { dropDeadKinds, icebreakerContext, postHourFrom } from "./core";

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
