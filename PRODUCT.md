# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: hackathon judges and demo viewers (Mindcraft: Human by Design Hackathon, Holy Angel University School of Computing). They watch a 3-minute demo
or click "Try the demo" (anonymous sign-in) and need to see, within seconds, what the AI host is doing and why.
Secondary: people joining a small local community in a Philippine city to meet others with shared interests.
Phones are first-class: every screen, including the host's activity, must work on mobile.

## Product Purpose

Hostless is a community platform with no human admin. Members sign up with interests, city and usual free
times, get placed into small local communities, and an AI host agent runs each one: welcoming members,
sparking conversation, planning meetups end to end, and keeping members safe.
Pitch: "Communities run by an AI host, safe to meet in person."

## Positioning

The host is an agent that acts on its own, proactively and transparently: it plans meetups even when chat is
silent (proposes time + venue options, runs the poll, confirms, sends invites and reminders), catches scams
before anyone sees them, and blurs the faces of members who opted out of photos. Every decision is logged with
its reason and shown in a live activity feed.

## Operating Context

- Flow a judge follows: landing → Try the demo → onboarding (name, city, interests, free times, photo opt-out)
  → matched community → chat with simulated members → host plans a meetup → "Send in a scammer" → scam held
  and removed → "Share a sample photo" → opted-out faces blurred.
- Simulated members (AI personas) are always labeled as simulated.
- Demo director controls (demo mode toggle, send in a scammer, share a sample photo) are shown only to the
  sandbox owner.

## Capabilities and Constraints

- Next.js 16 App Router (via vinext on Vite) + TypeScript + Tailwind v4, deployed as one Cloudflare Worker:
  D1 (SQLite, Drizzle ORM) for data, R2 for media, a Durable Object per community for live updates
  (WebSockets), Better Auth for sign-in, and a once-a-minute Cron Trigger that runs the host's heartbeat and
  background jobs (email outbox, plan lifecycle, weekly planner and wrap, spend checks, media clean-up).
- Email: Cloudflare Email Sending through the `SEND_EMAIL` binding, from `EMAIL_FROM`; owner alerts go to
  `OWNER_ALERT_EMAIL`. Without the binding (local dev, previews) mail is kept in the admin Outbox instead.
- Feature rollout: each roadmap feature sits behind a flag (admin → Features), rolled out by group.
- Meta models: Muse Spark (host reasoning + tools, safety classification, personas, interest normalization,
  venue web search), Muse Image (community banners, event invites), SAM 3.1 (face masks for photo privacy).
- Host tools/actions: replied, welcomed members, started a topic, created a poll, proposed / confirmed /
  called off a meetup, sent a reminder, followed up, flagged / removed / released a message, safety reminder,
  updated its notes; actions blocked by guardrails are shown as blocked.
- Messages can be visible, held (only the sender sees it, pending review) or removed.
- Events: status (voting, scheduled, done, cancelled), venue verified via OpenStreetMap or a cited web source
  or unverified, capacity 6–12 with waitlist, risk notes, Google Maps search link.
- Light and dark themes follow the system setting.

## Brand Commitments

- Name: Hostless. Pitch line above.
- The host is called "AI host" and is always visibly distinct from members.
- Binding direction from the user: very minimalist, very animated, an artistic take on ElevenLabs-style
  gradient orbs expressing "flow state"; the host is a living orb whose motion encodes what it is doing and
  reacts to real events (calm when idle); every action and state is understandable through an icon plus a
  short label.

## Evidence on Hand

- Seed data and personas only; no real personal data. Sample photos are AI-generated (no real people).
- Community banners and event invites are Muse Image outputs loaded at runtime.
- No testimonials, user counts, or press exist; do not invent them.

## Product Principles

1. Show the host working: every agent decision is visible, with its reason.
2. Safety is felt, not announced: holds, removals and blurs are immediate and explained in one line.
3. Members first: the host steps in when it adds something and otherwise stays quiet.
4. Honesty: simulated members, unverified venues and demo controls are always labeled.

## Accessibility & Inclusion

Respect prefers-reduced-motion (the orb still conveys state without movement). Colour is never the only
state signal: icons and labels carry meaning. Keyboard and screen-reader access for chat, polls, RSVPs and
the photo-tagging dialog.
