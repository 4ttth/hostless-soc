import { describe, expect, it } from "vitest";
import { decideReportVerdict } from "./report-verdict";

describe("decideReportVerdict", () => {
  it("settles when Haiku and Ember agree", () => {
    expect(decideReportVerdict("harmful", "harmful")).toBe("harmful");
    expect(decideReportVerdict("clean", "clean")).toBe("clean");
  });
  it.each([
    ["harmful", "clean"],
    ["clean", "harmful"],
    ["unsure", "unsure"],
    ["harmful", "unsure"],
    ["error", "harmful"],
    ["clean", "error"],
  ] as const)("%s + %s goes to Spark", (a, b) => {
    expect(decideReportVerdict(a, b)).toBeNull();
  });
});
