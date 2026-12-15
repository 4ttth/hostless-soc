import { describe, expect, it } from "vitest";
import { computeSignals, freeForEveryone, hostLane, worthATurn, type SignalInput, type SignalMessage } from "./signals";

const MIN = 60_000;
const now = Date.parse("2026-10-30T10:00:00Z");

function msg(id: number, minutesAgo: number, over: Partial<SignalMessage> = {}): SignalMessage {
  return { id, senderId: `p${id}`, senderType: "member", isPersona: true, body: "hi", createdAt: now - minutesAgo * MIN, ...over };
}

function input(over: Partial<SignalInput> = {}): SignalInput {
  return {
    now,
    isDemo: true,
    communityCreatedAt: now - 10 * MIN,
    messages: [],
    members: [],
    activeEvent: false,
    lastEvent: null,
    lastProposalFailedAt: null,
    lastAnswerAt: null,
    messagesSinceMemory: 0,
    ...over,
  };
}

describe("computeSignals", () => {
  it("finds humans the host hasn't welcomed (never personas)", () => {
    const s = computeSignals(
      input({
        members: [
          { id: "human", isPersona: false, welcomedAt: null },
          { id: "persona", isPersona: true, welcomedAt: null },
          { id: "old", isPersona: false, welcomedAt: now - MIN },
        ],
      }),
    );
    expect(s.unwelcomedHumans).toEqual(["human"]);
  });

  it("notices a human asking the host after the host last spoke", () => {
    const s = computeSignals(
      input({
        messages: [
          msg(1, 5, { senderType: "host", senderId: null }),
          msg(2, 1, { isPersona: false, body: "hey @Host, can we plan something?" }),
        ],
      }),
    );
    expect(s.hostMentioned).toBe(true);
  });

  it("keeps an @Host question open through a welcome, until the host answers", () => {
    const ask = msg(1, 5, { isPersona: false, body: "@Host what should we do first?" });
    const welcome = msg(2, 4, { senderType: "host", senderId: null });
    expect(computeSignals(input({ messages: [ask, welcome] })).hostMentioned).toBe(true);
    expect(computeSignals(input({ messages: [ask, welcome], lastAnswerAt: now - 3 * MIN })).hostMentioned).toBe(false);
    // Lapses after two other host messages, or half an hour.
    const another = msg(3, 3, { senderType: "host", senderId: null });
    expect(computeSignals(input({ messages: [ask, welcome, another] })).hostMentioned).toBe(false);
    const old = msg(1, 40, { isPersona: false, body: "@Host hello?" });
    expect(computeSignals(input({ messages: [old] })).hostMentioned).toBe(false);
  });

  it("only @Host calls the host, never just talking about the host", () => {
    const said = (body: string) => computeSignals(input({ messages: [msg(1, 1, { isPersona: false, body })] })).hostMentioned;
    expect(said("the host is great, thanks host")).toBe(false);
    expect(said("email me at me@host.com")).toBe(false);
    expect(said("@host what time?")).toBe(true);
  });

  it("ignores personas mentioning the host", () => {
    expect(computeSignals(input({ messages: [msg(1, 1, { body: "@Host is nice" })] })).hostMentioned).toBe(false);
  });

  it("counts persona-only streaks", () => {
    const s = computeSignals(
      input({ messages: [msg(1, 9, { isPersona: false }), msg(2, 8), msg(3, 7), msg(4, 6)] }),
    );
    expect(s.personaOnlyStreak).toBe(3);
  });

  const trio = ["a", "b", "c"].map((id) => ({ id, isPersona: false, welcomedAt: now - MIN }));
  const DAY = 24 * 3600_000;

  it("plans proactively in a silent group once it is old enough, unless an event is active", () => {
    expect(computeSignals(input({ members: trio })).eventPlanningDue).toBe(true);
    expect(computeSignals(input({ members: trio, activeEvent: true })).eventPlanningDue).toBe(false);
    expect(computeSignals(input({ members: trio.slice(0, 2) })).eventPlanningDue).toBe(false);
    expect(computeSignals(input({ members: trio, communityCreatedAt: now - MIN })).eventPlanningDue).toBe(false);
    const real = { isDemo: false, members: trio };
    expect(computeSignals(input({ ...real, communityCreatedAt: now - 25 * 3600_000 })).eventPlanningDue).toBe(true);
    expect(computeSignals(input({ ...real, communityCreatedAt: now - 5 * 3600_000 })).eventPlanningDue).toBe(false);
  });

  it("uses a weekly cadence from when the last meetup ended, and retries sooner after a cancellation", () => {
    const base = { isDemo: false, members: trio, communityCreatedAt: now - 30 * DAY };
    const done = (days: number) => input({ ...base, lastEvent: { endedAt: now - days * DAY, status: "done" } });
    const cancelled = (days: number) => input({ ...base, lastEvent: { endedAt: now - days * DAY, status: "cancelled" } });
    expect(computeSignals(done(8)).eventPlanningDue).toBe(true);
    expect(computeSignals(done(2)).eventPlanningDue).toBe(false);
    expect(computeSignals(cancelled(4)).eventPlanningDue).toBe(true);
    expect(computeSignals(cancelled(1)).eventPlanningDue).toBe(false);
  });

  it("lets a new demo group fill up before its first proposal, even with a seeded past meetup", () => {
    const seeded = { members: trio, lastEvent: { endedAt: now - 7 * DAY, status: "done" as const } };
    expect(computeSignals(input({ ...seeded, communityCreatedAt: now - MIN })).eventPlanningDue).toBe(false);
    expect(computeSignals(input({ ...seeded, communityCreatedAt: now - 4 * MIN })).eventPlanningDue).toBe(true);
    // Asking the host still plans right away.
    const ask = [msg(1, 0, { isPersona: false, body: "@Host plan a meetup" })];
    expect(computeSignals(input({ ...seeded, communityCreatedAt: now - MIN, messages: ask })).eventPlanningDue).toBe(true);
  });

  it("backs off after a rejected proposal", () => {
    const base = { isDemo: false, members: trio, communityCreatedAt: now - 30 * DAY };
    expect(computeSignals(input({ ...base, lastProposalFailedAt: now - 3600_000 })).eventPlanningDue).toBe(false);
    expect(computeSignals(input({ ...base, lastProposalFailedAt: now - 7 * 3600_000 })).eventPlanningDue).toBe(true);
  });

  it("plans right away when a member asks the host, skipping the cadence wait", () => {
    const fresh = { isDemo: false, members: trio, communityCreatedAt: now - 10 * MIN };
    const hostSpoke = msg(1, 5, { senderType: "host", senderId: null });
    const ask = (body: string, over: Partial<SignalMessage> = {}) =>
      computeSignals(input({ ...fresh, messages: [hostSpoke, msg(2, 1, { isPersona: false, body, ...over })] }));

    expect(ask("Wala eh, ikaw nga mag-hanap @Host.").eventPlanningDue).toBe(true);
    expect(ask("@Host can you plan a pickleball meetup tomorrow?").eventRequested).toBe(true);
    // Not a request: no host mention, no planning word, or written by a persona.
    expect(ask("let's plan a game tomorrow").eventPlanningDue).toBe(false);
    expect(ask("hey @Host, kumusta?").eventPlanningDue).toBe(false);
    expect(ask("@Host, plan a meetup", { isPersona: true }).eventPlanningDue).toBe(false);
    // Already answered: the host replied (or proposed) after the request.
    const answered = computeSignals(
      input({
        ...fresh,
        messages: [msg(1, 5, { isPersona: false, body: "@Host plan something" }), msg(2, 1, { senderType: "host", senderId: null })],
        lastAnswerAt: now - MIN,
      }),
    );
    expect(answered.eventPlanningDue).toBe(false);
  });

  it("treats a hand-off from the fast model (planRequested) as members asking", () => {
    const base = { isDemo: false, members: trio, communityCreatedAt: now - 10 * MIN };
    // No planning word at all: the fast model read the request from context.
    const messages = [msg(1, 1, { isPersona: false, body: "@Host tara Saturday, sino G?" })];
    const handedOff = computeSignals(input({ ...base, messages, planRequested: true }));
    expect(handedOff.eventRequested).toBe(true);
    expect(handedOff.eventPlanningDue).toBe(true);
    expect(computeSignals(input({ ...base, messages })).eventPlanningDue).toBe(false);
    // The usual limits still apply.
    expect(computeSignals(input({ ...base, messages, planRequested: true, activeEvent: true })).eventPlanningDue).toBe(false);
  });

  it("still respects group size, the active event and the failure backoff when asked", () => {
    const messages = [msg(1, 1, { isPersona: false, body: "@Host, plan a meetup please" })];
    const base = { isDemo: false, communityCreatedAt: now - 10 * MIN, messages };
    expect(computeSignals(input({ ...base, members: trio.slice(0, 2) })).eventPlanningDue).toBe(false);
    expect(computeSignals(input({ ...base, members: trio, activeEvent: true })).eventPlanningDue).toBe(false);
    expect(computeSignals(input({ ...base, members: trio, lastProposalFailedAt: now - 3600_000 })).eventPlanningDue).toBe(false);
  });

  it("puts the host on cooldown right after it speaks", () => {
    const s = computeSignals(input({ messages: [msg(1, 1, { senderType: "host", senderId: null })] }));
    expect(s.hostCooldown).toBe(true);
  });
});

