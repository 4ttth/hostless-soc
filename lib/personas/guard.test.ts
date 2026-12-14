import { describe, expect, it } from "vitest";
import { guardOutboundText, pickWeighted } from "./guard";

describe("guardOutboundText", () => {
  it("allows normal group chat", () => {
    expect(guardOutboundText("  tara, sunrise hike sa Sabado?  ", [])).toEqual({
      ok: true,
      text: "tara, sunrise hike sa Sabado?",
    });
  });

  it.each([
    ["check this https://bit.ly/x", "link"],
    ["go to promo.ph now", "link"],
    ["email me at a.b@mail.com", "email"],
    ["text me 0917 123 4567", "phone"],
    ["send me money via GCash first", "money"],
    ["add me on Telegram", "off-platform"],
  ])("blocks %s", (text, reason) => {
    expect(guardOutboundText(text, [])).toEqual({ ok: false, reason });
  });

  it("lets the host warn about payments but never share contacts or links", () => {
    expect(guardOutboundText("Reminder: never send money via GCash to anyone here.", [], "host").ok).toBe(true);
    expect(guardOutboundText("Pay here: bit.ly/x", [], "host")).toEqual({ ok: false, reason: "link" });
    expect(guardOutboundText("Text 09171234567", [], "host")).toEqual({ ok: false, reason: "phone" });
  });

  it("blocks exact repeats of recent messages", () => {
    expect(guardOutboundText("Hello!", ["hello!"])).toEqual({ ok: false, reason: "duplicate" });
  });

  it("blocks overly long messages", () => {
    expect(guardOutboundText("a".repeat(401), [])).toEqual({ ok: false, reason: "too long" });
  });
});

describe("pickWeighted", () => {
  it("never picks zero-weight items and never repeats", () => {
    const picked = pickWeighted(
      [
        { item: "a", weight: 1 },
        { item: "b", weight: 0 },
        { item: "c", weight: 5 },
      ],
      3,
    );
    expect(picked.sort()).toEqual(["a", "c"]);
  });

  it("follows weights with a fixed random source", () => {
    const picked = pickWeighted(
      [
        { item: "low", weight: 1 },
        { item: "high", weight: 9 },
      ],
      1,
      () => 0.5,
    );
    expect(picked).toEqual(["high"]);
  });
});
