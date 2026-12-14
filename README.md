# Hostless

Communities run by an AI host, safe to meet in person.

Hostless places people into small local groups by interests and city. Each group has no human
admin: an AI host welcomes members, sparks conversation, plans meetups end to end (time poll,
real public venues, invite art, RSVPs with a waitlist, reminders, follow-up), and keeps members
safe (scam holds, prompt-injection-proof moderation, private-meetup warnings, photo privacy).
Every host decision is shown live in an activity feed with its reason.

Built for **Mindcraft: Human by Design Hackathon**, hosted by the League of Outstanding Programmers (LOOP),
Code Geeks (CG) and the College Student Council – School of Computing (CSC-SoC) at the Holy Angel University
School of Computing. Powered by **Muse Spark**, **Muse Image** and **SAM 3.1**.

## Architecture

One Cloudflare Worker runs the whole app: the Next.js App Router UI (via [vinext](https://github.com/cloudflare/vinext)),
the API, a Durable Object per community for live updates, and the host's cron heartbeat.

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js UI<br/>(server actions only, no DB access)"]
    WS["Live socket"]
  end
  subgraph Worker["Cloudflare Worker (hostless)"]
    APP["vinext app<br/>pages · server actions · routes"]
    AUTH["Better Auth<br/>email + anonymous demo"]
    DATA["Data layer + authorization<br/>(lib/data, lib/authz)"]
    AGENT["AI host agent<br/>safety pass → event lifecycle → one tool call"]
    CRON["Cron */2 min<br/>host heartbeat"]
    ROOM["CommunityRoom<br/>Durable Object (WebSockets)"]
  end
  D1[("D1 · SQLite")]
  R2[("R2 · banners, invites,<br/>avatars, photos")]
  META["Meta Model API<br/>Muse Spark · Muse Image · SAM 3.1"]
  OSM["OpenStreetMap<br/>venue verification"]

  UI -- "server actions" --> APP
  WS <-- "verified session + membership" --> ROOM
  APP --> AUTH --> D1
  APP --> DATA --> D1
  DATA -- publish --> ROOM
  CRON --> AGENT
  APP -- "viewer pings" --> AGENT
  AGENT --> DATA
  AGENT --> META
  AGENT --> OSM
  APP --> R2
```

| Concern | Where |
|---|---|
| Schema (17 tables + auth) | `db/schema.ts`, SQL in `migrations/` |
| Who may see/do what (was RLS) | `lib/authz.ts`, `lib/data/member.ts`, tested by `npm run test:authz` |
| Host agent | `lib/agent/{tick,tools,signals,prompts}.ts` |
| Trust & safety | `lib/safety/{heuristics,classify}.ts`, instant hold in `lib/data/messages.ts` |
| Events | `lib/events/{lifecycle,decide,invite}.ts`, capacity/waitlist in `lib/data/rsvp.ts` |
| Photo privacy | `lib/photos/{pipeline,blur}.ts` |
| Live updates | `lib/live/room.ts` (Durable Object), `app/c/[id]/live.tsx` (client) |
| Worker entry (live socket + cron) | `worker/index.ts`, bindings in `cloudflare.config.ts` |
| All model calls | `lib/models/` (one module; `MODELS_MODE=mock` runs offline) |

## How the Meta models are used

- **Muse Spark**: the host agent's reasoning and tool calling (one action per turn, parallel tool
  calls off, every action logged with its reason); the safety second review that settles
  rule/model disagreements; community names and welcomes; venue discovery with web search.
- **Muse Image**: community banners, meetup invite art, persona avatars, and the synthetic
  (no real people) group photos used in the demo.
- **SAM 3.1**: finds every face in an uploaded photo. The uploader tags who's who; faces of members
  who opted out of photos, and anyone untagged, are blurred before anyone else sees the photo.
  Masks are kept as shapes only (no embeddings, no recognition) so a later opt-out can re-blur.

High-volume, low-reasoning calls (simulated-member chatter, the first-pass safety labels, typed
interest cleanup) can run on a smaller model to save tokens; see `FAST_MODEL_ROUTES` in
`.env.example`. Without that key, everything runs on Muse Spark.

## Security model

- **No database access from the browser.** Every read and write is a server action or route that
  takes the user from the session cookie and applies the membership rules. These replaced the
  original Postgres row-level security policies one for one, and `npm run test:authz` checks each.
- **Untrusted text stays data.** Member messages, typed interests and web results reach the model
  in a separate, labeled section; tool arguments are re-validated with zod and re-authorized
  against trusted state (the host can only remove messages the independent safety pass flagged).
- **Scams are held before anyone sees them**, then reviewed by rules + model (fails closed).
- **Photos**: originals live in a private bucket; uploads are re-encoded (EXIF/GPS stripped); only
  the processed copy is served, to members only, through `/api/photos/:id`.
- **Rate limits** on host actions per community, a global daily token budget, per-member message
  flood limits, persona cooldowns and upload limits. Live sockets check Origin, session and
  membership before upgrading.
- Secrets only in Worker secrets / `.env.local` (never committed). Demo data is seed data only.

## Run it locally

```sh
cp .env.example .env.local     # fill in MODEL_API_KEY and the secrets listed there
npm install
npm run db:migrate             # create the local D1 schema
npm run seed:personas -- --avatars
npm run demo:photos            # synthetic group photos for the photo-privacy demo
npm run dev                    # http://localhost:3000
```

## Tests

```sh
npm test                 # unit tests (signals, heuristics, venue checks, blur, poll decisions)
npm run test:authz       # every authorization rule, against local D1
npm run test:matching    # placement (mock models)
npm run test:agent       # live red-team of the host: welcome, scam removal, injection, planning
npm run test:safety      # live trust & safety: holds, review, removal, nudges, muting
npm run test:events      # live event flow: venues, auto-confirm, invite, waitlist, reminders
npm run test:personas    # live simulated members + typed-interest normalization
npm run test:photos      # live SAM 3.1 photo privacy
npm run smoke            # checks every model endpoint responds
```

## Deploy

```sh
npm run db:migrate:remote
npm run seed:personas -- --remote --avatars
npm run demo:photos -- --remote
npm run deploy           # vite build + cf deploy (Worker, Durable Object, cron)
```

Production secrets (`MODEL_API_KEY`, `BETTER_AUTH_SECRET`, `AGENT_TICK_SECRET`) are Worker secrets.
