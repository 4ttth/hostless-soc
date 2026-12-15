// When simulated members may speak. Pure, so it's unit-tested; simulate.ts does the reads and posts.
//
// Simulated members are background, not the show. They answer a real member who talks to them
// (an @mention, or their name at the start of a message). They only start a conversation of their
// own once the group has enough real people to make that worthwhile, and even then rarely: after a
// quiet spell, never twice in a row, and never in reply to each other.

import { findMentions } from "@/lib/chat/mentions";

/** Real (non-simulated) members a group needs before simulated members may start a conversation. */
export const MIN_REAL_MEMBERS_TO_INITIATE = 5;
/** How long the chat must be quiet before a simulated member starts a conversation. */
export const INITIATE_AFTER_QUIET_MS = 15 * 60_000;
/** Shortest time between a simulated message and a simulated member starting a new conversation. */
export const INITIATE_MIN_GAP_MS = 45 * 60_000;
/** Simulated messages per hour in one group, replies included. */
export const PERSONA_HOURLY_CAP = 12;
/** Most simulated members that answer in one turn (only ones a real member addressed). */
export const MAX_REPLIERS = 2;

export type TurnMessage = {
  sender_id: string | null;
  sender_type: string;
  body: string;
  status: string;
  created_at: string;
};
export type PersonaRef = { id: string; name: string };

export type TurnDecision =
  | { kind: "reply"; speakerIds: string[] }
  | { kind: "initiate" }
  | { kind: "skip"; reason: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Simulated members a message talks to: "@Ivy Santos" or "@Ivy", or the name opening the message
 * ("Ivy, …", "hi Ivy!"). A first name in passing ("pure joy") doesn't count.
 */
export function addressedPersonas(body: string, personas: PersonaRef[]): string[] {
  const names = personas.flatMap((p) => {
    const full = p.name.trim();
    const first = full.split(/\s+/)[0] ?? "";
    return [{ id: p.id, name: full }, ...(first && first !== full ? [{ id: p.id, name: first }] : [])];
  });
  const found = new Set(findMentions(body, names).userIds);
  for (const n of names) {
    if (!n.name) continue;
    const vocative = new RegExp(`^\\s*(?:(?:hi|hey|hello|yo|uy|oy|musta|kumusta)[\\s,]+)?${escape(n.name)}\\s*[,:!?]`, "i");
    if (vocative.test(body)) found.add(n.id);
  }
  // Keep the personas' own order so the result is stable.
  return personas.map((p) => p.id).filter((id) => found.has(id));
}

/**
 * What simulated members may do this turn. `transcript` is oldest first and already excludes held
 * messages; `realMemberIds` are the group's non-simulated members.
 */
export function decidePersonaTurn(input: {
  transcript: TurnMessage[];
  personas: PersonaRef[];
  realMemberIds: Set<string>;
  now: number;
}): TurnDecision {
  const { transcript, personas, realMemberIds, now } = input;
  const personaIds = new Set(personas.map((p) => p.id));
  const isPersona = (m: TurnMessage) => !!m.sender_id && personaIds.has(m.sender_id);
  const isReal = (m: TurnMessage) => m.sender_type === "member" && !!m.sender_id && realMemberIds.has(m.sender_id);

  const personaLastHour = transcript.filter((m) => isPersona(m) && Date.parse(m.created_at) > now - 3600_000).length;
  if (personaLastHour >= PERSONA_HOURLY_CAP) return { kind: "skip", reason: "hourly cap" };

  let lastPersona = -1;
  for (let i = transcript.length - 1; i >= 0; i--) {
    if (isPersona(transcript[i])) {
      lastPersona = i;
      break;
    }
  }
  const sinceLastPersona = transcript.slice(lastPersona + 1);

  // 1. A real member talked to a simulated member since one last spoke: that one answers.
  const addressed: string[] = [];
  for (const m of sinceLastPersona) {
    if (!isReal(m) || m.status === "removed") continue;
    for (const id of addressedPersonas(m.body, personas)) if (!addressed.includes(id)) addressed.push(id);
  }
  if (addressed.length > 0) return { kind: "reply", speakerIds: addressed.slice(0, MAX_REPLIERS) };

  // 2. Nobody asked. Small groups get no unprompted chatter at all.
  if (realMemberIds.size < MIN_REAL_MEMBERS_TO_INITIATE) return { kind: "skip", reason: "group too small" };

  // 3. Big enough: start a conversation now and then, never on top of another simulated message.
  const last = transcript.at(-1);
  if (last && isPersona(last)) return { kind: "skip", reason: "waiting for humans" };
  if (lastPersona >= 0) {
    if (!sinceLastPersona.some(isReal)) return { kind: "skip", reason: "waiting for humans" };
    if (now - Date.parse(transcript[lastPersona].created_at) < INITIATE_MIN_GAP_MS) {
      return { kind: "skip", reason: "spoke recently" };
    }
  }
  if (last && now - Date.parse(last.created_at) < INITIATE_AFTER_QUIET_MS) return { kind: "skip", reason: "chat is active" };
  return { kind: "initiate" };
}
