import { describe, expect, it } from "vitest";
import {
  addressedPersonas,
  decidePersonaTurn,
  INITIATE_AFTER_QUIET_MS,
  INITIATE_MIN_GAP_MS,
  MAX_REPLIERS,
  MIN_REAL_MEMBERS_TO_INITIATE,
  PERSONA_HOURLY_CAP,
  type TurnMessage,
} from "./policy";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const MIN = 60_000;
const personas = [
  { id: "ivy", name: "Ivy Santos" },
  { id: "nico", name: "Nico Reyes" },
  { id: "joy", name: "Joy Dela Cruz" },
];
const realMembers = (n: number) => new Set(Array.from({ length: n }, (_, i) => `h${i}`));

/** A message `minsAgo` minutes before NOW. Persona and human ids are told apart by the sets above. */
const msg = (sender: string | null, minsAgo: number, body = "hello", sender_type = sender ? "member" : "host"): TurnMessage => ({
  sender_id: sender,
  sender_type,
  body,
  status: "visible",
  created_at: new Date(NOW - minsAgo * MIN).toISOString(),
});

const decide = (transcript: TurnMessage[], real: number) =>
  decidePersonaTurn({ transcript, personas, realMemberIds: realMembers(real), now: NOW });

describe("addressedPersonas", () => {
  it("finds @mentions by full or first name", () => {
    expect(addressedPersonas("@Ivy Santos what are you building?", personas)).toEqual(["ivy"]);
    expect(addressedPersonas("thanks @nico and @Joy!", personas)).toEqual(["nico", "joy"]);
  });

  it("finds a name opening the message", () => {
    expect(addressedPersonas("Ivy, how's the bootcamp?", personas)).toEqual(["ivy"]);
    expect(addressedPersonas("hi Nico! what stack?", personas)).toEqual(["nico"]);
  });

  it("ignores a name in passing and emails", () => {
    expect(addressedPersonas("that demo was pure joy, honestly", personas)).toEqual([]);
    expect(addressedPersonas("mail me at x@ivy.com", personas)).toEqual([]);
    expect(addressedPersonas("anyone up for Saturday?", personas)).toEqual([]);
  });
});

describe("decidePersonaTurn: the real-member gate", () => {
  const quietRoom = [msg("h0", 120, "anyone here?"), msg(null, 100, "Welcome!")];

  it(`stays quiet below ${MIN_REAL_MEMBERS_TO_INITIATE} real members, however quiet the room`, () => {
    for (let n = 0; n < MIN_REAL_MEMBERS_TO_INITIATE; n++) {
      expect(decide(quietRoom, n)).toEqual({ kind: "skip", reason: "group too small" });
      expect(decide([], n)).toEqual({ kind: "skip", reason: "group too small" });
    }
  });

  it(`may start a conversation at ${MIN_REAL_MEMBERS_TO_INITIATE} or more real members`, () => {
    expect(decide(quietRoom, MIN_REAL_MEMBERS_TO_INITIATE)).toEqual({ kind: "initiate" });
    expect(decide(quietRoom, MIN_REAL_MEMBERS_TO_INITIATE + 20)).toEqual({ kind: "initiate" });
  });

  it("does not count simulated members as real", () => {
    // 4 real + 3 simulated = 7 members, still too small.
    expect(decide(quietRoom, MIN_REAL_MEMBERS_TO_INITIATE - 1)).toEqual({ kind: "skip", reason: "group too small" });
  });

  it("still answers a real member who talks to a simulated one, even in a small group", () => {
    expect(decide([msg("h0", 1, "@Ivy what are you learning?")], 1)).toEqual({ kind: "reply", speakerIds: ["ivy"] });
  });

  it("does not answer real members who weren't talking to them", () => {
    expect(decide([msg("h0", 1, "hi everyone! I'm learning Rust")], 1)).toEqual({ kind: "skip", reason: "group too small" });
  });
});

describe("decidePersonaTurn: sparing when allowed", () => {
  const big = MIN_REAL_MEMBERS_TO_INITIATE;

  it("never starts a conversation while the chat is active", () => {
    const active = [msg("h0", 30), msg("h1", INITIATE_AFTER_QUIET_MS / MIN - 1)];
    expect(decide(active, big)).toEqual({ kind: "skip", reason: "chat is active" });
  });

  it("never posts on top of a simulated message (no persona back-and-forth)", () => {
    expect(decide([msg("h0", 200), msg("ivy", 100)], big)).toEqual({ kind: "skip", reason: "waiting for humans" });
  });

  it("waits for a real member between conversation starters", () => {
    expect(decide([msg("ivy", 200), msg(null, 100, "Saturday is on!")], big)).toEqual({ kind: "skip", reason: "waiting for humans" });
  });

  it("leaves a long gap after any simulated message", () => {
    const recent = [msg("ivy", INITIATE_MIN_GAP_MS / MIN - 5), msg("h0", INITIATE_AFTER_QUIET_MS / MIN + 1)];
    expect(decide(recent, big)).toEqual({ kind: "skip", reason: "spoke recently" });
    const longAgo = [msg("ivy", INITIATE_MIN_GAP_MS / MIN + 5), msg("h0", INITIATE_AFTER_QUIET_MS / MIN + 1)];
    expect(decide(longAgo, big)).toEqual({ kind: "initiate" });
  });

  it("ignores messages from simulated members and the host when looking for who was addressed", () => {
    expect(decide([msg("h0", 60), msg("nico", 40, "@Ivy you there?")], 1)).toEqual({ kind: "skip", reason: "group too small" });
    expect(decide([msg(null, 1, "Ivy, welcome!", "host")], 1)).toEqual({ kind: "skip", reason: "group too small" });
  });

  it("only answers mentions made since a simulated member last spoke", () => {
    const answered = [msg("h0", 5, "@Ivy hi"), msg("ivy", 4, "hey!")];
    expect(decide(answered, 1)).toEqual({ kind: "skip", reason: "group too small" });
  });

  it(`answers at most ${MAX_REPLIERS} addressed members per turn`, () => {
    const all = decide([msg("h0", 1, "@Ivy @Nico @Joy what are you all learning?")], 1);
    expect(all).toEqual({ kind: "reply", speakerIds: ["ivy", "nico", "joy"].slice(0, MAX_REPLIERS) });
  });

  it("stops at the hourly cap, replies included", () => {
    const busy = Array.from({ length: PERSONA_HOURLY_CAP }, (_, i) => msg(personas[i % 3].id, 50 - i));
    expect(decide([...busy, msg("h0", 1, "@Ivy hi")], big)).toEqual({ kind: "skip", reason: "hourly cap" });
  });
});
