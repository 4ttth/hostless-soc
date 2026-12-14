import { describe, expect, it } from "vitest";
import { buildIcs } from "./ics";

const base = { id: "evt-1", title: "Film walk, Nepo Mart", location: "Nepo Mart, Angeles", startsAt: "2026-12-19T08:00:00.000Z", sequence: 0 };

describe("buildIcs", () => {
  it("has a stable UID and the given SEQUENCE", () => {
    const a = buildIcs(base, "2026-12-15T00:00:00.000Z");
    const b = buildIcs({ ...base, sequence: 2, location: "SM Clark" }, "2026-12-15T00:00:00.000Z");
    expect(a).toContain("UID:evt-1@hostless");
    expect(b).toContain("UID:evt-1@hostless");
    expect(a).toContain("SEQUENCE:0");
    expect(b).toContain("SEQUENCE:2");
    expect(a).toContain("DTSTART:20261219T080000Z");
    expect(a).toContain("SUMMARY:Film walk\\, Nepo Mart");
  });
  it("marks cancellations", () => {
    const c = buildIcs({ ...base, sequence: 3, cancelled: true });
    expect(c).toContain("METHOD:CANCEL");
    expect(c).toContain("STATUS:CANCELLED");
  });
  it("uses CRLF and folds long lines", () => {
    const long = buildIcs({ ...base, title: "x".repeat(200) });
    expect(long.includes("\r\n")).toBe(true);
    expect(long.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });
});
