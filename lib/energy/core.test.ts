import { describe, expect, it } from "vitest";
import { energyLabel, energyScore, streak } from "./core";

describe("energy", () => {
  it("is 0 for an empty group and caps at 100", () => {
    expect(energyScore({ messages24h: 0, activeHumans24h: 0, members: 0, upcoming: 0, checkins7d: 0 })).toBe(0);
    expect(energyScore({ messages24h: 500, activeHumans24h: 10, members: 6, upcoming: 5, checkins7d: 10 })).toBe(100);
  });
  it("one chatty person doesn't make a group buzz", () => {
    const s = energyScore({ messages24h: 200, activeHumans24h: 1, members: 8, upcoming: 0, checkins7d: 0 });
    expect(energyLabel(s).label).not.toBe("Buzzing");
  });
});

describe("streak", () => {
  it("counts every week met and pads to 8 cells", () => {
    expect(streak([true, false, true, true])).toEqual({ count: 3, cells: [false, false, false, false, true, false, true, true], paused: false });
  });
  it("pauses instead of resetting after a missed week", () => {
    expect(streak([true, true, false, false])).toMatchObject({ count: 2, paused: true });
    expect(streak([true, true, false])).toMatchObject({ count: 2, paused: false });
  });
});
