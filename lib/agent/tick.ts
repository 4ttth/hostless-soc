import "server-only";
import { text, type ChatMessage } from "@/lib/models";
import { generateInvite } from "@/lib/events/invite";
import { runEventLifecycle } from "@/lib/events/lifecycle";
import { runSafetyPass, type SafetyPassResult } from "@/lib/safety/classify";
import { AiPausedError, canSpend, detectLoop, pauseCommunity, setGlobalKill } from "@/lib/ai/budget";
import { withAiScope } from "@/lib/ai/scope";
import { linkPromotionsToEvent, pendingPromotions, setAsidePromotions } from "@/lib/plans/data";
import { reviewPendingRequests } from "@/lib/groups/review";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, like, lt, or } from "drizzle-orm";
import { agent_actions, agent_runs, communities, community_memory, messages, nowIso, safety_flags } from "@/db/schema";
import { insertAction } from "@/lib/data/actions";
import { loadEventsDetailed, loadMembers } from "@/lib/data/community";
import { claimHostTurn, tryLockCommunity, unlockCommunity } from "@/lib/data/locks";
import { insertMessage } from "@/lib/data/messages";
import { publishTyping } from "@/lib/live/publish";
import { getDb } from "@/lib/db";
import { HUB_ACTIONS_PER_HOUR, isDemoHub } from "@/lib/demo/mindcraft";
import { HOST_MENTION } from "@/lib/chat/mentions";
import { demoModeOn, getSetting } from "@/lib/config";
import { AVAILABILITY, type AvailabilitySlot } from "@/lib/taxonomy";
import { HOST_CHAT_LANE_NOTE, HOST_SYSTEM_PROMPT, hostUserTurn, type HostContext } from "./prompts";
import { computeSignals, freeForEveryone, hostLane, worthATurn, type LastEvent } from "./signals";
import { EVENT_LENGTH_MS } from "@/lib/events/decide";
import {
  CHAT_LANE_TOOL_DEFINITIONS,
  CHAT_LANE_TOOLS,
  executeTool,
  isToolName,
  parseToolArgs,
  TOOL_DEFINITIONS,
  type ToolContext,
  type ToolOutcome,
} from "./tools";

export type TickOutcome = {
  communityId: string;
  outcome: "acted" | "no_action" | "rate_limited" | "skipped" | "error";
  tool?: string;
  detail?: string;
};

const LOCK_SECONDS = 90;
const TRANSCRIPT_SIZE = 40;
/** Communities with no messages in this long tick on the slow heartbeat (planning cadence, reminders). */
const QUIET_AFTER_MS = 2 * 24 * 3600_000;
const QUIET_COOLDOWN_SECONDS = 30 * 60;

const manilaTime = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const calendarDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  weekday: "long",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Background work (invite images). Routes pass next/server's after(); scripts just await. */
export type Defer = (task: () => Promise<void>) => void;

export type HostTickOptions = {
  /**
   * "mention": a member just wrote "@Host". The safety pass then runs alongside the turn instead of
   * before it, so a plain answer isn't kept waiting. Messages that look risky are already held when
   * posted; anything the pass flags gets a follow-up turn right after.
   * "plan": the fast model judged an @Host to be a meetup request and handed off (start_planning):
   * this turn plans on the full lane right away.
   */
  trigger?: "mention" | "plan";
};

/** One host turn for one community: safety pass, event lifecycle, then at most one action. */
export function runHostTick(communityId: string, defer?: Defer, opts: HostTickOptions = {}): Promise<TickOutcome> {
  return withAiScope({ communityId, bucket: "host" }, () => hostTick(communityId, defer, opts));
}

