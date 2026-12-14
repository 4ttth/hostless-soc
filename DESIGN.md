---
name: Hostless
description: Communities run by an AI host, safe to meet in person.
colors:
  ground: "#eef2ef"
  raised: "#ffffff"
  seam: "#d5ddd8"
  seam-strong: "#bcc8c1"
  ink: "#0d1a14"
  ink-2: "#44544c"
  ink-3: "#56665e"
  host: "#c8f560"
  host-ink: "#3a6300"
  on-host: "#0d1a05"
  guard: "#e0483a"
  guard-ink: "#b02a1d"
  guard-wash: "#fbe3e0"
  ok-ink: "#1d6b5e"
  ground-dark: "#090d12"
  raised-dark: "#0e141a"
  seam-dark: "#1a232c"
  seam-strong-dark: "#29353f"
  ink-dark: "#e9efe9"
  ink-2-dark: "#a3b3aa"
  ink-3-dark: "#7f8f87"
  host-ink-dark: "#c8f560"
  guard-dark: "#ff6b5b"
  guard-ink-dark: "#ff8f80"
  guard-wash-dark: "#2a1412"
  ok-ink-dark: "#5fe0cf"
  ff-amber: "#f2a531"
  ff-teal: "#26bfae"
  ff-violet: "#6a5ae6"
  ff-pink: "#e66fb8"
  ff-sky: "#3f9ee8"
  ff-mint: "#4cc584"
  ff-gold: "#d8b21f"
  ff-amber-dark: "#ffb547"
  ff-teal-dark: "#3dd6c6"
  ff-violet-dark: "#8b7cff"
  ff-pink-dark: "#ff8fd1"
  ff-sky-dark: "#5ab8ff"
  ff-mint-dark: "#7be0a1"
  ff-gold-dark: "#f5d04c"
typography:
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: "-0.035em"
    fontFeature: "\"ss01\", \"cv11\""
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  title-lg:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  caption:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.33
  figure:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    letterSpacing: "-0.01em"
    fontFeature: "\"tnum\""
rounded:
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  full: "9999px"
spacing:
  1: "4px"
  1.5: "6px"
  2: "8px"
  2.5: "10px"
  3: "12px"
  3.5: "14px"
  4: "16px"
  5: "20px"
  6: "24px"
  7: "28px"
  8: "32px"
  header: "64px"
  chat-column: "680px"
  host-panel: "400px"
components:
  button-primary:
    backgroundColor: "{colors.host}"
    textColor: "{colors.on-host}"
    rounded: "{rounded.full}"
    padding: "14px 24px"
  button-primary-compact:
    backgroundColor: "{colors.host}"
    textColor: "{colors.on-host}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "14px 24px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "6px 12px"
  button-quiet-hover:
    textColor: "{colors.ink}"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "6px 14px"
  chip-selected:
    backgroundColor: "{colors.host}"
    textColor: "{colors.on-host}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "6px 14px"
  demo-pill:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink-2}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "6px 14px 6px 10px"
  input:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "10px 14px"
  composer:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    padding: "6px"
  card:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.2xl}"
    padding: "16px"
  poll-option:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "10px 14px"
  feed-icon-tile:
    textColor: "{colors.host-ink}"
    rounded: "{rounded.lg}"
    size: "28px"
  feed-icon-tile-guard:
    backgroundColor: "{colors.guard-wash}"
    textColor: "{colors.guard-ink}"
    rounded: "{rounded.lg}"
    size: "28px"
  safety-notice:
    backgroundColor: "transparent"
    textColor: "{colors.guard-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
  dialog:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.3xl}"
---

# Design System: Hostless

## Overview

**Creative North Star: "Firefly Flow"**

The AI host is a living light and the members are fireflies that fall into sync with it, after the synchronous fireflies of Philippine mangroves. Everything on the page is flat ground, 1px seams and ink; the host orb is the only light source. Its colour and tempo say what the host is doing right now, and the words beside it say the same thing for anyone who cannot or will not watch it move.

