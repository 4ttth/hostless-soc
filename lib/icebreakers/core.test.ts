import { describe, expect, it } from "vitest";
import { dropDeadKinds, postHourFrom } from "./core";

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
