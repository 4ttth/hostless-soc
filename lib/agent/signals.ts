// Deterministic read of a community's state. The model chooses the action; these signals
// tell it what matters right now, and the guard uses them to block spammy behavior.
// Members call the host with "@Host" only (lib/chat/mentions.ts), so talk about "the host" doesn't summon it.

import { HOST_MENTION } from "@/lib/chat/mentions";

export const MIN_HOST_GAP_MS = 2 * 60_000;
export const MEMORY_STALE_AFTER = 25;

export type SignalMessage = {
  id: number;
  senderId: string | null;
  senderType: "member" | "host" | "system";
  isPersona: boolean;
  body: string;
  createdAt: number;
};

export type SignalMember = { id: string; isPersona: boolean; welcomedAt: number | null };

/** The most recent finished event: when it ended (or was called off) and how. */
export type LastEvent = { endedAt: number; status: "done" | "cancelled" };

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/**
 * Event cadence. The host plans on its own, even in a silent group: the first meetup a day after the
 * group forms, then a week after each meetup, or a few days after one was called off. Demo groups
 * run the same rules in minutes. A failed proposal (e.g. no verified venue) backs off so a group can't
 * spend tokens retrying every tick.
 */
export const CADENCE = {
  real: { firstAfter: DAY, afterDone: 7 * DAY, afterCancelled: 3 * DAY, retryAfterFailure: 6 * HOUR },
  demo: { firstAfter: 3 * 60_000, afterDone: 10 * 60_000, afterCancelled: 5 * 60_000, retryAfterFailure: 10 * 60_000 },
} as const;

/** Fewer people than this can't make a meetup worth planning. */
export const MIN_MEMBERS_FOR_EVENT = 3;

/** A silence this long, after a member spoke last, is worth one nudge from the host. */
export const SILENCE_NUDGE_MINUTES = 120;

export type SignalInput = {
  now: number;
  isDemo: boolean;
  communityCreatedAt: number;
  messages: SignalMessage[]; // oldest first
  members: SignalMember[];
  activeEvent: boolean; // proposed, polling, or scheduled
  lastEvent: LastEvent | null;
  /** When the host's last propose_event was rejected (no venue, unsafe option...), if recently. */
  lastProposalFailedAt: number | null;
  /** When the host last answered someone (a reply or a meetup proposal), if ever. */
  lastAnswerAt: number | null;
  messagesSinceMemory: number;
  /**
   * The fast model judged an @Host message to be a meetup request and handed off to planning
   * (start_planning). Counts as members asking, so planning is due now, within the usual limits.
   */
  planRequested?: boolean;
};

export type Signals = {
  unwelcomedHumans: string[];
  hostMentioned: boolean;
  minutesSinceLastMessage: number | null;
  /** Who spoke last. The silence nudge only follows a member, so the host never talks to an empty room twice. */
  lastSpeaker: "member" | "host" | "system" | null;
  personaOnlyStreak: number;
  eventPlanningDue: boolean;
  /** A real member asked the host to plan a meetup since the host last spoke. Skips the cadence wait. */
  eventRequested: boolean;
  memoryStale: boolean;
  hostCooldown: boolean;
};


/**
 * Words that ask for a meetup, in English and Tagalog. They only count next to a host mention from a real
 * member (never a persona), so ordinary chat about plans doesn't trigger a proposal.
 */
const PLAN_REQUEST =
  /\b(plan|plano|meet ?ups?|events?|schedule|sched|set up|i-?set|mag[- ]?set|venue|lugar|place|court|hanap|hanapan|mag[- ]?hanap|book|reserve|gala|kita tayo|magkita|laro)\b/i;

/** How long an unanswered "@Host" stays open, and how many other host messages it survives. */
export const REQUEST_OPEN_MS = 30 * 60_000;
const REQUEST_SURVIVES_HOST_MESSAGES = 2;

/**
 * "@Host" messages from real members that the host hasn't answered yet. Answering means a reply or a
 * meetup proposal (lastAnswerAt). Other host messages, like welcoming someone who just joined, don't
 * close the question; but after two of them, or 30 minutes, it lapses so it can't keep the host busy.
 */
export function openHostRequests(messages: SignalMessage[], now: number, lastAnswerAt: number | null): SignalMessage[] {
  const hostTimes = messages.filter((m) => m.senderType === "host").map((m) => m.createdAt);
  return messages.filter(
    (m) =>
      m.senderType === "member" &&
      !m.isPersona &&
      HOST_MENTION.test(m.body) &&
      m.createdAt > (lastAnswerAt ?? 0) &&
      now - m.createdAt < REQUEST_OPEN_MS &&
      hostTimes.filter((t) => t > m.createdAt).length < REQUEST_SURVIVES_HOST_MESSAGES,
  );
}