The world comes in two schemes that follow the system setting: river mist by day (pale green-grey ground, deep green-black ink) and night mangrove after dark (near-black blue ground, pale ink). Density is calm and conversational: one centred chat column, one host column, generous vertical gaps, small type for metadata. Motion is slow and exponential. Ambient loops run at six seconds or longer; event bursts (a ripple, a mote flare, a lit feed row) finish within 900ms, and every state remains legible and still under reduced motion.

The arrangement refuses the chat-server pattern where the AI is "just another bot" with a badge in a member list. The host has its own stage, its own colour, and its own column of reasons.

**Key Characteristics:**
- One moving light per screen: the host orb. Small inline orbs are still.
- Flat surfaces separated by 1px seams; no card shadows, no cards inside cards.
- Firefly lime belongs to the host alone; guard coral belongs to safety alone.
- Every member keeps one firefly hue everywhere (avatar ring, orb mote, photo tag).
- Every icon travels with a short visible label.
- Figures (times, counts, votes) set in Geist Mono tabular; everything else in Geist.

## Colors

A near-neutral green-tinted ground carrying one electric lime for the host, one coral for safety, and a dealt set of firefly hues for people.

### Primary
- **Firefly Lime** (host): the host's own colour, identical in both schemes. Fills primary buttons, selected chips and RSVP choices, the selected-tab underline, poll result bars (24% mix), feed icon tiles (22% mix), the new-row light (18% mix) and text selection (55% mix). Text on it is always On-Host.
- **Mangrove Moss** (host-ink / host-ink-dark): lime as text and line on the ground. The "AI host" name, section icons, selected poll borders, the focus outline and the caret. In dark it becomes the lime itself.
- **Seed Black** (on-host): text and icons on lime fills.

### Secondary
- **Guard Coral** (guard / guard-dark): the safety signal. Dashed outlines of removed and held messages (50% alpha), the excerpt rule in a removal row, the guard row light (16% mix).
- **Ember Ink** (guard-ink / guard-ink-dark): safety text: errors, blocked actions, risk notes, the guarding status line, faces that will be blurred.
- **Coral Wash** (guard-wash / guard-wash-dark): the background of guard and blocked feed icon tiles.

### Tertiary
- **Lagoon Ink** (ok-ink / ok-ink-dark): positive verification only: a verified venue, a face that stays visible.
- **Firefly hues** (ff-amber, ff-teal, ff-violet, ff-pink, ff-sky, ff-mint, ff-gold, each with a brighter dark-scheme twin): dealt to members in sorted-id order so neighbours never share one until the palette runs out. Used as avatar rings (2px), initial-avatar washes (14% mix), orb motes and the landing legend.

### Neutral
- **River Mist / Night Mangrove** (ground / ground-dark): the page, dialogs and the mobile host sheet.
- **Paper / Deep Pool** (raised / raised-dark): fields, the composer pill, demo pills, image placeholders. One step off ground, never a shadowed card.
- **Seam** (seam / seam-dark): every 1px divider and resting border.
- **Strong Seam** (seam-strong / seam-strong-dark): hover borders, dashed "add your own" box, scrollbar thumb, the colourless hue for system rows.
- **Ink, Ink 2, Ink 3**: primary text; secondary text (reasons, descriptions, quiet buttons); tertiary text (timestamps, hints, "simulated" labels).

### Named Rules
**The Host Owns Lime Rule.** Lime and coral are never dealt to a member. A member's colour must never read as a host action or a safety signal.

**The One Hue Per Person Rule.** A member's firefly hue is assigned once per roster and reused on every surface that shows them. Never pick a hue per component.

**The Orb Keeps Its Own Light Rule.** The orb's state palettes use the bright night-scheme hues in both schemes; it is the light, not a surface, so it does not darken for river mist.

## Typography

**Display Font:** Geist (with ui-sans-serif, system-ui)
**Body Font:** Geist (with ui-sans-serif, system-ui)
**Label/Mono Font:** Geist Mono (with ui-monospace), figures only

