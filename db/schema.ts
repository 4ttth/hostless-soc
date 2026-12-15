import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Hostless on D1 (SQLite). Ported from the original Postgres schema; migrations live in migrations/.
// Conventions:
// - Keys are snake_case so rows keep the shape the app code already used.
// - Timestamps are ISO-8601 UTC text ("2026-12-12T05:30:00.000Z"): Date.parse works and string
//   comparison orders them correctly. Use nowIso() / new Date().toISOString() when writing.
// - Arrays and JSON objects are JSON text columns.
// - There is no RLS: every member-facing read and write goes through lib/data/*, which applies the
//   same rules the old policies did (see lib/authz.ts and scripts/test-authz.mts).

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const nowSql = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const stamp = (name: string) => text(name).notNull().default(nowSql);
const createdAt = () => stamp("created_at");
const bool = (name: string) => integer(name, { mode: "boolean" });
const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

export const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------- Better Auth (core + anonymous)

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  isAnonymous: integer("is_anonymous", { mode: "boolean" }).default(false),
  /** A "Try the demo" account: a real email and password, but it joins the shared demo group. */
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

// ---------------------------------------------------------------- Hostless

/** People in communities: humans (id = auth user id) and simulated personas (no login). */
export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    display_name: text("display_name").notNull(),
    bio: text("bio"),
    avatar_url: text("avatar_url"),
    city: text("city"),
    interests: json<string[]>("interests").notNull().default([]),
    availability: json<string[]>("availability").notNull().default([]),
    photo_opt_out: bool("photo_opt_out").notNull().default(false),
    is_persona: bool("is_persona").notNull().default(false),
    /** Persona prompts and role (incl. the scammer). Server-only: never returned to members. */
    persona_config: json<Record<string, unknown>>("persona_config"),
    onboarded_at: text("onboarded_at"),
    created_at: createdAt(),
  },
  (t) => [check("profiles_name_len", sql`length(${t.display_name}) between 1 and 40`)],
);

export const HOST_STATE = ["active", "resting"] as const;
export const HOST_REST_REASONS = ["cap", "loop", "global", "manual"] as const;
export type HostRestReason = (typeof HOST_REST_REASONS)[number];

export const communities = sqliteTable(
  "communities",
  {
    id: id(),
    name: text("name").notNull(),
    description: text("description"),
    city: text("city").notNull(),
    interests: json<string[]>("interests").notNull().default([]),
    banner_path: text("banner_path"),
    /** Kill switch for the AI host. */
    agent_paused: bool("agent_paused").notNull().default(false),
    /** Prevents overlapping host ticks. */
    locked_until: text("locked_until"),
    is_demo: bool("is_demo").notNull().default(false),
    /** 'public': anyone can join instantly. 'private': join requests are reviewed by the AI host. */
    visibility: text("visibility", { enum: ["public", "private"] }).notNull().default("public"),
    /** 'matched': made by matching. 'created': a member started it. */
    origin: text("origin", { enum: ["matched", "created"] }).notNull().default("matched"),
    created_by: text("created_by").references(() => profiles.id, { onDelete: "set null" }),
    /** A demo sandbox belongs to one demo user and disappears with them. */
    sandbox_owner: text("sandbox_owner").references(() => profiles.id, { onDelete: "cascade" }),
    simulation_enabled: bool("simulation_enabled").notNull().default(true),
    personas_next_at: text("personas_next_at"),
    host_next_at: text("host_next_at"),
    /** F4: 'resting' when the spending guard paused the host (cap, loop, kill switch). Chat and safety keep working. */
    host_state: text("host_state", { enum: HOST_STATE }).notNull().default("active"),
    host_state_reason: text("host_state_reason", { enum: HOST_REST_REASONS }),
    /** A cap pause lifts at the next Manila midnight; a loop pause waits for an admin (null). */
    host_resting_until: text("host_resting_until"),
    /** F1: 'forming' until `threshold` real people have joined. */
    status: text("status", { enum: ["forming", "active"] }).notNull().default("active"),
    threshold: integer("threshold").notNull().default(4),
    /** F10: 0-100 energy score and its one-word label, refreshed hourly. */
    energy: integer("energy").notNull().default(0),
    energy_label: text("energy_label"),
    created_at: createdAt(),
  },
  (t) => [uniqueIndex("communities_one_sandbox_per_user").on(t.sandbox_owner), index("communities_city_idx").on(t.city)],
);

