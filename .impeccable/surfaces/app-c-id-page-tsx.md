---
version: 1
slug: "app-c-id-page-tsx"
primary_target: "app/c/[id]/page.tsx"
related_targets: ["app/page.tsx","app/login/page.tsx","app/onboarding/page.tsx","app/home/page.tsx"]
---

# Surface brief: Hostless app (all screens)

Scope: landing, login, onboarding, home, community page (chat, polls, events, photos, host activity,
members, demo dock), photo dialog. Mode: Operate for the app screens; the landing is Persuade inside the
same world. Audience: hackathon judges first (demo-legible), phones first-class.

## Direction contract

THESIS: The host is a living light and members are fireflies that fall into sync with it (synchronous
fireflies of Philippine mangroves + ElevenLabs-style orb = flow state). Refuses the Discord/Slack server
rail + bot-badge arrangement where the AI host is "just another bot".

OWN-WORLD: Night-mangrove ground #090d12 (dark) / river-mist #eef2ef (light), ink #e9efe9 / #0d1a14.
Firefly lime #c8f560 is the host's colour; amber #ffb547, dusk violet #7b6cf6, lagoon teal #3dd6c6,
guard coral #ff6b5b. The host orb is the ONLY light source (conic gradient, slow rotation); everything else
is flat, separated by 1px seams, no cards-in-cards, no shadows. Every member owns one firefly hue, used
everywhere. Geist for UI, Geist Mono tabular figures for times, counts and votes. Lucide icons, 1.75 stroke,
always paired with a short label.

STORY: A visitor sees, in one glance, what the host is doing right now (orb state + icon + words), sees it
work in the chat (polls, meetups, held scams, blurred photos), and can read why in the activity feed.

FIRST VIEWPORT: Community page at 1440: 64px header (orb mark, community name, city + interests chip, Live
indicator, profile/sign-out icons). Chat column centred (max 680px) with composer pill pinned bottom.
Right column 400px: host orb stage (300px) with member motes, state line (icon + words) and sub-line,
then tabs Host activity / Members, then the feed. Demo dock: vertical icon+label pills bottom-left.
Mobile: header carries a 36px live orb; tapping opens a bottom sheet with the orb, feed and members.

FORM: Firefly Flow, candidate 3 of 7 on my list (fused with the brief-pinned orb material); seed key
2540e2f8. Signature interaction: the host orb's state machine (idle breathe, listening, thinking swirl,
planning ripple, guarding coral pulse, posting shimmer) driven by real realtime events; a member's mote
flares and drifts toward the orb when they speak; each host action sends one ripple through the stage and
lights its feed row. Motion grammar: slow exponential ease-out, ambient loops ≥6s, event bursts ≤900ms,
everything static and still legible under prefers-reduced-motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Live verification needs a running Supabase session (demo sign-in).
