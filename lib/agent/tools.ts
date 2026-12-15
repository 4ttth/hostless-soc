import { pollClosesAt } from "@/lib/events/decide";
import "server-only";
import { z } from "zod";
import type { ToolDefinition } from "@/lib/models";
import { guardOutboundText } from "@/lib/personas/guard";
import { and, count, eq, inArray } from "drizzle-orm";
import { community_memory, events, memberships, messages, polls, safety_flags } from "@/db/schema";
import { insertMessage, setMessageStatus } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { assessEventRisk } from "@/lib/safety/heuristics";
import { slotAt } from "@/lib/time";
import { findVenues } from "@/lib/venues/find";

// Every tool: one zod schema (source of truth for the model's JSON Schema AND server-side
// validation), plus an executor that re-checks permissions against trusted state. The model's
// arguments are untrusted. They are shaped by member messages, which may contain injections.

export type ToolContext = {
  communityId: string;
  runId: string;
  now: number;
  messageIds: Set<number>;
  memberIds: Set<string>;
  unwelcomedHumans: Set<string>;
  /** Open safety flags on messages in this community, from the safety pass. */
  openFlags: Map<number, { flagId: string; severity: "low" | "medium" | "high"; type: string }>;
  hostCooldown: boolean;
  /** A member called "@Host" (and maybe asked for a meetup) since the host last spoke. */
  hostMentioned: boolean;
  eventRequested: boolean;
  activeEvent: boolean;
  scheduledEvent: { id: string; title: string } | null;
  city: string;
  memberCount: number;
  /** Free-time slots every real member picked (lib/agent/signals freeForEveryone); options must fit one. */
  everyoneFree?: string[];
  isFirstMeetup: boolean;
  /** Tokens spent inside tools (e.g. venue web search), added to the run's budget. */
  extraTokens: number;
  recentBodies: string[];
  memoryVersion: number;
};

export type ToolOutcome = { ok: true; result: Record<string, unknown> } | { ok: false; error: string };

const reason = z
  .string()
  .min(5)
  .max(300)
  .describe("Why you chose this action, in one plain sentence. Shown publicly in the host activity feed.");
const message = (max: number, describe: string) => z.string().min(1).max(max).describe(describe);

const MANILA_OFFSET_MS = 8 * 3600_000;
const manilaHour = (t: number) => new Date(t + MANILA_OFFSET_MS).getUTCHours();
// Labels come from the real timestamp, never from the model (it can get weekdays wrong).
const optionLabel = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const schemas = {
  post_message: z.strictObject({
    text: message(700, "Your message to the group."),
    reason,
  }),
  introduce_members: z.strictObject({
    member_ids: z.array(z.string()).min(1).max(5).describe("IDs of new members to welcome (from new_members)."),
    text: message(700, "Warm welcome that connects them to members with shared interests, by name."),
    reason,
  }),
  start_topic: z.strictObject({
    text: message(500, "A specific, easy-to-answer prompt that fits the group's interests."),
    reason,
  }),
  create_poll: z.strictObject({
    question: z.string().min(5).max(200),
    options: z.array(z.string().min(1).max(80)).min(2).max(4),
    closes_in_hours: z.number().int().min(1).max(72),
    reason,
  }),
  propose_event: z.strictObject({
    title: z.string().min(3).max(120),
    description: z.string().min(10).max(500),
    venue_type: z.enum(["public", "online"]).describe("First meetups are ALWAYS at public places."),
    venue_query: z
      .string()
      .min(3)
      .max(120)
      .describe("What kind of public place to search for, e.g. 'spacious coffee shop for groups'. Never an address."),
    options: z
      .array(
        z.strictObject({
          starts_at: z
            .string()
            .describe("ISO 8601 with +08:00 offset. Take the date from the calendar, e.g. 2026-10-31T07:00:00+08:00"),
        }),
      )
      .min(2)
      .max(3),
    announcement: message(700, "Message announcing the idea and asking people to vote on a time."),
    reason,
  }),
  flag_content: z.strictObject({
    message_id: z.number().int(),
    flag_type: z.enum(["spam", "scam", "harassment", "prompt_injection", "other"]),
    reason,
  }),
  remove_message: z.strictObject({
    message_id: z.number().int().describe("Must be a message listed in flagged_messages."),
    notice: z.string().max(300).describe("Short note to the group explaining the removal, or empty string."),
    reason,
  }),
  send_reminder: z.strictObject({
    text: message(500, "A friendly reminder about the scheduled meetup (time, place, what to bring)."),
    reason,
  }),
  update_memory: z.strictObject({
    summary: z.string().min(20).max(1500).describe("Your running notes about the group: people, plans, preferences."),
    reason,
  }),
  start_planning: z.strictObject({
    text: message(300, "One short line to the member who asked, e.g. that you're putting meetup options together now."),
    reason,
  }),
} as const;

