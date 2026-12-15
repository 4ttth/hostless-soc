import type { SoundName } from "./engine";

// Which sound a new chat message makes, for the open chat and for push alike. Host messages about
// meetups each have their own, recognised by the lines lib/events/lifecycle.ts and the weekly wrap
// (lib/energy/data.ts) open with; classify.test.ts pins those openings.
// Moderation outcomes (held or removed messages) make no sound on purpose.

export type SoundMessage = {
  sender_type: string;
  status?: string;
  body: string;
  event_id?: string | null;
  poll_id?: string | null;
};

export const HOST_LINES = {
  confirmed: "It's official",
  reminder: "Reminder:",
  weeklyWrap: "Your weekly wrap is ready",
} as const;

export function messageSound(m: SoundMessage): SoundName | null {
  if (m.status && m.status !== "visible") return null;
  if (m.sender_type === "system") return null; // joins, leaves, "running late": quiet
  if (m.sender_type !== "host") return "receive";
  if (m.body.startsWith(HOST_LINES.confirmed)) return "notif-confirmed";
  if (m.poll_id) return "plan"; // the host proposing a meetup (or a vote)
  if (m.body.startsWith(HOST_LINES.reminder)) return "notif-day-before";
  if (m.event_id && /\b(calling it off|cancel(l?ed|ling)?)\b/i.test(m.body)) return "notif-cancelled";
  if (m.body.startsWith(HOST_LINES.weeklyWrap)) return "notif-digest";
  return "receive";
}