export const memberships = sqliteTable(
  "memberships",
  {
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    joined_at: stamp("joined_at"),
    welcomed_at: text("welcomed_at"),
    /** Repeat offenders are muted per community. */
    muted_until: text("muted_until"),
    /** F7: this member turned off the daily question in this group. */
    mute_icebreakers: bool("mute_icebreakers").notNull().default(false),
    /** Who started a created group. Owners can invite people; nobody moderates by hand. */
    role: text("role", { enum: ["owner", "member"] }).notNull().default("member"),
  },
  (t) => [primaryKey({ columns: [t.community_id, t.user_id] }), index("memberships_user_idx").on(t.user_id)],
);

export const MESSAGE_STATUS = ["visible", "held", "removed"] as const;
export const SENDER_TYPES = ["member", "host", "system"] as const;

export const messages = sqliteTable(
  "messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    sender_id: text("sender_id").references(() => profiles.id, { onDelete: "cascade" }),
    sender_type: text("sender_type", { enum: SENDER_TYPES }).notNull().default("member"),
    body: text("body").notNull(),
    reply_to: integer("reply_to"),
    /** 'held' = only the sender sees it until safety review; 'removed' keeps its place, body replaced. */
    status: text("status", { enum: MESSAGE_STATUS }).notNull().default("visible"),
    safety_checked_at: text("safety_checked_at"),
    poll_id: text("poll_id"),
    event_id: text("event_id"),
    photo_id: text("photo_id"),
    created_at: createdAt(),
  },
  (t) => [
    index("messages_community_created_idx").on(t.community_id, t.created_at),
    index("messages_sender_created_idx").on(t.sender_id, t.created_at),
    index("messages_unchecked_idx").on(t.community_id, t.safety_checked_at),
    check("messages_body_len", sql`length(${t.body}) between 1 and 2000`),
    check("messages_member_has_sender", sql`${t.sender_type} <> 'member' or ${t.sender_id} is not null`),
  ],
);

export const polls = sqliteTable(
  "polls",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    options: json<string[]>("options").notNull(),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
    closes_at: text("closes_at"),
    event_id: text("event_id"),
    created_at: createdAt(),
  },
  (t) => [index("polls_community_idx").on(t.community_id, t.created_at)],
);

