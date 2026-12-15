// Geometry of the onboarding interest globe (components/onboarding/interest-sphere.tsx). Pure.

/** The globe's radii on screen. Round-ish, not stretched to the card: a phone gets a slightly tall globe, a wide card a slightly wide one. */
export function radii(w: number, h: number): { rx: number; ry: number } {
  const ry = Math.min(h * 0.46, w * 0.46 * 1.2);
  return { rx: Math.min(w * 0.46, ry * 1.3), ry };
}

/**
 * Where a point at offset `u` from the centre (in radii) sits on the globe's surface, as an angle.
 * The difference between two of these is the turn that keeps a touched point under the finger.
 * Near the rim the curve steepens, so a small move there still turns the globe; past the rim
 * (u beyond ±0.92) it carries on in a straight line instead of stalling.
 */
export function surfaceAngle(u: number): number {
  const RIM = 0.92;
  if (Math.abs(u) <= RIM) return Math.asin(u);
  const slope = 1 / Math.sqrt(1 - RIM * RIM);
  return Math.sign(u) * (Math.asin(RIM) + (Math.abs(u) - RIM) * slope);
}