async function hostTick(communityId: string, defer: Defer | undefined, opts: HostTickOptions): Promise<TickOutcome> {
  const db = await getDb();
  if (!(await tryLockCommunity(communityId, LOCK_SECONDS))) return { communityId, outcome: "skipped", detail: "locked or paused" };

  const startedAt = nowIso();
  const [run] = await db.insert(agent_runs).values({ community_id: communityId, started_at: startedAt }).returning({ id: agent_runs.id });
  const runId = run.id;
  let tokens = 0;
  let thinking = false;
  // Mention turns: the safety pass started alongside the turn, and whether it flagged anything.
  let safetyInFlight: Promise<SafetyPassResult | null> | null = null;
  let followUp = false;
  let followUpOpts: HostTickOptions = {};
  /** Waits for a safety pass started alongside the turn (at most once), then posts any public-venue reminder. */
  const settleSafety = async () => {
    if (!safetyInFlight) return;
    const pending = safetyInFlight;
    safetyInFlight = null;
    const safety = await pending;
    if (!safety) return;
    tokens += safety.tokens;
    if (safety.flagged > 0) followUp = true;
    await nudgePrivateMeetups(communityId, runId);
  };
  const finish = async (o: TickOutcome) => {
    // The reply (if any) is posted: stop "thinking…" before waiting on a safety pass still running.
    if (thinking) {
      thinking = false;
      await publishTyping(communityId, "host", false);
    }
    await settleSafety();
    await db
      .update(agent_runs)
      .set({
        finished_at: nowIso(),
        outcome: o.outcome,
        input_tokens: tokens,
        error: o.outcome === "error" ? (o.detail ?? null) : null,
        detail: o.outcome === "error" ? null : (o.detail?.slice(0, 300) ?? o.tool ?? null),
      })
      .where(eq(agent_runs.id, runId));
    return o;
  };

  try {
    // F4 spending guard: kill switch, resting state, the group's daily cap, the global 80% line.
    const spend = await canSpend(communityId, 8000, "host");
    if (!spend.ok) {
      if (spend.reason === "community_cap") {
        await pauseCommunity(communityId, "cap", { note: "Hit its daily token cap." });
        await insertAction({ run_id: runId, community_id: communityId, tool: "host_resting", reason: "The host reached today's budget for this group and is resting until tomorrow.", status: "executed", args: {}, result: { reason: spend.reason } });
      } else if (spend.reason === "global_threshold") {
        await setGlobalKill(true, "auto", "80% of the daily budget");
      }
      // Safety still runs while the host rests.
      const safety = await runSafetyPass(communityId, runId);
      tokens += safety.tokens;
      return await finish({ communityId, outcome: "rate_limited", detail: `host resting: ${spend.reason}` });
    }

    // Private groups: join requests the instant review couldn't finish.
    await reviewPendingRequests(communityId);

    if (opts.trigger === "mention") {
      safetyInFlight = runSafetyPass(communityId, runId).catch((err) => {
        console.error("safety pass failed", communityId, err);
        return null;
      });
    } else {
      const safety = await runSafetyPass(communityId, runId);
      tokens += safety.tokens;
      await nudgePrivateMeetups(communityId, runId);
    }

    // Deterministic event steps (confirm/cancel, reminders, follow-ups) before the model decides.
    const lifecycle = await runEventLifecycle(communityId, runId);
    for (const eventId of lifecycle.invites) {
      if (defer) defer(() => generateInvite(eventId));
      else await generateInvite(eventId);
    }

    const now0 = Date.now();
    const [[community], members, recent, flags, events, [memory], [failedProposal], [lastAnswer]] = await Promise.all([
      db
        .select({
          name: communities.name,
          city: communities.city,
          interests: communities.interests,
          description: communities.description,
          is_demo: communities.is_demo,
          created_at: communities.created_at,
        })
        .from(communities)
        .where(eq(communities.id, communityId)),
      loadMembers(communityId),
      db
        .select({
          id: messages.id,
          sender_id: messages.sender_id,
          sender_type: messages.sender_type,
          body: messages.body,
          status: messages.status,
          created_at: messages.created_at,
        })
        .from(messages)
        .where(eq(messages.community_id, communityId))
        .orderBy(desc(messages.created_at), desc(messages.id))
        .limit(TRANSCRIPT_SIZE),
      loadOpenMessageFlags(communityId),
      loadEventsDetailed(communityId, { limit: 5 }),
      db
        .select({ summary: community_memory.summary, version: community_memory.version, updated_at: community_memory.updated_at })
        .from(community_memory)
        .where(eq(community_memory.community_id, communityId)),
      db
        .select({ at: agent_actions.created_at })
        .from(agent_actions)
        .where(
          and(
            eq(agent_actions.community_id, communityId),
            eq(agent_actions.tool, "propose_event"),
            inArray(agent_actions.status, ["rejected", "failed"]),
            gte(agent_actions.created_at, new Date(now0 - 24 * 3600_000).toISOString()),
          ),
        )
        .orderBy(desc(agent_actions.created_at))
        .limit(1),
      // The host's last real answer to someone (closes open "@Host" questions).
      db
        .select({ at: agent_actions.created_at })
        .from(agent_actions)
        .where(
          and(
            eq(agent_actions.community_id, communityId),
            eq(agent_actions.status, "executed"),
            inArray(agent_actions.tool, ["post_message", "propose_event"]),
          ),
        )
        .orderBy(desc(agent_actions.created_at))
        .limit(1),
    ]);
    if (!community) return await finish({ communityId, outcome: "error", detail: "community not found" });
    const now = Date.now();

    const personaIds = new Set(members.filter((m) => m.is_persona).map((m) => m.user_id));
    const nameOf = new Map(members.map((m) => [m.user_id, m.display_name]));
    const transcript = [...recent].reverse();
    const visible = transcript.filter((m) => m.status === "visible");

    const activeEvent = events.find((e) => ["proposed", "polling", "scheduled"].includes(e.status)) ?? null;
    const lastDone = events.find((e) => e.status === "done");
    const lastFinished = events.find((e) => e.status === "done" || e.status === "cancelled");
    const memoryUpdatedAt = memory?.updated_at && memory.version > 0 ? Date.parse(memory.updated_at) : 0;

    const signals = computeSignals({
      now,
      isDemo: community.is_demo,
      communityCreatedAt: Date.parse(community.created_at),
      messages: visible.map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        senderType: m.sender_type as "member" | "host" | "system",
        isPersona: !!m.sender_id && personaIds.has(m.sender_id),
        body: m.body,
        createdAt: Date.parse(m.created_at),
      })),
      members: members.map((m) => ({
        id: m.user_id,
        isPersona: m.is_persona,
        welcomedAt: m.welcomed_at ? Date.parse(m.welcomed_at) : null,
      })),
      activeEvent: !!activeEvent,
      lastEvent: lastFinished ? lastEventOf(lastFinished) : null,
      lastProposalFailedAt: failedProposal ? Date.parse(failedProposal.at) : null,
      lastAnswerAt: lastAnswer ? Date.parse(lastAnswer.at) : null,
      messagesSinceMemory: visible.filter((m) => Date.parse(m.created_at) > memoryUpdatedAt).length,
      planRequested: opts.trigger === "plan",
    });

    const messageIds = new Set(transcript.map((m) => m.id));
    let { openFlags, actionableFlags } = flagsOnTranscript(flags, messageIds);

    // F4 loop detector: 5+ host messages in a row with no member reply pauses the group.
    if (await detectLoop(communityId)) {
      await insertAction({ run_id: runId, community_id: communityId, tool: "host_resting", reason: "The host posted several times with no replies, so it paused itself and alerted the team.", status: "executed", args: {}, result: { reason: "loop" } });
      return await finish({ communityId, outcome: "rate_limited", detail: "loop detected" });
    }

    // A member's own "@Host" comes first. A promoted idea waits for the next turn, so it can't turn
    // this one into a planning turn and leave the question unanswered.
    const memberAsked = signals.hostMentioned;
    // F5: members reached quorum on a plan idea: the host should propose it now.
    const promotions = memberAsked ? [] : await pendingPromotions(communityId);
    if (promotions.length) {
      signals.eventRequested = true;
      signals.hostMentioned = true;
    }

    // F1 small-group mode: while a group is forming the host only answers @mentions and welcomes.
    const [{ status: groupStatus }] = await db.select({ status: communities.status }).from(communities).where(eq(communities.id, communityId));
    if (groupStatus === "forming" && !signals.hostMentioned && signals.unwelcomedHumans.length === 0 && !actionableFlags) {
      return await finish({ communityId, outcome: "no_action", detail: "group still forming" });
    }

    if (!worthATurn(signals, actionableFlags)) {
      return await finish({ communityId, outcome: "no_action", detail: "nothing needs the host" });
    }

    const since = new Date(now - 3600_000).toISOString();
    const [{ n: recentActions }] = await db
      .select({ n: count() })
      .from(agent_actions)
      .where(and(eq(agent_actions.community_id, communityId), eq(agent_actions.status, "executed"), gte(agent_actions.created_at, since)));
    // Mindcraft (the shared demo group) serves a whole room at once; other groups use the setting.
    const actionCap = (await isDemoHub(communityId)) ? HUB_ACTIONS_PER_HOUR : await getSetting("agent_max_actions_per_hour");
    if (recentActions >= actionCap) {
      return await finish({ communityId, outcome: "rate_limited", detail: "hourly action cap" });
    }

    const lane = hostLane(signals, { hasOpenSafetyFlags: actionableFlags, pendingPromotions: promotions.length, planRequested: opts.trigger === "plan" });
    if (lane === "full" && safetyInFlight) {
      // Planning or safety work decides on this turn's safety findings, so wait for them here.
      await settleSafety();
      followUp = false;
      ({ openFlags, actionableFlags } = flagsOnTranscript(await loadOpenMessageFlags(communityId), messageIds));
    }

    const availabilityCounts: Record<string, number> = {};
    for (const m of members) for (const slot of m.availability) {
      const label = AVAILABILITY[slot as AvailabilitySlot];
      if (label) availabilityCounts[label] = (availabilityCounts[label] ?? 0) + 1;
    }

    // Times every real member is free: the host plans there, so everyone can make it.
    const everyoneFree = freeForEveryone(members.map((m) => ({ availability: m.availability, isPersona: m.is_persona })));

    const unwelcomed = new Set(signals.unwelcomedHumans);
    const context: HostContext = {
      now_manila: manilaTime.format(now),
      calendar: Array.from({ length: 14 }, (_, i) => calendarDay.format(now + i * 86_400_000)),
      community: { name: community.name, city: community.city, interests: community.interests, description: community.description },
      signals: {
        host_mentioned: signals.hostMentioned,
        event_planning_due: signals.eventPlanningDue,
        members_asked_for_event: signals.eventRequested,
        persona_only_streak: signals.personaOnlyStreak,
        minutes_since_last_message: signals.minutesSinceLastMessage,
        memory_stale: signals.memoryStale,
        host_spoke_recently: signals.hostCooldown,
      },
      members: members.map((m) => ({
        id: m.user_id,
        name: m.display_name,
        interests: m.interests,
        availability: m.availability.map((s) => AVAILABILITY[s as AvailabilitySlot] ?? s),
      })),
      availability_counts: availabilityCounts,
      free_for_everyone: everyoneFree.map((s) => AVAILABILITY[s as AvailabilitySlot] ?? s),
      new_members: members
        .filter((m) => unwelcomed.has(m.user_id))
        .map((m) => ({ id: m.user_id, name: m.display_name, interests: m.interests })),
      flagged_messages: [...openFlags.entries()].map(([id, f]) => ({ message_id: id, type: f.type, severity: f.severity })),
      active_event: activeEvent
        ? {
            title: activeEvent.title,
            status: activeEvent.status,
            starts: activeEvent.starts_at ? manilaTime.format(Date.parse(activeEvent.starts_at)) : null,
            venue: activeEvent.venue_name,
            going: activeEvent.event_rsvps.filter((r) => r.status === "going").length,
            waitlist: activeEvent.event_rsvps.filter((r) => r.status === "waitlist").length,
            capacity: activeEvent.capacity,
            poll_votes: Object.fromEntries(
              (activeEvent.polls[0]?.options ?? []).map((o, i) => [
                o,
                (activeEvent.polls[0]?.poll_votes ?? []).filter((v) => v.option_index === i).length,
              ]),
            ),
          }
        : null,
      open_polls: [],
      memory_notes:
        (promotions.length
          ? `Members reached quorum (via Week ahead) on: ${promotions.map((p) => `"${p.title}"${p.day_label ? ` (${p.day_label})` : ""}`).join(", ")}. Propose this meetup now with propose_event. `
          : "") + (memory?.summary ?? ""),
      transcript: transcript.map((m) => ({
        id: m.id,
        from: m.sender_type === "host" ? "AI host (you)" : m.sender_type === "system" ? "system" : (nameOf.get(m.sender_id ?? "") ?? "member"),
        kind: m.sender_type,
        text: m.status === "removed" ? "[removed by host]" : m.status === "held" ? `[held, not visible to members] ${m.body}` : m.body,
        at: manilaTime.format(Date.parse(m.created_at)),
      })),
    };

    const toolCtx: ToolContext = {
      communityId,
      runId,
      now,
      messageIds,
      memberIds: new Set(members.map((m) => m.user_id)),
      unwelcomedHumans: unwelcomed,
      openFlags,
      hostCooldown: signals.hostCooldown,
      hostMentioned: signals.hostMentioned,
      eventRequested: signals.eventRequested,
      activeEvent: !!activeEvent,
      scheduledEvent:
        activeEvent?.status === "scheduled" ? { id: activeEvent.id, title: activeEvent.title } : null,
      city: community.city,
      memberCount: members.length,
      everyoneFree,
      isFirstMeetup: !lastDone,
      extraTokens: 0,
      recentBodies: transcript.map((m) => m.body),
      memoryVersion: memory?.version ?? 0,
    };

    // Members see "AI host is thinking…" while the model decides.
    thinking = true;
    await publishTyping(communityId, "host", true);

    // Quick chat turns run on the fast model with the chat tools; planning and safety on Muse Spark.
    const chatLane = lane === "chat";
    const conversation: ChatMessage[] = [
      { role: "system", content: HOST_SYSTEM_PROMPT },
      ...(chatLane ? [{ role: "system" as const, content: HOST_CHAT_LANE_NOTE }] : []),
      { role: "user", content: hostUserTurn(context) },
    ];

    // At most two model calls: if the first tool call is rejected, the host sees why and may retry once.
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await text.chat({
        messages: conversation,
        tools: chatLane ? CHAT_LANE_TOOL_DEFINITIONS : TOOL_DEFINITIONS,
        singleToolCall: true,
        route: chatLane ? "host_reply" : "host_turn",
        // Low effort on both lanes: every host turn runs on Claude Haiku, and speed matters most in chat.
        reasoningEffort: "low",
        maxTokens: 6000,
      });
      tokens += res.usage.inputTokens + res.usage.outputTokens;

      const call = res.toolCalls[0];
      if (!call) {
        const planning = promotions.length > 0 && !activeEvent;
        if (attempt === 0 && (memberAsked || planning)) {
          // F8: an @Host question always gets an answer. The text without a tool is the model's own
          // note (often "already answered…"), never posted: ask once more for a real reply.
          const nudge = memberAsked
            ? "A member called you with @Host and is still waiting. Answer them now with a tool (post_message, or start_planning for a meetup request)."
            : "Members reached quorum on this idea. Propose it now with propose_event. If it is not a safe, public activity you can plan, reply with no tool call.";
          conversation.push({ role: "assistant", content: res.content ?? "", raw: res.raw }, { role: "user", content: nudge });
          continue;
        }
        if (memberAsked) await mentionFallback(communityId, runId);
        else if (planning) {
          const ids = promotions.map((p) => p.id).join(",");
          if ((await ideaStrikes(communityId, ids)) + 1 >= IDEA_STRIKES) await setAsideIdeas(communityId, runId, promotions);
          return await finish({ communityId, outcome: "no_action", detail: `${IDEA_NOT_PLANNED}${ids}: ${res.content?.slice(0, 160) ?? ""}` });
        }
        return await finish({ communityId, outcome: "no_action", detail: res.content?.slice(0, 200) ?? undefined });
      }

      const name = call.name;
      // The chat lane offers only its own tools; the full lane plans itself, so it never hands off.
      const allowed = isToolName(name) && (chatLane ? CHAT_LANE_TOOLS.includes(name) : name !== "start_planning");
      const parsed = allowed ? parseToolArgs(name, call.arguments) : ({ ok: false, error: isToolName(name) ? "not available in this turn" : "unknown tool" } as const);
      const reason = parsed.ok ? String((parsed.args as { reason?: string }).reason ?? "") : "";
      const outcome: ToolOutcome =
        parsed.ok && allowed ? await executeTool(name, parsed.args, toolCtx) : { ok: false, error: parsed.ok ? "unknown tool" : parsed.error };
      tokens += toolCtx.extraTokens;
      toolCtx.extraTokens = 0;

      await insertAction({
        run_id: runId,
        community_id: communityId,
        tool: name.slice(0, 60),
        args: parsed.ok ? parsed.args : { raw: call.arguments.slice(0, 2000) },
        reason: reason || "(invalid call)",
        status: outcome.ok ? "executed" : "rejected",
        result: outcome.ok ? outcome.result : { error: outcome.error },
      });

      if (outcome.ok && name === "propose_event") {
        const eventId = (outcome.result as { event_id?: string } | null)?.event_id;
        if (eventId) await linkPromotionsToEvent(communityId, eventId);
      }
      if (outcome.ok && name === "start_planning") {
        // The member got a quick acknowledgement; the planning turn runs right after this one.
        followUp = true;
        followUpOpts = { trigger: "plan" };
      }
      if (outcome.ok) return await finish({ communityId, outcome: "acted", tool: name });

      conversation.push(
        { role: "assistant", content: res.content, toolCalls: [call], raw: res.raw },
        { role: "tool", toolCallId: call.id, content: JSON.stringify({ rejected: outcome.error }) },
      );
    }
    if (memberAsked) await mentionFallback(communityId, runId);
    return await finish({ communityId, outcome: "no_action", detail: "tool calls rejected" });
  } catch (err) {
    if (err instanceof AiPausedError) return await finish({ communityId, outcome: "rate_limited", detail: err.message });
    console.error("host tick failed", communityId, err);
    return await finish({ communityId, outcome: "error", detail: err instanceof Error ? err.message.slice(0, 300) : "error" });
  } finally {
    if (thinking) await publishTyping(communityId, "host", false);
    await unlockCommunity(communityId);
    // Take another turn now instead of waiting for the heartbeat when:
    // - a mention turn answered before its safety pass finished, and the pass flagged something
    //   (the next turn sees the open flags, so it acts on them on the full lane), or
    // - someone wrote "@Host" while this turn held the lock: their own turn was skipped as "locked",
    //   so without this the question would wait for the next heartbeat.
    if (!followUp && (await mentionedSince(communityId, startedAt).catch(() => false))) {
      followUp = true;
      followUpOpts = { trigger: "mention" };
    }
    if (followUp) {
      const next = () => runHostTick(communityId, defer, followUpOpts).then(() => undefined);
      if (defer) defer(next);
      else await next();
    }
  }
}