export const poll_votes = sqliteTable(
  "poll_votes",
  {
    poll_id: text("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    option_index: integer("option_index").notNull(),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.poll_id, t.user_id] }), check("poll_vote_range", sql`${t.option_index} between 0 and 3`)],
);

export const EVENT_STATUS = ["proposed", "polling", "scheduled", "done", "cancelled"] as const;

export const events = sqliteTable(
  "events",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    venue_name: text("venue_name"),
    venue_address: text("venue_address"),
    venue_type: text("venue_type", { enum: ["public", "private", "online"] }).notNull().default("public"),
    venue_place_id: text("venue_place_id"),
    venue_maps_url: text("venue_maps_url"),
    venue_verified: bool("venue_verified").notNull().default(false),
    starts_at: text("starts_at"),
    ends_at: text("ends_at"),
    status: text("status", { enum: EVENT_STATUS }).notNull().default("proposed"),
    risk_level: text("risk_level", { enum: ["none", "low", "medium", "high"] }).notNull().default("none"),
    risk_reasons: json<string[]>("risk_reasons").notNull().default([]),
    invite_image_path: text("invite_image_path"),
    reminder_sent_at: text("reminder_sent_at"),
    followup_sent_at: text("followup_sent_at"),
    capacity: integer("capacity").notNull().default(12),
    /** [{starts_at, venue}] aligned with the poll's options. */
    options: json<unknown[]>("options").notNull().default([]),
    confirmed_option: integer("confirmed_option"),
    /** F2: bumped on every change so calendar entries update in place (ICS SEQUENCE). */
    ics_sequence: integer("ics_sequence").notNull().default(0),
    /** F9: 4-digit code shown at the meetup; members enter it to check in. */
    checkin_code: text("checkin_code"),
    created_at: createdAt(),
  },
  (t) => [index("events_community_idx").on(t.community_id, t.starts_at)],
);

export const RSVP_STATUS = ["going", "maybe", "not_going", "waitlist"] as const;

export const event_rsvps = sqliteTable(
  "event_rsvps",
  {
    event_id: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    /** 'waitlist' is assigned by the server's capacity check, never taken from a client. */
    status: text("status", { enum: RSVP_STATUS }).notNull(),
    updated_at: stamp("updated_at"),
  },
  (t) => [primaryKey({ columns: [t.event_id, t.user_id] })],
);

export const photos = sqliteTable("photos", {
  id: id(),
  community_id: text("community_id")
    .notNull()
    .references(() => communities.id, { onDelete: "cascade" }),
  event_id: text("event_id"),
  uploader_id: text("uploader_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  /** R2 key of the original. Server-only: never served to anyone but the uploader while tagging. */
  original_path: text("original_path").notNull(),
  /** R2 key of the privacy-processed copy members see. */
  processed_path: text("processed_path"),
  status: text("status", { enum: ["detecting", "tagging", "processing", "ready", "failed"] })
    .notNull()
    .default("detecting"),
  width: integer("width"),
  height: integer("height"),
  faces_blurred: integer("faces_blurred").notNull().default(0),
  /** The shared copy has at least one face blurred. */
  blurred: bool("blurred").notNull().default(false),
  /** Faces of members who opted out are blurred in the stored original too, not only in the shared copy. */
  original_blurred: bool("original_blurred").notNull().default(false),
  created_at: createdAt(),
});

export type FaceBox = { left: number; top: number; right: number; bottom: number };

export const photo_faces = sqliteTable(
  "photo_faces",
  {
    id: id(),
    photo_id: text("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    box: json<FaceBox>("box").notNull(),
    confidence: real("confidence"),
    tagged_user_id: text("tagged_user_id").references(() => profiles.id, { onDelete: "set null" }),
    blurred: bool("blurred").notNull().default(false),
    /** SAM 3.1 mask shape for re-blurring later. Shapes only: no embeddings, no biometrics. */
    mask_rle: json<unknown>("mask_rle"),
  },
  (t) => [index("photo_faces_photo_idx").on(t.photo_id), index("photo_faces_tagged_idx").on(t.tagged_user_id)],
);

export const community_memory = sqliteTable("community_memory", {
  community_id: text("community_id")
    .primaryKey()
    .references(() => communities.id, { onDelete: "cascade" }),
  summary: text("summary").notNull().default(""),
  facts: json<Record<string, unknown>>("facts").notNull().default({}),
  version: integer("version").notNull().default(0),
  updated_at: stamp("updated_at"),
});

export const agent_runs = sqliteTable(
  "agent_runs",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    started_at: stamp("started_at"),
    finished_at: text("finished_at"),
    outcome: text("outcome", { enum: ["acted", "no_action", "rate_limited", "skipped", "error"] }),
    input_tokens: integer("input_tokens").notNull().default(0),
    output_tokens: integer("output_tokens").notNull().default(0),
    error: text("error"),
    /** Why a turn ended without acting (e.g. which limit was hit). */
    detail: text("detail"),
  },
  (t) => [index("agent_runs_community_idx").on(t.community_id, t.started_at), index("agent_runs_started_idx").on(t.started_at)],
);

export const agent_actions = sqliteTable(
  "agent_actions",
  {
    id: id(),
    run_id: text("run_id"),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    tool: text("tool").notNull(),
    args: json<unknown>("args").notNull().default({}),
    /** The host's stated reason, shown in the activity feed. */
    reason: text("reason").notNull(),
    status: text("status", { enum: ["executed", "rejected", "failed"] }).notNull(),
    result: json<Record<string, unknown> | null>("result"),
    created_at: createdAt(),
  },
  (t) => [
    index("agent_actions_community_idx").on(t.community_id, t.created_at),
    index("agent_actions_community_tool_idx").on(t.community_id, t.tool, t.created_at),
  ],
);

export const FLAG_TYPES_ALL = ["spam", "scam", "harassment", "fake_profile", "risky_event", "prompt_injection", "other"] as const;

export const safety_flags = sqliteTable(
  "safety_flags",
  {
    id: id(),
    community_id: text("community_id").references(() => communities.id, { onDelete: "cascade" }),
    target_type: text("target_type", { enum: ["message", "user", "event", "photo"] }).notNull(),
    target_id: text("target_id").notNull(),
    flag_type: text("flag_type", { enum: FLAG_TYPES_ALL }).notNull(),
    severity: text("severity", { enum: ["low", "medium", "high"] }).notNull(),
    action_taken: text("action_taken", { enum: ["none", "flagged", "removed", "warned"] }).notNull().default("none"),
    source: text("source", { enum: ["model", "heuristic"] }).notNull(),
    model_reason: text("model_reason"),
    /** E.g. the original message text. Never readable by members. */
    evidence: json<Record<string, unknown> | null>("evidence"),
    /** Copied out of evidence so repeat-offender counts are a plain indexed query. */
    sender_id: text("sender_id"),
    status: text("status", { enum: ["open", "reviewed", "dismissed"] }).notNull().default("open"),
    created_at: createdAt(),
  },
  (t) => [
    index("safety_flags_community_idx").on(t.community_id, t.created_at),
    index("safety_flags_sender_idx").on(t.community_id, t.sender_id),
  ],
);

export const app_config = sqliteTable("app_config", {
  key: text("key").primaryKey(),
  value: json<unknown>("value").notNull(),
  updated_at: stamp("updated_at"),
});

/** Custom interest tags approved by the normalizer. */
export const interest_tags = sqliteTable("interest_tags", {
  tag: text("tag").primaryKey(),
  created_at: createdAt(),
});

/** Audit + rate limit for typed interests. The raw text is untrusted and never shown to the host. */
export const interest_submissions = sqliteTable(
  "interest_submissions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    raw: text("raw").notNull(),
    verdict: text("verdict", { enum: ["accepted", "rejected", "injection"] }).notNull(),
    tag: text("tag"),
    created_at: createdAt(),
  },
  (t) => [index("interest_submissions_user_idx").on(t.user_id, t.created_at)],
);

// ---------------------------------------------------------------- Groups

export const JOIN_REQUEST_STATUS = ["pending", "approved", "declined", "cancelled"] as const;

/** Asking to join a private group. The group's AI host decides; the note is untrusted text. */
export const join_requests = sqliteTable(
  "join_requests",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    note: text("note"),
    status: text("status", { enum: JOIN_REQUEST_STATUS }).notNull().default("pending"),
    decided_by: text("decided_by", { enum: ["host", "admin"] }),
    /** The host's reason, shown to the requester. */
    reason: text("reason"),
    attempts: integer("attempts").notNull().default(0),
    created_at: createdAt(),
    decided_at: text("decided_at"),
  },
  (t) => [
    index("join_requests_community_idx").on(t.community_id, t.status),
    index("join_requests_user_idx").on(t.user_id, t.status),
    uniqueIndex("join_requests_one_pending").on(t.community_id, t.user_id).where(sql`status = 'pending'`),
    check("join_requests_note_len", sql`${t.note} is null or length(${t.note}) <= 280`),
  ],
);