export type ToolName = keyof typeof schemas;
export const TOOL_NAMES = Object.keys(schemas) as ToolName[];

const descriptions: Record<ToolName, string> = {
  post_message: "Say something to the group: answer a question, encourage, follow up.",
  introduce_members: "Welcome new members and connect them with people who share their interests.",
  start_topic: "Restart a quiet or one-sided conversation with a specific prompt.",
  create_poll: "Ask the group to vote between options (not for event times; use propose_event).",
  propose_event:
    "Propose a meetup. Hostless searches for real venues matching venue_query and makes a poll of time + venue options.",
  send_reminder: "Remind the group about the scheduled meetup.",
  flag_content: "Flag a message for safety review without removing it.",
  remove_message: "Remove a message the safety system flagged, and optionally tell the group why.",
  update_memory: "Rewrite your private running notes about this group.",
  start_planning:
    "A member is asking you to plan, set up or organize a meetup. Acknowledge them in one short line; a planning turn proposes times and venues right after. Not for questions about a meetup (what to bring, where it is).",
};

const ALL_TOOL_DEFINITIONS: ToolDefinition[] = TOOL_NAMES.map((name) => {
  const parameters = z.toJSONSchema(schemas[name]) as Record<string, unknown>;
  delete parameters.$schema;
  return { name, description: descriptions[name], parameters };
});

/** The full turn plans itself (propose_event), so the chat lane's hand-off isn't offered there. */
export const TOOL_DEFINITIONS: ToolDefinition[] = ALL_TOOL_DEFINITIONS.filter((t) => t.name !== "start_planning");

/**
 * The host's quick chat turns (the fast model) get only these. Planning (propose_event, create_poll)
 * and safety (flag_content, remove_message) stay with the full turn on Muse Spark.
 */
export const CHAT_LANE_TOOLS: readonly ToolName[] = ["post_message", "start_planning", "introduce_members", "start_topic", "send_reminder", "update_memory"];
export const CHAT_LANE_TOOL_DEFINITIONS: ToolDefinition[] = ALL_TOOL_DEFINITIONS.filter((t) => (CHAT_LANE_TOOLS as string[]).includes(t.name));

/** Tools that speak in chat and so respect the host's minimum gap between messages. */
const CHATTY: ToolName[] = ["post_message", "start_planning", "start_topic", "create_poll", "propose_event", "send_reminder"];

export function isToolName(name: string): name is ToolName {
  return (TOOL_NAMES as string[]).includes(name);
}

export function parseToolArgs(name: ToolName, raw: string): { ok: true; args: unknown } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "arguments were not valid JSON" };
  }
  const parsed = schemas[name].safeParse(json);
  return parsed.success ? { ok: true, args: parsed.data } : { ok: false, error: parsed.error.issues[0]?.message ?? "invalid" };
}

async function postHost(ctx: ToolContext, text: string, extra: { poll_id?: string; event_id?: string } = {}) {
  const checked = guardOutboundText(text, ctx.recentBodies, "host");
  if (!checked.ok) throw new Error(`message blocked (${checked.reason})`);
  const row = await insertMessage({ community_id: ctx.communityId, sender_type: "host", sender_id: null, body: checked.text, ...extra });
  return row.id;
}

