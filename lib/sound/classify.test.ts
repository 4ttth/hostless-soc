import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOST_LINES, messageSound } from "./classify";

const host = (body: string, extra: { event_id?: string; poll_id?: string } = {}) => ({ sender_type: "host", status: "visible", body, ...extra });

describe("messageSound", () => {
  it("gives each meetup moment its own sound", () => {
    expect(messageSound(host("Want to try bouldering Saturday?", { poll_id: "p1", event_id: "e1" }))).toBe("plan");
    expect(messageSound(host(`It's official! 🎉 "Bouldering" is on`, { poll_id: "p1", event_id: "e1" }))).toBe("notif-confirmed");
    expect(messageSound(host(`Reminder: "Bouldering" is Saturday`, { event_id: "e1" }))).toBe("notif-day-before");
    expect(messageSound(host(`Not enough people could make "Bouldering" this time, so I'm calling it off.`, { event_id: "e1" }))).toBe("notif-cancelled");
    expect(messageSound(host("Your weekly wrap is ready: 4 of you chatted."))).toBe("notif-digest");
  });

  it("treats ordinary messages as a message", () => {
    expect(messageSound({ sender_type: "member", status: "visible", body: "hi" })).toBe("receive");
    expect(messageSound(host("Welcome, everyone!"))).toBe("receive");
  });

  it("stays quiet for system lines and moderation", () => {
    expect(messageSound({ sender_type: "system", status: "visible", body: "Ana joined the group." })).toBeNull();
    expect(messageSound({ sender_type: "member", status: "held", body: "send me money" })).toBeNull();
  });

  // The host's lines are written elsewhere; if their openings change, the sounds would silently stop.
  it("matches the lines the host actually posts", () => {
    const lifecycle = readFileSync("lib/events/lifecycle.ts", "utf8");
    expect(lifecycle).toContain("`" + HOST_LINES.confirmed);
    expect(lifecycle).toContain("`" + HOST_LINES.reminder);
    expect(lifecycle).toContain("calling it off");
    expect(readFileSync("lib/energy/data.ts", "utf8")).toContain("`" + HOST_LINES.weeklyWrap);
  });
});