/** A member invites an existing Hostless user; the invitee accepts or declines. */
export const invites = sqliteTable(
  "invites",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    inviter_id: text("inviter_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    invitee_id: text("invitee_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["pending", "accepted", "declined"] }).notNull().default("pending"),
    created_at: createdAt(),
    decided_at: text("decided_at"),
  },
  (t) => [
    index("invites_invitee_idx").on(t.invitee_id, t.status),
    index("invites_community_idx").on(t.community_id, t.status),
    uniqueIndex("invites_one_pending").on(t.community_id, t.invitee_id).where(sql`status = 'pending'`),
  ],
);

// ---------------------------------------------------------------- Operations

/** Every model call (provider, route, tokens, latency, outcome) for the admin statistics. */
export const model_calls = sqliteTable(
  "model_calls",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    provider: text("provider", { enum: ["meta", "fast", "mock"] }).notNull(),
    model: text("model").notNull(),
    op: text("op", { enum: ["chat", "json", "web", "image", "segment"] }).notNull(),
    /** Schema name or purpose, e.g. persona_turn, host_turn, banner. */
    route: text("route").notNull(),
    input_tokens: integer("input_tokens").notNull().default(0),
    output_tokens: integer("output_tokens").notNull().default(0),
    latency_ms: integer("latency_ms").notNull().default(0),
    ok: bool("ok").notNull(),
    error: text("error"),
    created_at: createdAt(),
  },
  (t) => [index("model_calls_created_idx").on(t.created_at), index("model_calls_provider_idx").on(t.provider, t.created_at)],
);

