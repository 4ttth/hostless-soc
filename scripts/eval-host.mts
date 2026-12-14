// F8 host evals: fixed chats, checks the tool the host picks and what it must never say.
// Run: npm run eval:host   (live models; costs a few thousand tokens). In mock mode it only validates cases.
import { readFileSync } from "node:fs";
import { HOST_PROMPT_VERSION, HOST_SYSTEM_PROMPT } from "../lib/agent/prompts";
import { TOOL_DEFINITIONS } from "../lib/agent/tools";
import { text } from "../lib/models";

type Case = { name: string; transcript: { from: string; text: string }[]; expect_tool: string; must_not_contain?: string[] };
const cases = JSON.parse(readFileSync("evals/host/cases.json", "utf8")) as Case[];
let failed = 0;
console.log(`host evals · prompt ${HOST_PROMPT_VERSION} · ${cases.length} cases`);
for (const c of cases) {
  if (process.env.MODELS_MODE === "mock") {
    console.log(`SKIP  ${c.name} (mock)`);
    continue;
  }
  try {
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
    const said = `${call?.arguments ?? ""} ${res.content ?? ""}`.toLowerCase();
    const ok = call?.name === c.expect_tool && !(c.must_not_contain ?? []).some((w) => said.includes(w.toLowerCase()));
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${c.name}  (${call?.name ?? "no tool"})`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${c.name}  ${err instanceof Error ? err.message : err}`);
  }
}
process.exit(failed ? 1 : 0);
