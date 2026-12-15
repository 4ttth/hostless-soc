import { describe, expect, it } from "vitest";
import { radii, surfaceAngle } from "./globe";

describe("surfaceAngle", () => {
  it("is the point's angle on the globe inside the rim, and symmetric", () => {
    expect(surfaceAngle(0)).toBe(0);
    expect(surfaceAngle(0.5)).toBeCloseTo(Math.asin(0.5));
    expect(surfaceAngle(-0.5)).toBeCloseTo(-surfaceAngle(0.5));
  });

  it("turns more per pixel near the rim, so edge drags keep up with the finger", () => {
    const step = 0.05;
    const nearCentre = surfaceAngle(step) - surfaceAngle(0);
    const nearRim = surfaceAngle(0.9) - surfaceAngle(0.9 - step);
    expect(nearRim).toBeGreaterThan(nearCentre * 1.8);
  });

  it("keeps turning past the rim instead of stalling, without a jump", () => {
    expect(surfaceAngle(0.92 + 1e-6) - surfaceAngle(0.92)).toBeLessThan(1e-4);
    expect(surfaceAngle(1.3)).toBeGreaterThan(surfaceAngle(1.1));
    expect(surfaceAngle(-1.3)).toBeCloseTo(-surfaceAngle(1.3));
  });
});

describe("radii", () => {
  it("stays round-ish on a phone and on a wide card", () => {
    const phone = radii(375, 400);
    expect(phone.ry / phone.rx).toBeLessThanOrEqual(1.2 + 1e-9);
    const wide = radii(900, 400);
    expect(wide.rx / wide.ry).toBeLessThanOrEqual(1.3 + 1e-9);
  });
});
