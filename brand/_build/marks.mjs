// SVG sources for the Hostless mark. The orb is drawn with native SVG (radial gradients + blur,
// no conic gradients) so it renders the same in browsers, Figma, Illustrator, librsvg and resvg.

export const STATES = {
  idle:      ["#c8f560", "#3dd6c6", "#8b7cff"],
  listening: ["#3dd6c6", "#c8f560", "#5ab8ff"],
  thinking:  ["#8b7cff", "#3dd6c6", "#c8f560"],
  planning:  ["#c8f560", "#ffb547", "#3dd6c6"],
  guarding:  ["#ff6b5b", "#ffb547", "#8b7cff"],
  posting:   ["#c8f560", "#f4ffe0", "#ffb547"],
  welcoming: ["#ff8fd1", "#c8f560", "#ffb547"],
  privacy:   ["#5ab8ff", "#8b7cff", "#3dd6c6"],
};

/**
 * The orb as a group of SVG elements inside a 512 box (circle r=232 at 256,256).
 * `id` keeps gradient/filter ids unique when several orbs share one document.
 */
export function orbDefs(id, [c1, c2, c3]) {
  return `
    <radialGradient id="${id}-base" cx="40%" cy="62%" r="70%">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${mix(c1, c3, 0.45)}"/>
    </radialGradient>
    <radialGradient id="${id}-sheen" cx="34%" cy="28%" r="38%">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.62"/>
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="0.14"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${id}-clip"><circle cx="256" cy="256" r="232"/></clipPath>
    <filter id="${id}-blur" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="46"/>
    </filter>`;
}

export function orbBody(id, [c1, c2, c3]) {
  return `
    <g clip-path="url(#${id}-clip)">
      <rect width="512" height="512" fill="url(#${id}-base)"/>
      <g filter="url(#${id}-blur)">
        <circle cx="132" cy="150" r="150" fill="${c2}"/>
        <circle cx="412" cy="318" r="160" fill="${c3}"/>
        <circle cx="238" cy="352" r="118" fill="${c1}"/>
        <circle cx="372" cy="128" r="84" fill="${mix(c3, "#5ab8ff", 0.5)}" opacity="0.85"/>
      </g>
      <circle cx="256" cy="256" r="232" fill="url(#${id}-sheen)"/>
    </g>`;
}

/** Full-colour orb mark. */
export function orbSvg({ state = "idle", size = 512, bg = null, pad = 0 } = {}) {
  const c = STATES[state];
  const id = `o-${state}`;
  const box = 512 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${box} ${box}">
  <title>Hostless</title>
  <defs>${orbDefs(id, c)}</defs>
  ${bg ? `<rect x="${-pad}" y="${-pad}" width="${box}" height="${box}" fill="${bg}"/>` : ""}
  ${orbBody(id, c)}
</svg>
`;
}

/** One-colour mark: a solid disc with the specular highlight knocked out. */
export function monoSvg({ color = "#0d1a14", size = 512 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <title>Hostless</title>
  <defs><mask id="hl"><rect width="512" height="512" fill="#fff"/>
    <ellipse cx="172" cy="150" rx="62" ry="40" transform="rotate(-38 172 150)" fill="#000"/></mask></defs>
  <circle cx="256" cy="256" r="232" fill="${color}" mask="url(#hl)"/>
</svg>
`;
}

/** Community mark: the orb with one member firefly on its orbit. Used for groups and invites. */
export function communitySvg({ size = 512, ring = "#c8f560", mote = "#ffb547" } = {}) {
  const c = STATES.idle;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-64 -64 640 640">
  <title>Hostless community</title>
  <defs>${orbDefs("cm", c)}</defs>
  <circle cx="256" cy="256" r="298" fill="none" stroke="${ring}" stroke-opacity="0.35" stroke-width="5"/>
  <g transform="scale(0.86) translate(41.7 41.7)">${orbBody("cm", c)}</g>
  <circle cx="467" cy="45" r="24" fill="${mote}"/>
  <circle cx="45" cy="467" r="16" fill="#3dd6c6"/>
</svg>
`;
}

function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