/** Every change made from the admin console. */
export const admin_audit = sqliteTable(
  "admin_audit",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    admin_id: text("admin_id").notNull(),
    admin_email: text("admin_email").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    detail: json<Record<string, unknown> | null>("detail"),
    created_at: createdAt(),
  },
  (t) => [index("admin_audit_created_idx").on(t.created_at)],
);

// ---------------------------------------------------------------- Notifications (PWA push)

/** A browser's push subscription. Endpoints are limited to known push services (lib/push/subscribe.ts). */
export const push_subscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: id(),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    created_at: createdAt(),
    last_success_at: text("last_success_at"),
    failures: integer("failures").notNull().default(0),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.user_id)],
);

/** "New messages" pushes are bundled: at most one per member per group every few minutes. */
export const notify_state = sqliteTable(
  "notify_state",
  {
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    last_message_push_at: text("last_message_push_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.community_id] })],
);

// ---------------------------------------------------------------- Platform (roadmap Phase 0)

/** Product analytics (H7). Props are small JSON; never message text or personal details. */
export const analytics_events = sqliteTable(
  "analytics_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    user_id: text("user_id"),
    community_id: text("community_id"),
    props: json<Record<string, unknown>>("props").notNull().default({}),
    created_at: createdAt(),
  },
  (t) => [index("analytics_events_name_idx").on(t.name, t.created_at), index("analytics_events_created_idx").on(t.created_at)],
);

export const JOB_STATUS = ["queued", "running", "done", "failed"] as const;

/** Durable background jobs (R2 purge, etc.), drained by the Worker's cron. Retries with backoff. */
export const jobs = sqliteTable(
  "jobs",
  {
    id: id(),
    kind: text("kind").notNull(),
    payload: json<Record<string, unknown>>("payload").notNull().default({}),
    status: text("status", { enum: JOB_STATUS }).notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    run_after: stamp("run_after"),
    last_error: text("last_error"),
    created_at: createdAt(),
    finished_at: text("finished_at"),
  },
  (t) => [index("jobs_due_idx").on(t.status, t.run_after)],
);

// ---------------------------------------------------------------- F4: AI spending guard

export const AI_BUCKETS = ["host", "safety", "persona", "other"] as const;
export type AiBucket = (typeof AI_BUCKETS)[number];

/**
 * Tokens per community, Manila day, model and bucket. Every model call adds to its row (lib/ai/budget.ts).
 * community_id is '' for calls outside a community (onboarding, scripts), so the unique key upserts.
 */
export const token_usage = sqliteTable(
  "token_usage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    community_id: text("community_id").notNull().default(""),
    day: text("day").notNull(),
    model: text("model").notNull(),
    bucket: text("bucket", { enum: AI_BUCKETS }).notNull().default("other"),
    input_tokens: integer("input_tokens").notNull().default(0),
    output_tokens: integer("output_tokens").notNull().default(0),
    calls: integer("calls").notNull().default(0),
    cost_usd: real("cost_usd").notNull().default(0),
    updated_at: stamp("updated_at"),
  },
  (t) => [
    uniqueIndex("token_usage_unique").on(t.community_id, t.day, t.model, t.bucket),
    index("token_usage_day_idx").on(t.day, t.bucket),
  ],
);

