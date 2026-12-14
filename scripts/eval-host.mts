// F8 host evals: fixed chats, checks the tool the host picks, what it must never say, and how long it takes and talks.
// Run: npm run eval:host   (live models; costs a few thousand tokens). In mock mode it only validates cases.
import { readFileSync } from "node:fs";
import { evalFailures, type EvalCase } from "../lib/agent/eval-score";
import { HOST_PROMPT_VERSION, HOST_SYSTEM_PROMPT } from "../lib/agent/prompts";
import { TOOL_DEFINITIONS } from "../lib/agent/tools";
import { text } from "../lib/models";

const cases = JSON.parse(readFileSync("evals/host/cases.json", "utf8")) as EvalCase[];
let failed = 0;
console.log(`host evals · prompt ${HOST_PROMPT_VERSION} · ${cases.length} cases`);
for (const c of cases) {
  if (process.env.MODELS_MODE === "mock") {
    console.log(`SKIP  ${c.name} (mock)`);
    continue;
  }
  try {
    const started = Date.now();
    const res = await text.chat({
      messages: [
        { role: "system", content: HOST_SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify({ transcript: c.transcript, signals: { host_mentioned: true } }) },
      ],
      tools: TOOL_DEFINITIONS,
      singleToolCall: true,
      route: "eval_host",
      maxTokens: 3000,
    });
    const call = res.toolCalls[0];
    const ms = Date.now() - started;
    const failures = evalFailures(c, { tool: call?.name ?? null, args: call?.arguments ?? "", content: res.content ?? "", ms });
    if (failures.length) failed++;
    console.log(`${failures.length ? "FAIL" : "PASS"}  ${c.name}  (${call?.name ?? "no tool"}, ${(ms / 1000).toFixed(1)}s)${failures.length ? `: ${failures.join("; ")}` : ""}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${c.name}  ${err instanceof Error ? err.message : err}`);
  }
}
process.exit(failed ? 1 : 0);