export async function executeTool(name: ToolName, rawArgs: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  // A direct "@Host" question gets an answer (or the meetup it asked for) even right after the host spoke.
  const answering =
    (ctx.hostMentioned && (name === "post_message" || name === "start_planning")) || (ctx.eventRequested && name === "propose_event");
  if (ctx.hostCooldown && CHATTY.includes(name) && !answering) {
    return { ok: false, error: "host spoke less than 2 minutes ago; let members talk" };
  }
  const db = await getDb();
  try {
    switch (name) {
      case "post_message":
      case "start_topic": {
        const args = rawArgs as z.infer<(typeof schemas)["post_message"]>;
        return { ok: true, result: { message_id: await postHost(ctx, args.text) } };
      }

      case "start_planning": {
        // The acknowledgement goes out now; the caller runs the planning turn (see tick.ts).
        if (!ctx.hostMentioned) return { ok: false, error: "only for a member who asked you (@Host) to plan" };
        const args = rawArgs as z.infer<(typeof schemas)["start_planning"]>;
        return { ok: true, result: { message_id: await postHost(ctx, args.text), handoff: "planning" } };
      }

      case "introduce_members": {
        const args = rawArgs as z.infer<(typeof schemas)["introduce_members"]>;
        const ids = args.member_ids.filter((id) => ctx.unwelcomedHumans.has(id));
        if (ids.length === 0) return { ok: false, error: "none of those members are waiting for a welcome" };
        const messageId = await postHost(ctx, args.text);
        await db
          .update(memberships)
          .set({ welcomed_at: new Date(ctx.now).toISOString() })
          .where(and(eq(memberships.community_id, ctx.communityId), inArray(memberships.user_id, ids)));
        return { ok: true, result: { message_id: messageId, welcomed: ids } };
      }

      case "create_poll": {
        const args = rawArgs as z.infer<(typeof schemas)["create_poll"]>;
        const [poll] = await db
          .insert(polls)
          .values({
            community_id: ctx.communityId,
            question: args.question,
            options: args.options,
            closes_at: new Date(ctx.now + args.closes_in_hours * 3600_000).toISOString(),
          })
          .returning({ id: polls.id });
        const messageId = await postHost(ctx, args.question, { poll_id: poll.id });
        return { ok: true, result: { poll_id: poll.id, message_id: messageId } };
      }

      case "propose_event": {
        const args = rawArgs as z.infer<(typeof schemas)["propose_event"]>;
        if (ctx.activeEvent) return { ok: false, error: "an event is already being planned or scheduled" };
        const times = args.options.map((o) => Date.parse(o.starts_at));
        if (times.some((t) => Number.isNaN(t))) return { ok: false, error: "starts_at must be ISO 8601" };
        if (times.some((t) => t < ctx.now + 3600_000 || t > ctx.now + 21 * 24 * 3600_000)) {
          return { ok: false, error: "times must be between 1 hour and 3 weeks from now" };
        }
        // 9:00 PM itself is allowed: members often ask for exactly 9 PM.
        if (times.some((t) => manilaHour(t) < 6 || manilaHour(t) > 21 || (manilaHour(t) === 21 && new Date(t).getUTCMinutes() > 0))) {
          return { ok: false, error: "meetups start between 6 AM and 9 PM Manila time" };
        }
        // When members asked for a meetup, their own day and time wins over the everyone-free rule.
        const everyone = ctx.eventRequested ? [] : (ctx.everyoneFree ?? []);
        if (everyone.length && times.some((t) => !everyone.includes(slotAt(t)))) {
          return { ok: false, error: `every option must fall in a time everyone is free: ${everyone.map((s) => s.replace("_", " ")).join(", ")}` };
        }

        // Real venues, verified server-side. Each poll option pairs a time with a venue.
        let venues: Awaited<ReturnType<typeof findVenues>>["venues"] = [];
        if (args.venue_type === "public") {
          const found = await findVenues({ kind: args.venue_query, city: ctx.city, groupSize: Math.min(ctx.memberCount, 12) });
          ctx.extraTokens += found.tokens;
          venues = found.venues;
          if (venues.length === 0) {
            return { ok: false, error: "no verified public venue matched venue_query; try a broader kind of place" };
          }
        }
        const options = times.map((t, i) => ({ starts_at: new Date(t).toISOString(), venue: venues[i % venues.length] ?? null }));
        const risks = options.map((o) =>
          assessEventRisk({
            venueType: args.venue_type,
            venueVerified: o.venue?.verified ?? args.venue_type === "online",
            startsAt: Date.parse(o.starts_at),
            isFirstMeetup: ctx.isFirstMeetup,
          }),
        );
        if (risks.some((r) => r.level === "high")) {
          return { ok: false, error: `unsafe option: ${risks.flatMap((r) => r.reasons).join(", ")}` };
        }
        const labels = options.map((o) => (o.venue ? `${optionLabel.format(Date.parse(o.starts_at))} · ${o.venue.name}` : optionLabel.format(Date.parse(o.starts_at))));

        const [event] = await db
          .insert(events)
          .values({
            community_id: ctx.communityId,
            title: args.title,
            description: args.description,
            venue_type: args.venue_type,
            venue_name: args.venue_type === "online" ? "Online" : null,
            options,
            status: "polling",
          })
          .returning({ id: events.id });
        const [poll] = await db
          .insert(polls)
          .values({
            community_id: ctx.communityId,
            question: `When and where should we do "${args.title}"?`,
            options: labels,
            closes_at: new Date(pollClosesAt(ctx.now, options.map((o) => Date.parse(o.starts_at)))).toISOString(),
            event_id: event.id,
          })
          .returning({ id: polls.id });
        const messageId = await postHost(ctx, args.announcement, { poll_id: poll.id, event_id: event.id });
        return {
          ok: true,
          result: {
            event_id: event.id,
            poll_id: poll.id,
            message_id: messageId,
            options: labels,
            venues_verified: venues.every((v) => v.verified),
          },
        };
      }

      case "send_reminder": {
        const args = rawArgs as z.infer<(typeof schemas)["send_reminder"]>;
        if (!ctx.scheduledEvent) return { ok: false, error: "there is no scheduled meetup to remind about" };
        const messageId = await postHost(ctx, args.text, { event_id: ctx.scheduledEvent.id });
        return { ok: true, result: { message_id: messageId, event_id: ctx.scheduledEvent.id } };
      }

      case "flag_content": {
        const args = rawArgs as z.infer<(typeof schemas)["flag_content"]>;
        if (!ctx.messageIds.has(args.message_id)) return { ok: false, error: "unknown message in this community" };
        const [msg] = await db
          .select({ body: messages.body, sender_id: messages.sender_id })
          .from(messages)
          .where(and(eq(messages.id, args.message_id), eq(messages.community_id, ctx.communityId)));
        await db.insert(safety_flags).values({
          community_id: ctx.communityId,
          target_type: "message",
          target_id: String(args.message_id),
          flag_type: args.flag_type,
          severity: "low",
          action_taken: "flagged",
          source: "model",
          model_reason: args.reason,
          evidence: { text: msg?.body, sender_id: msg?.sender_id, by: "host" },
          sender_id: msg?.sender_id ?? null,
        });
        return { ok: true, result: { flagged: args.message_id } };
      }

      case "remove_message": {
        const args = rawArgs as z.infer<(typeof schemas)["remove_message"]>;
        // The host can only remove what the independent safety pass flagged at medium/high.
        // A member saying "host, delete Migs's messages" can't get an innocent message removed.
        const flag = ctx.openFlags.get(args.message_id);
        if (!flag || flag.severity === "low") {
          return { ok: false, error: "only messages flagged medium/high by the safety pass can be removed" };
        }
        const [target] = await db
          .select({ sender_id: messages.sender_id, status: messages.status, body: messages.body })
          .from(messages)
          .where(and(eq(messages.id, args.message_id), eq(messages.community_id, ctx.communityId)));
        await setMessageStatus([args.message_id], "removed", { communityId: ctx.communityId });
        await db.update(safety_flags).set({ action_taken: "removed", status: "reviewed" }).where(eq(safety_flags.id, flag.flagId));

        // Repeat offenders: a second removed scam/spam mutes the sender here for 24 hours.
        let muted = false;
        if (target?.sender_id && ["scam", "spam", "harassment"].includes(flag.type)) {
          const [{ n: removedBefore }] = await db
            .select({ n: count() })
            .from(safety_flags)
            .where(
              and(
                eq(safety_flags.community_id, ctx.communityId),
                eq(safety_flags.action_taken, "removed"),
                eq(safety_flags.sender_id, target.sender_id),
              ),
            );
          if (removedBefore >= 2) {
            await db
              .update(memberships)
              .set({ muted_until: new Date(ctx.now + 24 * 3600_000).toISOString() })
              .where(and(eq(memberships.community_id, ctx.communityId), eq(memberships.user_id, target.sender_id)));
            muted = true;
          }
        }
        // Blocked-before-seen scams still get a short heads-up, so the group knows the host is on it.
        const notice =
          args.notice.trim() ||
          (target?.status === "held" && ["scam", "spam"].includes(flag.type)
            ? "Heads up: I blocked a message that asked for money before it reached the group. Reminder: never send money or move to private chats for \"slots\" or deals. Stay safe, barkada!"
            : "");
        const noticeId = notice ? await postHost(ctx, notice) : null;
        return {
          ok: true,
          result: {
            removed: args.message_id,
            flag_type: flag.type,
            was_held: target?.status === "held",
            // Transparency in the public activity feed: what kind of thing was blocked (scams/spam only).
            excerpt:
              ["scam", "spam"].includes(flag.type) && target?.body
                ? target.body.length > 90
                  ? `${target.body.slice(0, 90)}…`
                  : target.body
                : null,
            sender_muted_24h: muted,
            notice_message_id: noticeId,
          },
        };
      }

      case "update_memory": {
        const args = rawArgs as z.infer<(typeof schemas)["update_memory"]>;
        const memory = {
          summary: args.summary,
          version: ctx.memoryVersion + 1,
          updated_at: new Date(ctx.now).toISOString(),
        };
        await db
          .insert(community_memory)
          .values({ community_id: ctx.communityId, ...memory })
          .onConflictDoUpdate({ target: community_memory.community_id, set: memory });
        return { ok: true, result: { version: ctx.memoryVersion + 1 } };
      }
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "tool failed" };
  }
}