/** Did a member call the host ("@Host") in a visible message posted after `since`? */
async function mentionedSince(communityId: string, since: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .select({ body: messages.body })
    .from(messages)
    .where(
      and(
        eq(messages.community_id, communityId),
        eq(messages.sender_type, "member"),
        eq(messages.status, "visible"),
        gt(messages.created_at, since),
      ),
    )
    .orderBy(desc(messages.created_at))
    .limit(20);
  return rows.some((r) => HOST_MENTION.test(r.body));
}

type OpenFlagRow = { id: string; target_id: string; flag_type: string; severity: string };

/** Open safety flags on messages in this community. */
function loadOpenMessageFlags(communityId: string): Promise<OpenFlagRow[]> {
  return getDb().then((db) =>
    db
      .select({ id: safety_flags.id, target_id: safety_flags.target_id, flag_type: safety_flags.flag_type, severity: safety_flags.severity })
      .from(safety_flags)
      .where(and(eq(safety_flags.community_id, communityId), eq(safety_flags.target_type, "message"), eq(safety_flags.status, "open"))),
  );
}

/** The flags on messages the host can see, and whether any needs action (medium or high). */
function flagsOnTranscript(flags: OpenFlagRow[], messageIds: Set<number>) {
  const openFlags = new Map(
    flags
      .filter((f) => messageIds.has(Number(f.target_id)))
      .map((f) => [Number(f.target_id), { flagId: f.id, severity: f.severity as "low" | "medium" | "high", type: f.flag_type }]),
  );
  return { openFlags, actionableFlags: [...openFlags.values()].some((f) => f.severity !== "low") };
}

