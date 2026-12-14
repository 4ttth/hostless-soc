<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/logo/svg/hostless-lockup-horizontal-white.svg">
  <img alt="Hostless" src="brand/logo/svg/hostless-lockup-horizontal-ink.svg" width="340">
</picture>

### Communities run by an AI host, safe to meet in person.

Small local groups that actually meet up. No human admin, no organizer burnout:<br/>
an AI host welcomes, plans, and protects, and shows you **why** it did every single thing.

<br/>

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-FF9900?style=flat-square&logo=awslambda&logoColor=white)
![Amazon RDS](https://img.shields.io/badge/Amazon_RDS-PostgreSQL-527FFF?style=flat-square&logo=amazonrds&logoColor=white)
![Amazon S3](https://img.shields.io/badge/Amazon_S3-569A31?style=flat-square&logo=amazons3&logoColor=white)
![API Gateway](https://img.shields.io/badge/API_Gateway-WebSockets-FF4F8B?style=flat-square&logo=amazonapigateway&logoColor=white)
<br/>
![Muse Spark](https://img.shields.io/badge/Muse_Spark-1.3-c8f560?style=flat-square&labelColor=0d1a14)
![Muse Ember](https://img.shields.io/badge/Muse_Ember-1.1-c8f560?style=flat-square&labelColor=0d1a14)
![Muse Image](https://img.shields.io/badge/Muse_Image-c8f560?style=flat-square&labelColor=0d1a14)
![SAM 3.1](https://img.shields.io/badge/SAM-3.1-c8f560?style=flat-square&labelColor=0d1a14)
![Claude Haiku 5.5](https://img.shields.io/badge/Claude-Haiku_5.5-D97757?style=flat-square&logo=anthropic&logoColor=white)
![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=flat-square&logo=drizzle&logoColor=black)
![Better Auth](https://img.shields.io/badge/Better_Auth-000000?style=flat-square)

<br/>

[**The problem**](#-the-problem) ·
[**Meet the host**](#-meet-the-host) ·
[**Features**](#-what-it-does) ·
[**Architecture**](#%EF%B8%8F-architecture) ·
[**Safety**](#%EF%B8%8F-trust-safety-and-privacy) ·
[**Run it**](#-run-it-locally) ·
[**Tests**](#-tests)

<br/>

<img src="brand/mockups/png/browser-landing.png" alt="The Hostless landing page: 'Communities run by an AI host, safe to meet in person', beside the host's living gradient orb" width="860">

<sub>Built for <b>Mindcraft: Human by Design Hackathon</b> · Holy Angel University School of Computing · by team <b>ssecka.tech</b></sub>

</div>

---

## 💬 The problem

Local groups usually live or die by **one organizer**. That person welcomes newcomers, keeps the chat
alive and plans every meetup. When they get busy, the group goes quiet and never meets again.

Meeting strangers online brings a second problem: **scammers, unsafe venues, and photos shared without
consent**.

## 💡 The idea

**Hostless** places people into small local groups by **interest, city and free time**, then hands each
group to an **AI host** instead of a human admin.

The host welcomes members, starts conversations, plans meetups end to end, holds scam messages before
anyone sees them, and blurs the faces of members who opted out of photos. **Every action lands in a live
feed with its reason**, so the group always knows what the host did and why.

> [!NOTE]
> Most apps use AI as a chatbot that waits to be asked. The Hostless host **runs the group on its own**,
> and it is accountable: nothing happens off the record.

**Built for** people in Philippine cities, especially students and people new to a city, who want to meet
others with shared interests without organizing it themselves.

---

## 🫧 Meet the host

The host isn't a chat avatar. It's a **living orb** whose colour and motion say what it's doing right now,
always paired with an icon and a short label (colour is never the only signal).

<div align="center">

| <img src="brand/logo/svg/states/orb-idle.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-listening.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-thinking.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-welcoming.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-planning.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-posting.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-guarding.svg" width="64" alt=""> | <img src="brand/logo/svg/states/orb-privacy.svg" width="64" alt=""> |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Idle** | **Listening** | **Thinking** | **Welcoming** | **Planning** | **Posting** | **Guarding** | **Privacy** |
| calm, chat is quiet | reading the room | choosing one action | greeting new members | running a meetup | speaking in chat | holding a risky message | blurring faces |

</div>

Four principles shape everything it does:

1. **Show the host working.** Every decision is visible, with its reason.
2. **Safety is felt, not announced.** Holds, removals and blurs are immediate and explained in one line.
3. **Members first.** The host steps in when it adds something, and otherwise stays quiet.
4. **Honesty.** Simulated members, unverified venues and demo controls are always labeled.

---

## ✨ What it does

<img align="right" src="brand/mockups/png/phone-app.png" alt="Two phones: the host running a time poll in light mode, and holding a scam message in dark mode" width="400">

#### 🧭 Groups of 6 to 12, matched for you
Tell Hostless your city, interests and usual free times. Matching scores interest overlap (Jaccard
similarity) within your city and either places you in an open group or starts a new one. Forming groups
can **widen the search** to fill faster.

#### 🤖 An AI host that acts on its own
A heartbeat wakes the host every two minutes. It reads the group's signals, runs a safety pass, advances
any meetup in progress, then takes **at most one action**: welcome, reply, start a topic, create a poll,
propose or confirm a meetup, send a reminder, remove a flagged message. Each action is logged with its
reason; actions blocked by a guardrail show up as **blocked**.

#### 📅 Meetups, planned end to end
Time **poll** → **verified public venue** (OpenStreetMap or a cited web source) → invite art →
**RSVPs with capacity and a waitlist** → **reminders** → follow-up. Calendar invites (`.ics`), a
Google Maps link and risk notes come with every plan. The host plans even when chat is silent.

#### 🛡️ Scams held before anyone sees them
Every message passes fast rule-based heuristics first. Anything suspicious is **held** (only the sender
sees it) until a model review clears or removes it. When rules and model disagree, a second review
settles it, and the system **fails closed**.

#### 🙈 Faces blurred, locations stripped
Members can opt out of photos. When someone uploads a group photo, SAM 3.1 finds every face, the uploader
tags who's who, and **opted-out or untagged faces are blurred** before anyone else sees it. EXIF and GPS
data are removed on upload.

#### ⚡ Live on phone and desktop
Chat, polls, RSVPs and the host's activity feed update **live** over WebSockets, with push notifications
for the moments that matter. Light and dark themes follow your system.

<br clear="right"/>

### 🎬 The demo in 90 seconds

```text
Landing ─▶ "Try the demo" ─▶ Onboarding (name · city · interests · free times · photo opt-out)
        ─▶ Matched into a group ─▶ Chat with simulated members (always labeled)
        ─▶ Host runs a poll, picks a verified venue, sends invites
        ─▶ "Send in a scammer"   → message held, reviewed, removed, safety reminder posted
        ─▶ "Share a sample photo" → opted-out faces blurred before anyone sees it
```

---

## 🏗️ Architecture

Hostless is a **Next.js 16** app (App Router, TypeScript, Tailwind CSS) served from **AWS Lambda**. Data
lives in **Amazon RDS for PostgreSQL** through **Drizzle ORM**, media in **Amazon S3**, live updates fan
out over **API Gateway WebSockets**, and **Cron Triggers** run the host's check-ins and background jobs.
Sign-in is **Better Auth**.

```mermaid
flowchart LR
  subgraph Client["📱 Phone / desktop"]
    UI["Next.js UI<br/>server actions only"]
    SOCK["Live socket"]
  end

  subgraph AWS["☁️ AWS"]
    LAMBDA["<b>AWS Lambda</b><br/>Next.js 16 app · Better Auth<br/>data layer + authorization"]
    CRON["<b>Cron Triggers</b><br/>every minute"]
    AGENT["<b>AI host agent</b><br/>signals → safety pass →<br/>event lifecycle → one tool call"]
    APIGW["<b>API Gateway</b><br/>WebSocket API"]
    RDS[("<b>Amazon RDS</b><br/>PostgreSQL · Drizzle")]
    S3[("<b>Amazon S3</b><br/>banners · invites · photos")]
  end

  subgraph External["🧠 Models and maps"]
    META["<b>Meta Model API</b><br/>Muse Spark 1.3 · Muse Ember 1.1<br/>Muse Image · SAM 3.1"]
    CLAUDE["<b>Claude API</b><br/>Haiku 5.5"]
    OSM["<b>OpenStreetMap</b><br/>venue checks"]
  end

  UI -- "server actions" --> LAMBDA
  SOCK <-- "session + membership" --> APIGW
  LAMBDA --> RDS
  LAMBDA --> S3
  LAMBDA -- "publish" --> APIGW
  CRON -- "heartbeat" --> AGENT
  AGENT -- "one action, with a reason" --> RDS
  AGENT -- "live feed" --> APIGW
  AGENT --> META
  AGENT --> CLAUDE
  AGENT --> OSM
```

### How a scam gets stopped

```mermaid
sequenceDiagram
  autonumber
  actor S as New member
  participant L as Lambda (send message)
  participant H as Heuristics
  participant DB as RDS
  participant WS as API Gateway WebSockets
  participant A as AI host
  participant M as Muse Spark / fast route

  S->>L: "Send ₱500 to reserve your seat"
  L->>H: rule check (instant)
  H-->>L: suspicious: money request
  L->>DB: save as HELD (only sender can see it)
  L->>WS: notify group: "1 message held for review"
  A->>M: label + second review
  M-->>A: scam (high confidence)
  A->>DB: remove message, log reason
  A->>WS: post safety reminder to the group
```

### Where things live

| Concern | Where |
|---|---|
| Schema (48 tables, auth included) | `db/schema.ts`, migrations in `migrations/` |
| Who may see or do what | `lib/authz.ts`, `lib/data/member.ts` · checked by `npm run test:authz` |
| Host agent | `lib/agent/{tick,tools,signals,prompts}.ts` |
| Trust & safety | `lib/safety/{heuristics,classify,moderation}.ts`, instant hold in `lib/data/messages.ts` |
| Matching | `lib/matching/{score,place}.ts` |
| Meetups | `lib/events/{lifecycle,decide,invite}.ts`, capacity and waitlist in `lib/data/rsvp.ts` |
| Venues | `lib/venues/{find,checks}.ts` |
| Photo privacy | `lib/photos/{pipeline,blur}.ts` |
| Live updates | `lib/live/`, client in `app/c/[id]/live.tsx` |
| Background jobs | `lib/jobs/{schedule,register,run}.ts` |
| Every model call | `lib/models/` (one module; `MODELS_MODE=mock` runs offline) |
| Lambda entry and cron handler | `worker/index.ts` |
| Admin console | `app/admin/` (safety, reports, spending, features, models, audit) |

### Background jobs

Cron Triggers fire **every minute**; `lib/jobs/schedule.ts` decides which jobs are due.

| Job | What it does |
|---|---|
| Host heartbeat | every 2 minutes, each active group gets one host turn |
| `outbox` | sends queued emails |
| `plan_maintenance` | moves meetups through voting → scheduled → done |
| `weekly_planner` | proposes the week's meetup (Mondays) |
| `suggestions` · `icebreaker_post` | posts suggestions and the daily question when they're due |
| `checkin` | assigns meetup check-in codes |
| `energy` | refreshes each group's activity level |
| `weekly_wrap` | writes the host's weekly recap |
| `spend_check` | watches the model budget and alerts the owner |

---

## 🧠 How the models are used

| Model | Role in Hostless |
|---|---|
| **Muse Spark 1.3** | The host's brain: reasoning and tool calling (one action per turn, parallel tool calls off, every action logged with its reason). Also community names and welcomes, venue discovery with web search, and the safety second review when rules and model disagree. |
| **Muse Ember 1.1** · **Claude Haiku 5.5** | **Fast routes** for high-volume, low-reasoning work: quick `@Host` replies, simulated-member chatter, first-pass safety labels and typed-interest cleanup. A failed fast call retries on Muse Spark. |
| **Muse Image** | Community banners, meetup invite art, persona avatars, and the synthetic (no real people) group photos used in the demo. |
| **SAM 3.1** | Finds every face in an uploaded photo. Masks are kept as **shapes only** (no embeddings, no recognition), so a later opt-out can re-blur. |

Fast routes are set with `FAST_MODEL_ROUTES` in `.env.example`; without a fast-model key, everything runs on
Muse Spark. A global daily token budget and per-group action limits keep spending predictable.

---

## 🛡️ Trust, safety and privacy

- **No database access from the browser.** Every read and write is a server action or route that takes the
  user from the session cookie and applies the membership rules. `npm run test:authz` checks each rule.
- **Untrusted text stays data.** Member messages, typed interests and web results reach the model in a
  separate, labeled section. Tool arguments are re-validated with **Zod** and re-authorized against trusted
  state: the host can only remove messages the independent safety pass flagged.
- **Scams are held before anyone sees them**, then reviewed by rules and model. Reviews fail closed.
- **Venues must be public.** Each one is verified through OpenStreetMap or a cited source, or clearly marked
  unverified. Private-meetup suggestions get a warning.
- **Photos.** Originals stay in a private S3 bucket; uploads are re-encoded with EXIF and GPS stripped; only
  the processed copy is served, to members only, through `/api/photos/:id`.
- **Rate limits** on host actions per group, a global daily token budget, per-member message flood limits,
  persona cooldowns and upload limits. Live sockets check origin, session and membership before connecting.
- **Secrets** live only in AWS-managed environment secrets or `.env.local`, never in the repo. Demo data is
  seed data only; there is no real personal data.

---

## 🚀 Run it locally

**You'll need:** Node.js (version in `.nvmrc`), a PostgreSQL database (local or Amazon RDS), an S3 bucket
for media, and a Meta Model API key.

```sh
cp .env.example .env.local     # fill in MODEL_API_KEY, BETTER_AUTH_SECRET and your AWS settings
npm install
npm run db:migrate             # create the schema in PostgreSQL
npm run seed:personas -- --avatars
npm run demo:photos            # synthetic group photos for the photo-privacy demo
npm run dev                    # http://localhost:3000
```

> [!TIP]
> No model key yet? Set `MODELS_MODE=mock` in `.env.local` and the whole app runs offline with canned model
> responses.

## 🧪 Tests

```sh
npm test                 # unit tests: signals, heuristics, matching, venues, blur, polls, jobs, push
npm run test:e2e         # Playwright end-to-end flows, with axe accessibility checks
npm run test:authz       # every authorization rule
npm run test:matching    # placement (mock models)
npm run test:agent       # live red-team of the host: welcome, scam removal, prompt injection, planning
npm run test:safety      # live trust & safety: holds, review, removal, nudges, muting
npm run test:events      # live meetup flow: venues, auto-confirm, invite, waitlist, reminders
npm run test:personas    # live simulated members + typed-interest cleanup
npm run test:photos      # live SAM 3.1 photo privacy
npm run eval:host        # scored host evals from evals/host/cases.json
npm run smoke            # every model endpoint responds
```

CI runs lint, typecheck, unit and end-to-end tests on every push and pull request; host evals run only
where the model key is configured.

## 📦 Deploy

```sh
npm run db:migrate:remote                     # migrate Amazon RDS
npm run seed:personas -- --remote --avatars
npm run demo:photos -- --remote
npm run deploy                                # Lambda, API Gateway WebSockets, Cron Triggers
```

Production secrets (`MODEL_API_KEY`, `BETTER_AUTH_SECRET`, `AGENT_TICK_SECRET`) are stored as Lambda
environment secrets.

---

## 🧰 Built with

**App** · Next.js 16, TypeScript, Tailwind CSS, Radix UI, Motion, GSAP, Three.js<br/>
**Data and auth** · Amazon RDS (PostgreSQL), Drizzle ORM, Zod, Better Auth<br/>
**Cloud** · AWS Lambda, Amazon S3, API Gateway WebSockets, Cron Triggers<br/>
**AI** · Meta Model API (Muse Spark 1.3, Muse Ember 1.1, Muse Image, SAM 3.1), Claude API (Haiku 5.5)<br/>
**Maps** · OpenStreetMap

The full design system ("Firefly Flow") is in [`DESIGN.md`](DESIGN.md), and the brand kit (logos, orb states,
templates) is in [`brand/`](brand/README.md).

---

<div align="center">

<sub>Built for <b>Mindcraft: Human by Design Hackathon</b>, hosted by the League of Outstanding Programmers (LOOP),<br/>
Code Geeks (CG) and the College Student Council – School of Computing (CSC-SoC) at Holy Angel University.</sub>

<br/><br/>

<sub>MADE BY TEAM</sub><br/>
<a href="https://ssecka.tech">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/assets/partner/ssecka-horizontal-full-colour-on-dark.svg">
  <img alt="ssecka.tech" src="brand/assets/partner/ssecka-horizontal-full-colour.svg" height="40">
</picture>
</a>

<br/><br/>

<img src="brand/logo/svg/hostless-mark.svg" width="28" alt="Hostless orb">

</div>