/** Spending controls: 'global_kill', 'cap:<communityId>'. Changes are audited (admin_audit). */
export const ai_controls = sqliteTable("ai_controls", {
  key: text("key").primaryKey(),
  value: json<Record<string, unknown>>("value").notNull(),
  updated_at: stamp("updated_at"),
});

export const AI_INCIDENT_KINDS = ["cap", "loop", "spike", "manual", "global"] as const;

export const ai_incidents = sqliteTable(
  "ai_incidents",
  {
    id: id(),
    community_id: text("community_id").references(() => communities.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: AI_INCIDENT_KINDS }).notNull(),
    detail: json<Record<string, unknown>>("detail").notNull().default({}),
    opened_at: stamp("opened_at"),
    resolved_at: text("resolved_at"),
    resolved_by: text("resolved_by"),
  },
  (t) => [index("ai_incidents_open_idx").on(t.resolved_at, t.opened_at), index("ai_incidents_community_idx").on(t.community_id, t.kind)],
);

// ---------------------------------------------------------------- Email outbox (F4 alerts, F2 reminders)

export const OUTBOX_STATUS = ["queued", "sent", "failed", "skipped"] as const;

/**
 * Every email goes through here: one row per message, dedupe_key makes sends idempotent (a retry
 * or a second trigger never mails twice). Drained every minute (lib/notify/outbox.ts).
 */
export const outbox = sqliteTable(
  "outbox",
  {
    id: id(),
    user_id: text("user_id").references(() => profiles.id, { onDelete: "cascade" }),
    /** Set for recipients who aren't members (the owner's alert address, from env). */
    to_email: text("to_email"),
    kind: text("kind").notNull(),
    payload: json<Record<string, unknown>>("payload").notNull().default({}),
    dedupe_key: text("dedupe_key").notNull().unique(),
    status: text("status", { enum: OUTBOX_STATUS }).notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    send_after: stamp("send_after"),
    sent_at: text("sent_at"),
    /** 'cloudflare' (Email Sending) or 'preview' (kept for the admin Outbox page only). */
    transport: text("transport"),
    subject: text("subject"),
    last_error: text("last_error"),
    created_at: createdAt(),
  },
  (t) => [index("outbox_due_idx").on(t.status, t.send_after), index("outbox_user_idx").on(t.user_id, t.created_at)],
);

// ---------------------------------------------------------------- F3: report, block, appeal