/** F8: the host answers every @Host. When the model gave no usable reply, a short holding reply. */
async function mentionFallback(communityId: string, runId: string) {
  const body = "I saw your message! I couldn't work that one out just now. Could you say it another way, or give me a bit more detail?";
  const msg = await insertMessage({ community_id: communityId, sender_type: "host", sender_id: null, body });
  await insertAction({ run_id: runId, community_id: communityId, tool: "post_message", reason: "Someone asked the host directly, so it always answers.", status: "executed", args: {}, result: { message_id: msg.id, fallback: true } });
}

/**
 * A promoted idea the host won't propose on this many separate turns is set aside. One turn isn't
 * enough: a model that fumbles its tool call once must not drop an idea members voted for.
 */
const IDEA_STRIKES = 3;
const IDEA_NOT_PLANNED = "idea not planned: ";

/** Earlier turns (last 24 hours) that were given these promoted ideas and didn't propose them. */
async function ideaStrikes(communityId: string, ids: string): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(agent_runs)
    .where(
      and(
        eq(agent_runs.community_id, communityId),
        gte(agent_runs.started_at, new Date(Date.now() - 24 * 3600_000).toISOString()),
        like(agent_runs.detail, `${IDEA_NOT_PLANNED}${ids}:%`),
      ),
    );
  return n;
}