**Character:** One quiet geometric sans in two weights (400 and 600) carries everything; stylistic sets ss01 and cv11 are on globally. Geist Mono appears only where a number needs to line up or tick.

### Hierarchy
- **Display** (600, 3.25rem from 640px, 2.375rem below; line-height 1.06; -0.035em): the landing pitch only, max 21ch, balanced.
- **Headline** (600, 2.5rem from 640px, 2rem below; -0.03em): the single heading of onboarding and home.
- **Title Large** (600, 1.375rem, -0.025em): the host status line under the orb stage.
- **Title** (600, 1.0625rem, -0.025em): wordmark, community name in the header, event titles.
- **Body** (400, 1rem, 1.5): chat messages and fields. Landing lede at 1.125rem, max 56ch.
- **Body Small** (400, 0.9375rem): composer text and the community description.
- **Label** (400 or 600, 0.875rem): buttons, chips, feed labels and reasons, metadata rows.
- **Caption** (400, 0.75rem): timestamps, vote totals, hints, demo pills.
- **Figure** (Geist Mono, tabular-nums, -0.01em): times, counts, votes, face numbers, "4/8".

### Named Rules
**The Mono Means Number Rule.** Geist Mono is reserved for figures. Never set words, labels or headings in it.

**The Two Weights Rule.** Hierarchy comes from size and 600 weight, not from uppercase, tracking-out or extra weights. Bold (700) appears only in the numbered face badges.

## Layout

The community page is a full-height flex shell: a 64px header with a 1px bottom seam, then a chat column and, from 1024px, a fixed 400px host column behind a 1px left seam (28px side padding, 32px top). The chat column is centred at max 680px with 16px side padding (32px from 640px); messages stack with a 20px gap, and consecutive messages from one member collapse under a single avatar and name. The composer is pinned at the bottom of the chat column.

Below 1024px the host column becomes a full-width strip under the header (30px live orb, compact status line, "Host" label) that opens the same stage, tabs and account links in a bottom sheet at 88dvh. The demo dock sits as a horizontal pill row above the composer and floats as a vertical stack at the bottom left from 1500px.

Entry screens (landing, home) are single centred columns; onboarding is a two-column grid from 1024px (orb aside, sticky; form max 40rem). Section breaks are 1px seams with 28px of space above, not boxes. The landing legend is a seam-ruled grid: 1, 2 then 4 columns.

## Elevation & Depth

The system is flat. No surface carries a drop shadow; depth comes from the ground/raised tonal step and 1px seams. The only box-shadow in the build is the 2px inset lime underline on the selected tab, an indicator rather than elevation. Light itself is the depth cue: the orb's conic core, drifting blurred blobs, a white specular sheen, a soft halo (22% of its lead colour) and ripples that expand to 1.55x and fade. Modals sit on a black backdrop at 50-55% rather than lifting.

### Named Rules
**The Only Light Rule.** The host orb is the only element that glows, gradients or blurs. Everything else stays flat ink on ground.

**The One Moving Light Rule.** Only one orb animates per screen. Header marks and orbs beside host messages render still.

## Shapes

Round and soft. Every actionable control is a full pill: buttons, chips, demo pills, the composer, quiet header links. Containers step up in radius with size: 8px for feed icon tiles and inline safety notices, 12px for fields and poll options, 16px for cards, banners and the opt-out choice, 24px for dialogs and the top of the mobile sheet. Avatars and motes are circles; face markers in the photo dialog are 40%-radius soft squares. Dashed borders mean "not settled": held and removed messages, and the "add your own interest" box.

## Components

### Buttons
Soft, confident pills that press in rather than lift.
- **Shape:** full pill (9999px).
- **Primary:** Firefly Lime fill, On-Host text, 600 weight, 14px 24px on entry screens; 40px high with 16px side padding inside the composer. Icon (ArrowRight, Send, Users) at stroke 2 sits beside the label.
- **Hover / Focus:** landing primary scales to 1.03 (0.98 on press) on the flow ease over 300ms; form primaries dim to 90% opacity; disabled at 40-60% opacity. Focus is the global 2px Mangrove Moss outline at 2px offset.
- **Secondary:** transparent with a 1px seam border, 500 weight, same padding; border strengthens on hover.
- **Quiet:** icon plus label in Ink 2 at label size, 6px 12px; text turns Ink on hover. Used for Sign in, Profile, Sign out, Close.

