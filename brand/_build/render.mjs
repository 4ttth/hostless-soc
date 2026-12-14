// Renders every HTML template and mockup to PNG (and print pieces to PDF) with Playwright Chromium.
// Run from the repo root: node brand/_build/render.mjs [filter]
import { chromium } from "playwright";
import { join, dirname } from "node:path";
import { mkdirSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const filter = process.argv[2] ?? "";

// [source html, width, height, output png, options]
// `each`: screenshot every element matching the selector to its own numbered file.
// `pdf`: also print a PDF of the page at the given size.
const JOBS = [
  ["templates/social/og-image.html", 1200, 630, "exports/social/og-image-1200x630.png"],
  ["templates/social/x-header.html", 1500, 500, "exports/social/x-header-1500x500.png"],
  ["templates/social/linkedin-banner.html", 1584, 396, "exports/social/linkedin-banner-1584x396.png"],
  ["templates/social/ig-post-announcement.html", 1080, 1080, "exports/social/ig-post-announcement-1080.png"],
  ["templates/social/ig-post-host-action.html", 1080, 1080, "exports/social/ig-post-host-action-1080.png"],
  ["templates/social/ig-story-meetup.html", 1080, 1920, "exports/social/ig-story-meetup-1080x1920.png"],
  ["templates/social/profile-avatar.html", 800, 800, "exports/social/profile-avatar-800.png"],
  ["templates/print/business-card-front.html", 1050, 600, "exports/print/business-card-front.png", { scale: 2 }],
  ["templates/print/business-card-back.html", 1050, 600, "exports/print/business-card-back.png", { scale: 2 }],
  ["templates/print/letterhead.html", 794, 1123, "exports/print/letterhead-a4.png", { pdf: { format: "A4" } }],
  ["templates/print/poster.html", 1191, 1684, "exports/print/poster-a3.png", { pdf: { width: "297mm", height: "420mm" } }],
  ["templates/print/name-badge.html", 1200, 900, "exports/print/name-badge.png"],
  ["templates/slides/deck.html", 1920, 1080, "exports/slides/slide.png", { each: ".slide", pdf: { width: "1920px", height: "1080px" } }],
  ["templates/slides/virtual-background.html", 1920, 1080, "exports/slides/virtual-background-1920x1080.png"],
  ["templates/email/newsletter.html", 720, 1400, "exports/email/newsletter-preview.png", { full: true }],
  ["templates/email/signature.html", 640, 220, "exports/email/signature-preview.png"],
  ["mockups/phone-app.html", 1600, 1200, "mockups/png/phone-app.png"],
  ["mockups/browser-landing.html", 1600, 1200, "mockups/png/browser-landing.png"],
  ["mockups/business-cards.html", 1600, 1200, "mockups/png/business-cards.png"],
  ["mockups/home-screen.html", 1600, 1200, "mockups/png/home-screen.png"],
  ["mockups/poster-wall.html", 1600, 1200, "mockups/png/poster-wall.png"],
  ["mockups/merch.html", 1600, 1200, "mockups/png/merch.png"],
  ["mockups/social-profile.html", 1600, 1200, "mockups/png/social-profile.png"],
];

// Use the installed browser if the bundled one is missing (CHROME_PATH overrides).
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  .catch(() => chromium.launch({ channel: "chrome" }))
  .catch(() => chromium.launch({ channel: "msedge" }));
for (const [src, w, h, dest, opt = {}] of JOBS) {
  if ((filter && !src.includes(filter)) || !existsSync(join(root, src))) continue;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: opt.scale ?? 1 });
  await page.goto(pathToFileURL(join(root, src)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const file = join(root, dest);
  mkdirSync(dirname(file), { recursive: true });
  if (opt.each) {
    const els = await page.$$(opt.each);
    for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: file.replace(/\.png$/, `-${String(i + 1).padStart(2, "0")}.png`) });
  } else {
    await page.screenshot({ path: file, fullPage: !!opt.full });
  }
  if (opt.pdf) await page.pdf({ path: file.replace(/(-\d+x\d+)?\.png$/, ".pdf").replace(/slide\.pdf$/, "hostless-deck.pdf"), printBackground: true, ...opt.pdf });
  await page.close();
  console.log("✓", dest);
}
await browser.close();
