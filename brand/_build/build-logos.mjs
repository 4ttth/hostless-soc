// Writes every logo SVG, rasterizes PNGs and builds the favicon set.
// Run from the repo root: node brand/_build/build-logos.mjs
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { STATES, orbSvg, monoSvg, communitySvg } from "./marks.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = (...p) => { const f = join(root, ...p); mkdirSync(dirname(f), { recursive: true }); return f; };
const write = (p, s) => writeFileSync(out(p), s);
const png = (svg, size, p) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(out(p));

const NIGHT = "#090d12";
const MIST = "#eef2ef";

// ---- Marks ---------------------------------------------------------------------------------
write("logo/svg/hostless-mark.svg", orbSvg());
write("logo/svg/hostless-mark-mono-ink.svg", monoSvg({ color: "#0d1a14" }));
write("logo/svg/hostless-mark-mono-white.svg", monoSvg({ color: "#ffffff" }));
write("logo/svg/hostless-mark-mono-lime.svg", monoSvg({ color: "#c8f560" }));
write("logo/svg/hostless-community-mark.svg", communitySvg());
for (const s of Object.keys(STATES)) write(`logo/svg/states/orb-${s}.svg`, orbSvg({ state: s }));

// Wordmark + lockups as SVG text with Geist embedded, so they render without the font installed.
const geist = readFileSync(join(root, "assets/fonts/Geist-Variable.woff2")).toString("base64");
const fontCss = `@font-face{font-family:"Geist";src:url(data:font/woff2;base64,${geist}) format("woff2");font-weight:100 900}
  text{font-family:Geist,ui-sans-serif,system-ui,sans-serif;font-weight:600;letter-spacing:-0.035em;font-feature-settings:"ss01","cv11"}`;

function wordmark(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="140" viewBox="0 0 560 140">
  <title>Hostless</title><style>${fontCss}</style>
  <text x="0" y="104" font-size="128" fill="${color}">Hostless</text>
</svg>\n`;
}
function lockupH(color) {
  const c = STATES.idle;
  const { orbDefs, orbBody } = marksLib;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="160" viewBox="0 0 760 160">
  <title>Hostless</title><style>${fontCss}</style>
  <defs>${orbDefs("lk", c)}</defs>
  <g transform="translate(4 4) scale(0.296875)">${orbBody("lk", c)}</g>
  <text x="200" y="118" font-size="128" fill="${color}">Hostless</text>
</svg>\n`;
}
function lockupV(color) {
  const c = STATES.idle;
  const { orbDefs, orbBody } = marksLib;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="480" viewBox="0 0 560 480">
  <title>Hostless</title><style>${fontCss}</style>
  <defs>${orbDefs("lv", c)}</defs>
  <g transform="translate(152 0) scale(0.5)">${orbBody("lv", c)}</g>
  <text x="280" y="420" font-size="112" text-anchor="middle" fill="${color}">Hostless</text>
</svg>\n`;
}
const marksLib = await import("./marks.mjs");
write("logo/svg/hostless-wordmark-ink.svg", wordmark("#0d1a14"));
write("logo/svg/hostless-wordmark-white.svg", wordmark("#e9efe9"));
write("logo/svg/hostless-lockup-horizontal-ink.svg", lockupH("#0d1a14"));
write("logo/svg/hostless-lockup-horizontal-white.svg", lockupH("#e9efe9"));
write("logo/svg/hostless-lockup-stacked-ink.svg", lockupV("#0d1a14"));
write("logo/svg/hostless-lockup-stacked-white.svg", lockupV("#e9efe9"));

// ---- PNG marks -----------------------------------------------------------------------------
for (const size of [64, 128, 256, 512, 1024, 2048]) await png(orbSvg(), size, `logo/png/hostless-mark-${size}.png`);
await png(monoSvg({ color: "#0d1a14" }), 1024, "logo/png/hostless-mark-mono-ink-1024.png");
await png(monoSvg({ color: "#ffffff" }), 1024, "logo/png/hostless-mark-mono-white-1024.png");
await png(communitySvg(), 1024, "logo/png/hostless-community-mark-1024.png");
for (const s of Object.keys(STATES)) await png(orbSvg({ state: s }), 512, `logo/png/states/orb-${s}-512.png`);

// ---- Favicons & app icons ------------------------------------------------------------------
// Tiny sizes: the orb, slightly larger in its box, so it holds at 16px.
const tiny = orbSvg({ pad: -8 });
write("favicon/favicon.svg", orbSvg());
const icoSizes = [16, 32, 48];
const icoPngs = [];
for (const s of icoSizes) {
  const buf = await sharp(Buffer.from(tiny), { density: 300 }).resize(s, s).png().toBuffer();
  writeFileSync(out(`favicon/favicon-${s}x${s}.png`), buf);
  icoPngs.push([s, buf]);
}
writeFileSync(out("favicon/favicon.ico"), ico(icoPngs));

const onNight = (pad) => orbSvg({ bg: NIGHT, pad });
await png(onNight(56), 180, "favicon/apple-touch-icon.png");
await png(onNight(40), 192, "favicon/icon-192.png");
await png(onNight(40), 512, "favicon/icon-512.png");
await png(onNight(150), 512, "favicon/maskable-512.png"); // content inside the 80% safe zone
await png(orbSvg({ bg: MIST, pad: 40 }), 512, "favicon/icon-512-mist.png");
await png(monoSvg({ color: "#000000" }), 96, "favicon/badge-96.png");
write("favicon/safari-pinned-tab.svg", monoSvg({ color: "#000000" }));

write("favicon/site.webmanifest", JSON.stringify({
  name: "Hostless",
  short_name: "Hostless",
  description: "Communities run by an AI host, safe to meet in person.",
  start_url: "/",
  display: "standalone",
  background_color: NIGHT,
  theme_color: NIGHT,
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}, null, 2) + "\n");

write("favicon/head-snippet.html", `<!-- Hostless favicon set: copy the files in this folder to your site root -->
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="mask-icon" href="/safari-pinned-tab.svg" color="#c8f560">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#eef2ef" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#090d12" media="(prefers-color-scheme: dark)">
`);

console.log("logos + favicons written");

/** ICO container holding PNG images (supported by every current browser and Windows). */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(([s, buf], i) => {
    const o = 6 + i * 16;
    head.writeUInt8(s >= 256 ? 0 : s, o); head.writeUInt8(s >= 256 ? 0 : s, o + 1);
    head.writeUInt8(0, o + 2); head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(buf.length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, ...images.map(([, b]) => b)]);
}
