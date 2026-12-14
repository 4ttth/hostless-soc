import FastModelClient from "@anthropic-ai/sdk";
import type { ChatMessage, ChatOptions, ChatResult, JsonOptions, ReasoningEffort, ToolDefinition, Usage } from "./types";

// The fast model (Claude Haiku): high-volume structured calls where deep reasoning adds little
// (persona chatter, safety labels and second reviews, interest tags) and the host's quick chat
// replies. See DEFAULT_FAST_ROUTES in index.ts.
// Configured by FAST_MODEL_API_KEY and FAST_TEXT_MODEL; without them these calls use Muse Spark.

let client: FastModelClient | null = null;

function fastClient(): FastModelClient {
  if (!client) {
    const apiKey = process.env.FAST_MODEL_API_KEY;
    if (!apiKey) throw new Error("FAST_MODEL_API_KEY is not set");
    client = new FastModelClient({ apiKey, maxRetries: 2, timeout: 60_000 });
  }
  return client;
}

function fastModel(): string {
  const model = process.env.FAST_TEXT_MODEL;
  if (!model) throw new Error("FAST_TEXT_MODEL is not set");
  return model;
}

/**
 * The fast model's structured outputs accept a subset of JSON Schema: no numeric bounds, no string
 * length limits, no array size limits beyond minItems 0/1. Strip those (callers already enforce the
 * limits that matter in code) so a schema written for Muse Spark works on both providers.
 */
const UNSUPPORTED = new Set(["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "maxItems", "uniqueItems"]);

export function fastCompatibleSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(fastCompatibleSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema)) {
    if (UNSUPPORTED.has(key)) continue;
    if (key === "minItems" && typeof value === "number" && value > 1) continue;
    out[key] = fastCompatibleSchema(value);
  }
  return out;
}

export const fastModelConfigured = () => !!process.env.FAST_MODEL_API_KEY && !!process.env.FAST_TEXT_MODEL;

/** Muse Spark's effort scale starts at "minimal"; the fast model's starts at "low". */
function effortOf(e: ReasoningEffort | undefined): "low" | "medium" | "high" | "xhigh" {
  return !e || e === "minimal" ? "low" : e;
}

function parseInput(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Provider-neutral messages → the fast model's shape. System text goes to the system field; tool
 * results become user turns; an assistant turn the fast model wrote is replayed from its own blocks
 * (thinking included), since rebuilding it would drop them.
 */
export function toFastMessages(messages: ChatMessage[]): { system: string; messages: FastModelClient.MessageParam[] } {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const out: FastModelClient.MessageParam[] = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "tool") {
      out.push({ role: "user", content: [{ type: "tool_result", tool_use_id: m.toolCallId, content: m.content }] });
    } else if (m.role !== "assistant") {
      continue;
    } else if (Array.isArray(m.raw)) {
      out.push({ role: "assistant", content: m.raw as FastModelClient.ContentBlockParam[] });
    } else {
      const blocks: FastModelClient.ContentBlockParam[] = [];
      if (m.content) blocks.push({ type: "text", text: m.content });
      for (const tc of m.toolCalls ?? []) blocks.push({ type: "tool_use", id: tc.id, name: tc.name, input: parseInput(tc.arguments) });
      out.push({ role: "assistant", content: blocks.length ? blocks : "" });
    }
  }
  if (out[0]?.role !== "user") out.unshift({ role: "user", content: "Respond now." });
  return { system, messages: out };
}

export function toFastTools(tools: ToolDefinition[]): FastModelClient.Tool[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: fastCompatibleSchema(t.parameters) as FastModelClient.Tool.InputSchema,
    // Arguments are still re-validated with zod before any tool runs.
    strict: true,
  }));
}

function usageOf(u: FastModelClient.Usage): Usage {
  return {
    inputTokens: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    outputTokens: u.output_tokens,
  };
}

export const fastText = {
  async chat(opts: ChatOptions): Promise<ChatResult> {
    const { system, messages } = toFastMessages(opts.messages);
    const tools = opts.tools?.length ? toFastTools(opts.tools) : undefined;
    const res = await fastClient().messages.create({
      model: fastModel(),
      // Thinking counts toward max_tokens: keep room for it.
      max_tokens: Math.max(opts.maxTokens ?? 4000, 1500),
      ...(system && { system }),
      messages,
      ...(tools && { tools, tool_choice: { type: "auto" as const, disable_parallel_tool_use: !!opts.singleToolCall } }),
      // Caches the stable prefix (tools + system + earlier turns) when it is long enough.
      cache_control: { type: "ephemeral" },
      output_config: { effort: effortOf(opts.reasoningEffort) },
    });

    // A refusal or a cut-off reply is not an answer: the caller falls back to Muse Spark.
    if (res.stop_reason === "refusal") throw new Error(`fast model declined ${opts.route ?? "chat"}`);
    if (res.stop_reason === "max_tokens") throw new Error(`fast model ran out of tokens on ${opts.route ?? "chat"}`);

    const text = res.content
      .filter((b): b is FastModelClient.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    const toolCalls = res.content
      .filter((b): b is FastModelClient.ToolUseBlock => b.type === "tool_use")
      .map((b) => ({ id: b.id, name: b.name, arguments: JSON.stringify(b.input) }));
    return { content: text || null, toolCalls, usage: usageOf(res.usage), raw: res.content };
  },

  async json<T>(opts: JsonOptions): Promise<{ data: T; usage: Usage }> {
    const { system, messages } = toFastMessages(opts.messages);
    const res = await fastClient().messages.create({
      model: fastModel(),
      // Thinking counts toward max_tokens: keep room for it.
      max_tokens: Math.max(opts.maxTokens ?? 4000, 1500),
      ...(system && { system }),
      messages,
      // Caches the stable prefix (system + earlier turns) when it is long enough.
      cache_control: { type: "ephemeral" },
      output_config: {
        effort: effortOf(opts.reasoningEffort),
        format: { type: "json_schema", schema: fastCompatibleSchema(opts.schema) as Record<string, unknown> },
      },
    });

    if (res.stop_reason === "refusal") throw new Error(`fast model declined ${opts.schemaName}`);
    if (res.stop_reason === "max_tokens") throw new Error(`fast model ran out of tokens on ${opts.schemaName}`);
    const textBlock = res.content.find((b): b is FastModelClient.TextBlock => b.type === "text");
    if (!textBlock?.text) throw new Error(`Empty structured response for ${opts.schemaName}`);

    return { data: JSON.parse(textBlock.text) as T, usage: usageOf(res.usage) };
  },
};
