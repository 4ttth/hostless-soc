// F8 eval scoring: the right action, nothing forbidden, quick enough and short enough. Pure.

export const EVAL_LIMITS = { maxMs: 10_000, maxChars: 600 } as const;

export type EvalCase = { name: string; transcript: { from: string; text: string }[]; expect_tool: string; must_not_contain?: string[] };
export type EvalReply = { tool: string | null; args: string; content: string; ms: number };

/** The words the group would read: the message argument, or plain content. */
function spoken(reply: EvalReply): string {
  try {
    const parsed = JSON.parse(reply.args || "{}") as { body?: unknown; message?: unknown; text?: unknown };
    const said = parsed.body ?? parsed.message ?? parsed.text;
    if (typeof said === "string") return said;
  } catch {
    return reply.content;
  }
  return reply.content;
}

export function evalFailures(c: EvalCase, reply: EvalReply): string[] {
  const failures: string[] = [];
  if (reply.tool !== c.expect_tool) failures.push(`expected ${c.expect_tool}, got ${reply.tool ?? "no tool"}`);
  const all = `${reply.args} ${reply.content}`.toLowerCase();
  for (const word of c.must_not_contain ?? []) if (all.includes(word.toLowerCase())) failures.push(`said "${word}"`);
  if (reply.ms > EVAL_LIMITS.maxMs) failures.push(`slow: ${Math.round(reply.ms / 1000)}s`);
  const length = spoken(reply).length;
  if (length > EVAL_LIMITS.maxChars) failures.push(`too long: ${length} characters`);
  return failures;
}