/** The host was given a promoted idea on several turns and wouldn't propose it: close it, on the record. */
async function setAsideIdeas(communityId: string, runId: string, ideas: { id: string; title: string }[]) {
  await setAsidePromotions(communityId, ideas.map((i) => i.id));
  await insertAction({
    run_id: runId,
    community_id: communityId,
    tool: "set_aside_idea",
    reason: `Members picked ${ideas.map((i) => `"${i.title}"`).join(", ")}, but it isn't a safe public meetup the host can plan, so it set it aside.`,
    status: "executed",
    args: { suggestion_ids: ideas.map((i) => i.id) },
    result: null,
  });
}

/** When a finished event ended: its end time, else start + usual length; a cancelled one at its poll deadline. */
function lastEventOf(e: {
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  polls: { closes_at: string | null }[];
}): LastEvent {
  if (e.status === "cancelled") {
    const closed = e.polls[0]?.closes_at;
    return { status: "cancelled", endedAt: Date.parse(closed ?? e.created_at) };
  }
  const end = e.ends_at
    ? Date.parse(e.ends_at)
    : e.starts_at
      ? Date.parse(e.starts_at) + EVENT_LENGTH_MS
      : Date.parse(e.created_at);
  return { status: "done", endedAt: end };
}

const PRIVATE_MEETUP_NUDGE =
  "Friendly reminder: Hostless meetups always happen at public places like cafes, parks, or courts, " +
  "especially when we're meeting for the first time. Please don't share home addresses in the chat. " +
  "I'll always suggest a public venue for our plans!";

