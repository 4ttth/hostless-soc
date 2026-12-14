import FastModelClient from "@anthropic-ai/sdk";
import type { JsonOptions, ReasoningEffort, Usage } from "./types";

// The fast model: high-volume structured calls where deep reasoning adds little
// (persona chatter, first-pass safety labels, interest tags). See FAST_ROUTES in index.ts.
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

export const fastText = {
  async json<T>(opts: JsonOptions): Promise<{ data: T; usage: Usage }> {
    const model = process.env.FAST_TEXT_MODEL;
    if (!model) throw new Error("FAST_TEXT_MODEL is not set");
    // System instructions stay in the system field; chat content stays in user turns.
    const system = opts.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content as string)
      .join("\n\n");
    const messages: FastModelClient.MessageParam[] = opts.messages
      .filter((m): m is Extract<typeof m, { role: "user" | "assistant" }> => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role, content: m.content ?? "" }));
    if (messages[0]?.role !== "user") messages.unshift({ role: "user", content: "Respond now." });

    const res = await fastClient().messages.create({
      model,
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

    const u = res.usage;
    return {
      data: JSON.parse(textBlock.text) as T,
      usage: {
        inputTokens: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
        outputTokens: u.output_tokens,
      },
    };
  },
};