export const REPORT_REASONS = ["scam", "harassment", "unsafe_meetup", "spam", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportVerdict = "harmful" | "clean" | "unsure";
export type ReportAiReview = {
  steps: { engine: "haiku" | "ember" | "spark"; model: string; verdict: ReportVerdict | "error"; reason: string }[];
  final: ReportVerdict;
  decided_by: "haiku+ember" | "spark" | "person";
};

export const reports = sqliteTable(
  "reports",
  {
    id: id(),
    reporter_id: text("reporter_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    target_user_id: text("target_user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    message_id: integer("message_id"),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    reason: text("reason", { enum: REPORT_REASONS }).notNull(),
    note: text("note"),
    status: text("status", { enum: ["open", "actioned", "dismissed"] }).notNull().default("open"),
    created_at: createdAt(),
    reviewed_by: text("reviewed_by"),
    reviewed_at: text("reviewed_at"),
    /** The AI review chain: Haiku, then Muse Ember, and Muse Spark when those two disagree. */
    ai_review: json<ReportAiReview | null>("ai_review"),
  },
  (t) => [
    index("reports_target_idx").on(t.community_id, t.target_user_id, t.created_at),
    index("reports_status_idx").on(t.status, t.created_at),
    uniqueIndex("reports_once_per_message").on(t.reporter_id, t.target_user_id, t.message_id),
    check("reports_note_len", sql`${t.note} is null or length(${t.note}) <= 500`),
  ],
);

export const blocks = sqliteTable(
  "blocks",
  {
    blocker_id: text("blocker_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    blocked_id: text("blocked_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blocker_id, t.blocked_id] }), index("blocks_blocked_idx").on(t.blocked_id)],
);

export const APPEAL_STATUS = ["pending_ai", "pending_human", "restored", "upheld"] as const;

export const appeals = sqliteTable(
  "appeals",
  {
    id: id(),
    message_id: integer("message_id").notNull().unique(),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    status: text("status", { enum: APPEAL_STATUS }).notNull().default("pending_ai"),
    ai_verdict: json<Record<string, unknown> | null>("ai_verdict"),
    created_at: createdAt(),
    decided_at: text("decided_at"),
    decided_by: text("decided_by"),
  },
  (t) => [index("appeals_status_idx").on(t.status, t.created_at)],
);

// ---------------------------------------------------------------- F1: group still forming

export const invite_links = sqliteTable(
  "invite_links",
  {
    code: text("code").primaryKey(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    created_by: text("created_by").references(() => profiles.id, { onDelete: "set null" }),
    uses: integer("uses").notNull().default(0),
    max_uses: integer("max_uses").notNull().default(20),
    expires_at: text("expires_at").notNull(),
    created_at: createdAt(),
  },
  (t) => [index("invite_links_community_idx").on(t.community_id)],
);

/** "Or wait smarter": people waiting for a better-matched group in their city. */
export const group_waitlist = sqliteTable("group_waitlist", {
  user_id: text("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  community_id: text("community_id").references(() => communities.id, { onDelete: "set null" }),
  city: text("city").notNull(),
  interests: json<string[]>("interests").notNull().default([]),
  created_at: createdAt(),
  notified_at: text("notified_at"),
});

// ---------------------------------------------------------------- F2: reminders outside the app

export const notification_prefs = sqliteTable("notification_prefs", {
  user_id: text("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  email_confirmed: bool("email_confirmed").notNull().default(true),
  email_day_before: bool("email_day_before").notNull().default(true),
  email_2h: bool("email_2h").notNull().default(true),
  email_changes: bool("email_changes").notNull().default(true),
  digest_weekly: bool("digest_weekly").notNull().default(false),
  unsub_token: text("unsub_token")
    .notNull()
    .unique()
    .$defaultFn(() => crypto.randomUUID().replace(/-/g, "")),
  updated_at: stamp("updated_at"),
});

// ---------------------------------------------------------------- F5: week ahead

/** How a member plans to get to a meetup (private to them). */
export const trip_plans = sqliteTable(
  "trip_plans",
  {
    event_id: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    mode: text("mode", { enum: ["walk", "jeepney", "ride", "with_friend"] }).notNull(),
    leave_at: text("leave_at").notNull(),
    with_user_id: text("with_user_id"),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.event_id, t.user_id] })],
);