describe("worthATurn", () => {
  it("always acts on safety flags and welcomes, even during cooldown", () => {
    const s = computeSignals(input({ messages: [msg(1, 1, { senderType: "host", senderId: null })] }));
    expect(worthATurn(s, true)).toBe(true);
    expect(worthATurn(s, false)).toBe(false);
  });

  it("nudges a silence once, only after a member spoke last", () => {
    const memberLast = computeSignals(input({ messages: [msg(1, 200, { isPersona: false })] }));
    expect(worthATurn(memberLast, false)).toBe(true);
    const hostLast = computeSignals(
      input({ messages: [msg(1, 400, { isPersona: false }), msg(2, 200, { senderType: "host", senderId: null })] }),
    );
    expect(worthATurn(hostLast, false)).toBe(false);
  });

  it("skips quiet, healthy communities", () => {
    const s = computeSignals(input({ messages: [msg(1, 5, { isPersona: false }), msg(2, 4)] }));
    expect(worthATurn(s, false)).toBe(false);
  });
});

describe("hostLane", () => {
  const quiet = { eventPlanningDue: false, hostMentioned: false };
  const none = { hasOpenSafetyFlags: false, pendingPromotions: 0 };

  it("sends plain chat turns (answers, welcomes, topics) to the fast lane", () => {
    expect(hostLane(quiet, none)).toBe("chat");
    expect(hostLane({ ...quiet, hostMentioned: true }, none)).toBe("chat");
  });

  it("sends every @Host to the fast lane first, even when planning is due", () => {
    // The fast model tells "plan a meetup" from "what to bring to the meetup", and hands off if needed.
    expect(hostLane({ ...quiet, hostMentioned: true, eventPlanningDue: true }, none)).toBe("chat");
  });

  it("keeps planning on the full lane", () => {
    expect(hostLane({ ...quiet, eventPlanningDue: true }, none)).toBe("full");
    expect(hostLane(quiet, { ...none, pendingPromotions: 1 })).toBe("full");
  });

  it("plans right away after the fast model hands off a meetup request", () => {
    expect(hostLane({ ...quiet, hostMentioned: true }, { ...none, planRequested: true })).toBe("full");
  });

  it("keeps safety work on the full lane, @Host or not", () => {
    expect(hostLane(quiet, { ...none, hasOpenSafetyFlags: true })).toBe("full");
    expect(hostLane({ ...quiet, hostMentioned: true }, { ...none, hasOpenSafetyFlags: true })).toBe("full");
  });
});

describe("freeForEveryone", () => {
  const real = (...availability: string[]) => ({ availability, isPersona: false });
  const persona = (...availability: string[]) => ({ availability, isPersona: true });

  it("keeps only the times every real member picked", () => {
    expect(freeForEveryone([real("weekday_evenings", "weekend_mornings"), real("weekend_mornings", "weekday_evenings"), real("weekday_evenings")])).toEqual(["weekday_evenings"]);
    expect(freeForEveryone([real("weekday_mornings"), real("weekend_evenings")])).toEqual([]);
  });

  it("lets simulated members fit in anywhere, and skips people who picked no times", () => {
    expect(freeForEveryone([real("weekday_afternoons"), persona("weekend_mornings"), real()])).toEqual(["weekday_afternoons"]);
    // With no real members yet, the simulated ones decide.
    expect(freeForEveryone([persona("weekday_evenings", "weekend_mornings"), persona("weekday_evenings")])).toEqual(["weekday_evenings"]);
    expect(freeForEveryone([])).toEqual([]);
  });
});