/** Did a member ask the host to plan? An open "@Host" plus a planning word from real members since then. */
export function eventRequested(messages: SignalMessage[], now: number, lastAnswerAt: number | null): boolean {
  const open = openHostRequests(messages, now, lastAnswerAt);
  if (open.length === 0) return false;
  const since = Math.min(...open.map((m) => m.createdAt));
  return messages.some((m) => m.senderType === "member" && !m.isPersona && m.createdAt >= since && PLAN_REQUEST.test(m.body));
}

export function computeSignals(input: SignalInput): Signals {
  const { now, messages } = input;
  const lastHostAt = Math.max(0, ...messages.filter((m) => m.senderType === "host").map((m) => m.createdAt));

  let personaOnlyStreak = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].senderType === "member" && messages[i].isPersona) personaOnlyStreak++;
    else break;
  }

  const last = messages.at(-1);
  return {
    unwelcomedHumans: input.members.filter((m) => !m.isPersona && m.welcomedAt === null).map((m) => m.id),
    hostMentioned: openHostRequests(messages, now, input.lastAnswerAt).length > 0,
    minutesSinceLastMessage: last ? Math.floor((now - last.createdAt) / 60_000) : null,
    lastSpeaker: last?.senderType ?? null,
    personaOnlyStreak,
    eventPlanningDue: planningDue(input),
    eventRequested: !!input.planRequested || eventRequested(messages, now, input.lastAnswerAt),
    memoryStale: input.messagesSinceMemory >= MEMORY_STALE_AFTER,
    hostCooldown: lastHostAt > 0 && now - lastHostAt < MIN_HOST_GAP_MS,
  };
}

/**
 * Time to plan a meetup? Depends on the calendar and group size, never on how chatty the group is,
 * unless a member asked the host to plan: then it's due now. Group size, one active event at a time and
 * the backoff after a rejected proposal still apply, so requests can't make the host loop.
 */
export function planningDue(input: SignalInput): boolean {
  if (input.activeEvent || input.members.length < MIN_MEMBERS_FOR_EVENT) return false;
  const c = input.isDemo ? CADENCE.demo : CADENCE.real;
  const { now } = input;
  if (input.lastProposalFailedAt !== null && now - input.lastProposalFailedAt < c.retryAfterFailure) return false;
  if (input.planRequested || eventRequested(input.messages, now, input.lastAnswerAt)) return true;
  // A new group waits before its first unasked proposal, even with seeded history (Mindcraft's last
  // meetup), so the people joining are in before the host picks times everyone is free.
  if (now - input.communityCreatedAt < c.firstAfter) return false;
  if (!input.lastEvent) return true;
  const wait = input.lastEvent.status === "done" ? c.afterDone : c.afterCancelled;
  return now - input.lastEvent.endedAt >= wait;
}

/** Is there anything worth spending a model call on? Saves tokens on idle communities. */
export function worthATurn(s: Signals, hasOpenSafetyFlags: boolean): boolean {
  if (hasOpenSafetyFlags || s.unwelcomedHumans.length > 0 || s.hostMentioned) return true;
  if (s.hostCooldown) return false;
  return (
    s.eventPlanningDue ||
    s.memoryStale ||
    s.personaOnlyStreak >= 6 ||
    // One nudge per silence: once the host has spoken into the quiet, it waits for a member.
    (s.lastSpeaker === "member" && s.minutesSinceLastMessage !== null && s.minutesSinceLastMessage >= SILENCE_NUDGE_MINUTES)
  );
}

/**
 * Which model runs this host turn. "chat": the fast model with the chat tools (@Host replies,
 * welcomes, topics, reminders, notes, and start_planning). "full": the Meta model with every tool,
 * for safety work, meetup planning and quorum promotions.
 * Every open @Host goes to the chat lane first: the fast model answers it, or, when it is really a
 * meetup request, acknowledges it and hands off (start_planning), which runs a full turn right away
 * with planRequested. Word lists can't tell "plan a meetup" from "what to bring to the meetup".
 */
export type HostLane = "chat" | "full";

export function hostLane(
  s: Pick<Signals, "eventPlanningDue" | "hostMentioned">,
  opts: { hasOpenSafetyFlags: boolean; pendingPromotions: number; planRequested?: boolean },
): HostLane {
  if (opts.hasOpenSafetyFlags || opts.pendingPromotions > 0 || opts.planRequested) return "full";
  if (s.hostMentioned) return "chat";
  return s.eventPlanningDue ? "full" : "chat";
}

/**
 * Free times every real member picked, so a meetup there fits everyone. Simulated members fit in
 * anywhere, so they only count in a group with no real members yet. Someone who picked no times
 * doesn't narrow it. Empty when the members share no time.
 */
export function freeForEveryone(members: { availability: string[]; isPersona: boolean }[]): string[] {
  const real = members.filter((m) => !m.isPersona && m.availability.length);
  const counted = real.length ? real : members.filter((m) => m.availability.length);
  if (!counted.length) return [];
  return counted.reduce<string[]>((shared, m) => shared.filter((s) => m.availability.includes(s)), [...counted[0].availability]);
}