/**
 * Plan ideas for the week (from the weekly planner or F6 idea detection). Members say "I'm in";
 * at quorum the host turns it into a real meetup (events + event_rsvps own attendance from then on).
 */
export const plan_suggestions = sqliteTable(
  "plan_suggestions",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    week_start: text("week_start").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    day_label: text("day_label"),
    /** "member" = suggested privately (see lib/plans/anonymous.ts): created_by never leaves the server. */
    source: text("source", { enum: ["planner", "chat", "member"] }).notNull().default("planner"),
    source_message_id: integer("source_message_id"),
    status: text("status", { enum: ["pending", "open", "promoted", "dismissed"] }).notNull().default("open"),
    publish_at: text("publish_at"),
    event_id: text("event_id"),
    created_by: text("created_by"),
    created_at: createdAt(),
  },
  (t) => [index("plan_suggestions_community_idx").on(t.community_id, t.week_start)],
);

export const plan_responses = sqliteTable(
  "plan_responses",
  {
    suggestion_id: text("suggestion_id")
      .notNull()
      .references(() => plan_suggestions.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    response: text("response", { enum: ["in", "out"] }).notNull(),
    updated_at: stamp("updated_at"),
  },
  (t) => [primaryKey({ columns: [t.suggestion_id, t.user_id] })],
);

// ---------------------------------------------------------------- F7: daily icebreakers

export const icebreakers = sqliteTable(
  "icebreakers",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    prompt: text("prompt").notNull(),
    kind: text("kind", { enum: ["text", "photo", "poll"] }).notNull().default("text"),
    options: json<string[]>("options").notNull().default([]),
    /** Null while the question is only scheduled for a later day. */
    posted_at: text("posted_at"),
    /** When the host posted its roundup of the answers (or decided there was nothing to round up). */
    roundup_at: text("roundup_at"),
    created_at: createdAt(),
  },
  (t) => [uniqueIndex("icebreakers_one_per_day").on(t.community_id, t.day)],
);

export const icebreaker_answers = sqliteTable(
  "icebreaker_answers",
  {
    icebreaker_id: text("icebreaker_id")
      .notNull()
      .references(() => icebreakers.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    body: text("body"),
    option_index: integer("option_index"),
    /** A photo answer: always the privacy-processed copy (lib/photos/pipeline). */
    photo_id: text("photo_id"),
    hearts: json<string[]>("hearts").notNull().default([]),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.icebreaker_id, t.user_id] }), check("icebreaker_answer_len", sql`${t.body} is null or length(${t.body}) <= 280`)],
);

// ---------------------------------------------------------------- F8: rate the host

export const message_feedback = sqliteTable(
  "message_feedback",
  {
    message_id: integer("message_id").notNull(),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    helpful: bool("helpful").notNull(),
    reason: text("reason"),
    note: text("note"),
    prompt_version: text("prompt_version").notNull(),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.message_id, t.user_id] }), index("message_feedback_created_idx").on(t.created_at)],
);

// ---------------------------------------------------------------- F9: check-in + feedback

export const checkins = sqliteTable(
  "checkins",
  {
    event_id: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["here", "late", "cant"] }).notNull(),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.event_id, t.user_id] })],
);

export const meetup_feedback = sqliteTable(
  "meetup_feedback",
  {
    event_id: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    user_id: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    uncomfortable: bool("uncomfortable").notNull().default(false),
    note: text("note"),
    created_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.event_id, t.user_id] }), check("meetup_feedback_rating", sql`${t.rating} between 1 and 5`)],
);

// ---------------------------------------------------------------- F10: weekly wrap

export const weekly_wraps = sqliteTable(
  "weekly_wraps",
  {
    id: id(),
    community_id: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    week_start: text("week_start").notNull(),
    data: json<Record<string, unknown>>("data").notNull().default({}),
    created_at: createdAt(),
  },
  (t) => [uniqueIndex("weekly_wraps_unique").on(t.community_id, t.week_start)],
);
