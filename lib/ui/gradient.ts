import type { CSSProperties } from "react";

// Every group's cover is a gradient drawn from its id: random-looking, but the same everywhere and on
// every visit. It uses the firefly palette (CSS variables), so it follows light and dark mode.

const HUES = ["--ff-amber", "--ff-teal", "--ff-violet", "--ff-pink", "--ff-sky", "--ff-mint", "--ff-gold", "--ff-peach", "--host"];

/** A small seeded generator (mulberry32) so the same id always gives the same gradient. */
function seeded(id: string) {
  let h = 1779033703 ^ id.length;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 3432918353);
  let a = (h << 13) | (h >>> 19);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function groupGradient(id: string): CSSProperties {
  const rand = seeded(id);
  const pick = () => HUES[Math.floor(rand() * HUES.length)];
  const [a, b, c, d] = [pick(), pick(), pick(), pick()];
  const pt = () => `${Math.round(rand() * 100)}% ${Math.round(rand() * 100)}%`;
  const angle = Math.round(rand() * 360);
  return {
    backgroundColor: "var(--raised)",
    backgroundImage: [
      `radial-gradient(circle at ${pt()}, color-mix(in oklab, var(${a}) 85%, transparent), transparent 55%)`,
      `radial-gradient(circle at ${pt()}, color-mix(in oklab, var(${b}) 80%, transparent), transparent 50%)`,
      `radial-gradient(ellipse at ${pt()}, color-mix(in oklab, var(${c}) 70%, transparent), transparent 60%)`,
      `linear-gradient(${angle}deg, color-mix(in oklab, var(${d}) 45%, var(--raised)), var(--raised))`,
    ].join(", "),
  };
}
