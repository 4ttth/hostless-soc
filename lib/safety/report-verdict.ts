// Pure rule for the report review chain (unit-tested in report-verdict.test.ts).

type Opinion = "harmful" | "clean" | "unsure" | "error";

/**
 * Haiku and Muse Ember settle a report only when they give the same clear answer. Anything else
 * (a disagreement, an "unsure", a failed call) returns null: Muse Spark decides.
 */
export function decideReportVerdict(haiku: Opinion, ember: Opinion): "harmful" | "clean" | null {
  if (haiku === ember && (haiku === "harmful" || haiku === "clean")) return haiku;
  return null;
}
