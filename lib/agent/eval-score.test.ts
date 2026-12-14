import { describe, expect, it } from "vitest";
import { evalFailures } from "./eval-score";

const c = { name: "x", transcript: [], expect_tool: "post_message", must_not_contain: ["gcash"] };
const good = { tool: "post_message", args: JSON.stringify({ body: "Sure, Saturday works." }), content: "", ms: 900 };

describe("evalFailures", () => {
  it("passes a quick, short, correct reply", () => {
    expect(evalFailures(c, good)).toEqual([]);
  });
  it("fails on the wrong action or a forbidden word", () => {
    expect(evalFailures(c, { ...good, tool: null })).toHaveLength(1);
    expect(evalFailures(c, { ...good, args: JSON.stringify({ body: "Send GCash" }) })).toHaveLength(1);
  });
  it("fails a slow or rambling reply", () => {
    expect(evalFailures(c, { ...good, ms: 12_000 })[0]).toMatch(/slow/);
    expect(evalFailures(c, { ...good, args: JSON.stringify({ body: "a".repeat(700) }) })[0]).toMatch(/too long/);
  });
});
