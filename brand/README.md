# Hostless brand kit

Open **[index.html](index.html)** in a browser for the full guidelines: logo, orb states, colour,
type, voice, templates and mockups, with a live animated orb.

Built from the product's design system ([DESIGN.md](../DESIGN.md), "Firefly Flow").

## What's here

| Folder | Contents |
|---|---|
| `logo/svg` | Orb mark, wordmarks, horizontal + stacked lockups (ink / white), one-colour marks, community mark, `states/` (8 orb states) |
| `logo/png` | Mark at 64–2048px, one-colour PNGs, state PNGs |
| `favicon` | `favicon.ico` (16/32/48), `favicon.svg`, apple-touch-icon, 192/512, maskable, badge, pinned-tab SVG, `site.webmanifest`, `head-snippet.html` |
| `assets` | `brand.css` (all tokens as CSS variables), `mockup.css`, Geist + Geist Mono variable fonts (SIL OFL) |
| `templates/social` | Link preview 1200×630, X header, LinkedIn banner, two 1080² posts, 1080×1920 story invite, avatar |
| `templates/print` | Business card front/back, A4 letterhead, A4 one-page system summary (SSECKA logo), A3 poster, meetup name badge |
| `assets/partner` | SSECKA IT Solutions logos (copied from the SSECKA brand kit) for co-branded documents |
| `templates/slides` | 16:9 deck (6 layouts), video-call background |
| `templates/email` | Table-based meetup email, signature |
| `exports` | Rendered PNGs and PDFs of every template (deck, poster, letterhead) |
| `mockups` | Seven scenes (phone app, landing page, home screen + favicon, business cards, poster wall, merch, social profile); PNGs in `mockups/png` |

## Editing and re-exporting

Templates are plain HTML. Edit the text, then from the repo root:

```
node brand/_build/build-logos.mjs   # logos, favicons (sharp)
node brand/_build/render.mjs        # all templates + mockups (Playwright)
node brand/_build/render.mjs social # only files whose path contains "social"
```

If Playwright's bundled Chromium is missing, set `CHROME_PATH` to any Chrome/Chromium executable,
or the script falls back to installed Chrome or Edge.

## Notes

- The orb SVG uses only radial gradients and blur (no conic gradients), so it opens in Figma,
  Illustrator and any SVG renderer.
- Wordmark and lockup SVGs embed Geist as a web font. For print vendors that need outlines,
  open the SVG in Figma or Illustrator and outline the text.
- Email templates reference local images. Host them and replace each `src` with an absolute
  `https://` URL before sending.
- Sample names, venues and dates in templates are placeholders. Don't publish invented user
  counts, testimonials or press.
