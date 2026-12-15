// Time words for people, always in Manila time (every Hostless group is in the Philippines).
// Relative phrases ("in 2 days") replace ticking countdowns (IMPLEMENTATION-PLAN U1).

export const TIME_ZONE = "Asia/Manila";
const MANILA_OFFSET_MS = 8 * 3600_000;
const DAY_MS = 86_400_000;

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, ...opts });

export const formatters = {
  weekday: fmt({ weekday: "long" }),
  weekdayShort: fmt({ weekday: "short" }),
  monthShort: fmt({ month: "short" }),
  day: fmt({ day: "numeric" }),
  time: fmt({ hour: "numeric", minute: "2-digit" }),
  dateShort: fmt({ weekday: "short", month: "short", day: "numeric" }),
  dateTime: fmt({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
  dateLong: fmt({ weekday: "long", month: "short", day: "numeric" }),
};

/** Days since the epoch on the Manila calendar (for "today", "tomorrow", "in 3 days"). */
export function manilaDayNumber(t: number): number {
  return Math.floor((t + MANILA_OFFSET_MS) / DAY_MS);
}

/** ISO date (YYYY-MM-DD) of the Manila calendar day. */
export function manilaDate(t: number): string {
  return new Date(manilaDayNumber(t) * DAY_MS).toISOString().slice(0, 10);
}

/** Hour of day in Manila (0-23). */
export function manilaHour(t: number): number {
  return new Date(t + MANILA_OFFSET_MS).getUTCHours();
}

/** Day of week in Manila, 0 = Sunday. */
export function manilaWeekday(t: number): number {
  return new Date(t + MANILA_OFFSET_MS).getUTCDay();
}

/** Monday 00:00 Manila of the week containing t, as epoch ms. */
export function manilaWeekStart(t: number): number {
  const day = manilaDayNumber(t);
  const weekday = (manilaWeekday(t) + 6) % 7; // Monday = 0
  return (day - weekday) * DAY_MS - MANILA_OFFSET_MS;
}

/** Epoch ms for a Manila wall-clock time on the day containing t. */
export function manilaAt(t: number, hour: number, minute = 0): number {
  return manilaDayNumber(t) * DAY_MS - MANILA_OFFSET_MS + hour * 3600_000 + minute * 60_000;
}

/** "today", "tomorrow", "in 2 days", "yesterday", "3 days ago". */
export function relativeDay(target: number, now = Date.now()): string {
  const diff = manilaDayNumber(target) - manilaDayNumber(now);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  if (diff > 1) return diff < 14 ? `in ${diff} days` : `in ${Math.round(diff / 7)} weeks`;
  return `${-diff} days ago`;
}

/** "Saturday · in 2 days" / "Today · 4:00 PM". */
export function dayChip(target: number, now = Date.now()): string {
  const rel = relativeDay(target, now);
  if (rel === "today") return `Today · ${formatters.time.format(target)}`;
  if (rel === "tomorrow") return `Tomorrow · ${formatters.time.format(target)}`;
  return `${formatters.weekday.format(target)} · ${rel}`;
}

/** "Today · 7:00 PM" / "Saturday · Dec 20 · 7:00 PM": always with the time. */
export function dayAndTime(target: number, now = Date.now()): string {
  const chip = dayChip(target, now);
  const time = formatters.time.format(target);
  return chip.endsWith(time) ? chip : `${chip} · ${time}`;
}

/** "Started 5 min ago" / "Starts in 10 min" for the meetup time bar. */
export function minutesPhrase(target: number, now = Date.now()): string {
  const mins = Math.round((now - target) / 60_000);
  if (mins >= 0) return mins < 1 ? "Started just now" : mins < 60 ? `Started ${mins} min ago` : `Started ${Math.floor(mins / 60)} h ago`;
  const ahead = -mins;
  return ahead < 60 ? `Starts in ${ahead} min` : `Starts in ${Math.round(ahead / 60)} h`;
}

/** "Ana", "Ana and Paolo", "Ana, Paolo and 3 others". */
export function namesPhrase(names: string[], total = names.length, shown = 2): string {
  const first = names.slice(0, shown);
  const others = total - first.length;
  if (first.length === 0) return total ? `${total} ${total === 1 ? "person" : "people"}` : "";
  if (others <= 0) return first.length === 1 ? first[0] : `${first.slice(0, -1).join(", ")} and ${first.at(-1)}`;
  return `${first.join(", ")} and ${others} ${others === 1 ? "other" : "others"}`;
}

/** Which onboarding free-time tile a Manila time falls in: mornings until noon, afternoons until 5 PM. */
export function slotAt(t: number): `${"weekday" | "weekend"}_${"mornings" | "afternoons" | "evenings"}` {
  const day = manilaWeekday(t);
  const hour = manilaHour(t);
  return `${day === 0 || day === 6 ? "weekend" : "weekday"}_${hour < 12 ? "mornings" : hour < 17 ? "afternoons" : "evenings"}`;
}
