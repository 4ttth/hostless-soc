import { describe, expect, it } from "vitest";
import { fastCompatibleSchema } from "./fast";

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
