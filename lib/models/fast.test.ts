import { describe, expect, it } from "vitest";
import { fastCompatibleSchema, toFastMessages, toFastTools } from "./fast";

describe("fastCompatibleSchema", () => {
  it("drops constraints the fast model's structured outputs reject, at any depth", () => {
    const schema = {
      type: "object",
      properties: {
        messages: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: { type: "object", properties: { text: { type: "string", maxLength: 400 }, n: { type: "integer", minimum: 0 } } },
        },
        tags: { type: "array", minItems: 2, items: { type: "string", enum: ["a", "b"] } },
      },
      required: ["messages"],
      additionalProperties: false,
    };
    expect(fastCompatibleSchema(schema)).toEqual({
      type: "object",
      properties: {
        messages: {
          type: "array",
          minItems: 1,
          items: { type: "object", properties: { text: { type: "string" }, n: { type: "integer" } } },
        },
        tags: { type: "array", items: { type: "string", enum: ["a", "b"] } },
      },
      required: ["messages"],
      additionalProperties: false,
    });
  });
});

describe("toFastMessages", () => {
  it("moves every system message into the system field, in order", () => {
    const { system, messages } = toFastMessages([
      { role: "system", content: "Rules." },
      { role: "system", content: "Lane note." },
      { role: "user", content: "State." },
    ]);
    expect(system).toBe("Rules.\n\nLane note.");
    expect(messages).toEqual([{ role: "user", content: "State." }]);
  });

  it("rebuilds a rejected tool call and its result as tool_use / tool_result blocks", () => {
    const { messages } = toFastMessages([
      { role: "user", content: "State." },
      { role: "assistant", content: null, toolCalls: [{ id: "t1", name: "post_message", arguments: '{"text":"hi","reason":"x"}' }] },
      { role: "tool", toolCallId: "t1", content: '{"rejected":"too soon"}' },
    ]);
    expect(messages).toEqual([
      { role: "user", content: "State." },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "post_message", input: { text: "hi", reason: "x" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: '{"rejected":"too soon"}' }] },
    ]);
  });

  it("replays the fast model's own reply blocks unchanged, thinking included", () => {
    const raw = [
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "tool_use", id: "t1", name: "post_message", input: { text: "hi", reason: "x" } },
    ];
    const { messages } = toFastMessages([
      { role: "user", content: "State." },
      { role: "assistant", content: null, toolCalls: [{ id: "t1", name: "post_message", arguments: "{}" }], raw },
    ]);
    expect(messages[1]).toEqual({ role: "assistant", content: raw });
  });

  it("starts with a user turn even when the conversation doesn't", () => {
    const { messages } = toFastMessages([{ role: "system", content: "Rules." }]);
    expect(messages).toEqual([{ role: "user", content: "Respond now." }]);
  });
});

describe("toFastTools", () => {
  it("makes strict tools with fast-compatible schemas", () => {
    const [tool] = toFastTools([
      {
        name: "post_message",
        description: "Say something.",
        parameters: { type: "object", properties: { text: { type: "string", maxLength: 700 } }, required: ["text"], additionalProperties: false },
      },
    ]);
    expect(tool).toEqual({
      name: "post_message",
      description: "Say something.",
      input_schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false },
      strict: true,
    });
  });
});