### Chips
- **Style:** full pill, 1px seam border, 6px 14px, label size.
- **State:** selected fills lime with On-Host text, 500 weight and a leading check; unselected strengthens its border on hover. The same pattern drives free-time picks and RSVP choices.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** transparent on ground; image areas and placeholders use raised.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px seam; internal splits are 1px seams.
- **Internal Padding:** 16px. Poll and event cards attach under the host message that created them, never nested in another card.

### Inputs / Fields
- **Style:** raised background, 1px seam border, 12px radius, 10px 14px padding, body size. Login fields carry a leading Ink 3 icon inside the field.
- **Focus:** border shifts to Mangrove Moss (host-ink); caret is Mangrove Moss.
- **Error / Disabled:** errors appear as a label-size Ember Ink line below, with a shield icon in the chat.

### Navigation
- **Header:** 64px, still 24px orb mark, community name at Title, city and interests in Ink 3 behind a map pin (hidden below 768px), a "Live" dot and quiet account links (moved into the host sheet on phones).
- **Tabs:** equal-width, icon plus label, Ink 2 at rest; selected is Ink with a 2px inset lime underline; Members carries a mono count.

### Host Orb (signature)
A conic gradient of three state colours, rotating (18s idle down to 5s thinking), breathing between 0.97 and 1.03 over 6s, with three blurred drifting blobs, a specular sheen and an optional halo. Eight states (idle, listening, thinking, planning, guarding, posting, welcoming, privacy) each set the three colours and tempo; colour changes cross-fade over 900ms. With members, the orb takes the inner 58% of its stage and motes orbit on two faint rings, blinking in phase with its breath; a speaking member's mote flares to 1.9x and drifts toward the orb, and the viewer's own mote carries a ring. Each host action sends one double ripple. The status line beneath always pairs a state icon with words ("Planning a meetup") and a sub-line; the orb itself carries an aria-label.

### Host Activity Feed
Rows on a three-column grid (28px icon tile, label, mono time) divided by 1px seams, 14px vertical padding. The tile is a lime wash with Mangrove Moss icon, or Coral Wash with Ember Ink for guard and blocked actions. The reason follows in Ink 2; removal rows quote the excerpt behind a 1px coral rule. A new row lights in lime (or coral) and fades over 2.4s.

### Chat Message
Avatar (32px, hue ring) or still 32px orb for the host; name at label 600 ("AI host" in Mangrove Moss) with an icon-plus-label action tag and a mono timestamp; body below. Simulated members carry a Sparkles "simulated" tag. Removed and held messages show a dashed coral notice with a shield icon. System rows are centred caption text between two seams. New messages rise in (10px, 4px blur) over 600ms.

## Do's and Don'ts

### Do:
- **Do** pair every lucide icon with a short visible label, at stroke 1.75 (stroke 2 on lime-filled buttons).
- **Do** use the flow ease (cubic-bezier(0.16, 1, 0.3, 1)) for every transition; ambient loops of 6s or longer, event bursts of 900ms or less.
- **Do** separate regions with 1px seams and the ground/raised step.
- **Do** deal member colours through the roster so each person keeps one firefly hue on every surface.
- **Do** set every time, count and vote in Geist Mono tabular figures.
- **Do** give every animated element a still, fully legible reduced-motion state.

### Don't:
- **Don't** add drop shadows, glows or gradients to cards, buttons or panels; the orb is the only light.
- **Don't** hand Firefly Lime or Guard Coral to a member, or use coral for anything but safety.
- **Don't** animate more than one orb per screen.
- **Don't** nest cards inside cards.
- **Don't** show an icon-only control or a state communicated by colour or motion alone.
- **Don't** set labels or headings in Geist Mono, uppercase or tracked-out type.