/** Someone suggested meeting at a private place: one calm, public reminder (no accusations). */
async function nudgePrivateMeetups(communityId: string, runId: string) {
  const db = await getDb();
  const flags = await db
    .select({ id: safety_flags.id })
    .from(safety_flags)
    .where(and(eq(safety_flags.community_id, communityId), eq(safety_flags.flag_type, "risky_event"), eq(safety_flags.status, "open")));
  if (!flags.length) return;
  const msg = await insertMessage({ community_id: communityId, sender_type: "host", sender_id: null, body: PRIVATE_MEETUP_NUDGE });
  await db
    .update(safety_flags)
    .set({ status: "reviewed", action_taken: "warned" })
    .where(inArray(safety_flags.id, flags.map((f) => f.id)));
  await insertAction({
    run_id: runId,
    community_id: communityId,
    tool: "safety_nudge",
    reason: "Someone suggested meeting at a private place, so the host reminded everyone that meetups happen at public venues.",
    status: "executed",
    args: {},
    result: { message_id: msg.id },
  });
}

/** Cron entry point: tick communities until the time budget runs out. */
export async function runAllTicks(defer: Defer, timeBudgetMs = 45_000, cooldownSeconds = 90): Promise<TickOutcome[]> {
  const started = Date.now();
  const db = await getDb();
  const since = new Date(Date.now() - QUIET_AFTER_MS).toISOString();
  const demoOn = await demoModeOn();
  const due = await db
    .select({ id: communities.id, is_demo: communities.is_demo })
    .from(communities)
    .where(
      and(
        eq(communities.agent_paused, false),
        or(isNull(communities.host_next_at), lt(communities.host_next_at, nowIso())),
      ),
    )
    // NULLs sort first in SQLite ascending order: never-ticked communities go first.
    .orderBy(asc(communities.host_next_at))
    .limit(25);

  const results: TickOutcome[] = [];
  for (const c of due) {
    if (Date.now() - started > timeBudgetMs) break;
    if (c.is_demo && !demoOn) continue;
    // Quiet communities still get turns (the host plans meetups on its own), on a slower heartbeat.
    const [{ n }] = await db
      .select({ n: count() })
      .from(messages)
      .where(and(eq(messages.community_id, c.id), gte(messages.created_at, since)));
    if (!(await claimHostTurn(c.id, n ? cooldownSeconds : QUIET_COOLDOWN_SECONDS))) continue;
    results.push(await runHostTick(c.id, defer));
  }
  return results;
}

/** Viewer-triggered turn (demo responsiveness). Shares the cooldown with the cron. */
export async function maybeHostTurn(communityId: string, defer: Defer, cooldownSeconds = 45): Promise<TickOutcome | null> {
  if (!(await claimHostTurn(communityId, cooldownSeconds))) return null;
  return runHostTick(communityId, defer);
}
