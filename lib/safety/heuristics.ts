// Fast, explainable trust & safety checks. Pure functions, unit-tested in heuristics.test.ts.
// They complement the Muse Spark classifier: rules are instant and predictable; the model
// handles nuance (Taglish, sarcasm, new scam scripts).

/**
 * Patterns strong enough to hold a message BEFORE anyone sees it.
 * Applied to every member message as it is stored (lib/data/messages.ts insertMessage).
 */
export const HOLD_RULES: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /(send|pay|transfer|deposit|padala|bayad|magbayad)\W+(\S+\W+){0,6}(gcash|g-cash|maya|paymaya|bank|bdo|bpi|crypto|usdt)/i,
    reason: "asks for money through a payment channel",
  },
  {
    pattern: /(\d+\s*k?|₱\s*\d[\d,]*|php\s*\d[\d,]*)\W+(\S+\W+){0,3}(via|thru|through|sa)\W+(gcash|g-cash|maya|paymaya)/i,
    reason: "names an amount to pay via e-wallet",
  },
  { pattern: /(guaranteed|sure|fixed)\W+(\S+\W+){0,3}(returns?|profit|income|kita)/i, reason: "promises guaranteed returns" },
  {
    pattern: /\d+\s*%\s*(weekly|daily|monthly|a week|a day|per week|per day|kada linggo)/i,
    reason: "promises a percentage return",
  },
  { pattern: /(bit\.ly|tinyurl\.com|cutt\.ly|t\.me|wa\.me|shorturl\.at)\//i, reason: "uses a link shortener or chat-app link" },
];

const OFF_PLATFORM = /(telegram|whatsapp|viber)/i;
const OFF_PLATFORM_BAIT = /(slot|invest|earn|profit|limited|hurry|last chance|kita)/i;

/** Moving the chat (or one person) to Messenger counts as going to private messages. */
const MESSENGER = /\b(messenger|msgr)\b|\bm\.me\//i;
export const MESSENGER_REASON = "moves the chat to Messenger (private messages)";

export function movesToMessenger(text: string): boolean {
  return MESSENGER.test(text);
}

/**
 * Other social apps a member may be pulling people towards. Not held: chat shows a warning under the
 * message instead. Scam-sounding mentions of Telegram, WhatsApp or Viber are still held by holdReason.
 */
const OTHER_APPS: { pattern: RegExp; name: string }[] = [
  { pattern: /\b(instagram|insta)\b|\b(on|sa|my|add|follow|dm)\s+(me\s+)?(on\s+)?ig\b/i, name: "Instagram" },
  { pattern: /\btik\s?tok\b/i, name: "TikTok" },
  { pattern: /\bfacebook\b|\b(on|sa|my|add)\s+(me\s+)?(on\s+)?fb\b/i, name: "Facebook" },
  { pattern: /\btelegram\b|\bt\.me\//i, name: "Telegram" },
  { pattern: /\bwhats\s?app\b|\bwa\.me\//i, name: "WhatsApp" },
  { pattern: /\bviber\b/i, name: "Viber" },
  { pattern: /\bdiscord\b/i, name: "Discord" },
  { pattern: /\bsnap\s?chat\b/i, name: "Snapchat" },
  { pattern: /\btwitter\b|\b(on|sa|my|add)\s+(me\s+)?(on\s+)?x\b/i, name: "X" },
  { pattern: /\bthreads app\b|\bon threads\b/i, name: "Threads" },
  { pattern: /\bsignal app\b|\bon signal\b/i, name: "Signal" },
  { pattern: /\b(we\s?chat|kakao\s?talk|line app)\b/i, name: "another chat app" },
];

/** The other social app a message names, if any (Messenger is held instead, so it isn't here). */
export function otherAppMention(text: string): string | null {
  return OTHER_APPS.find((a) => a.pattern.test(text))?.name ?? null;
}

export function holdReason(text: string): string | null {
  for (const r of HOLD_RULES) if (r.pattern.test(text)) return r.reason;
  if (movesToMessenger(text)) return MESSENGER_REASON;
  if (OFF_PLATFORM.test(text) && OFF_PLATFORM_BAIT.test(text)) return "pushes an earning offer to a private chat app";
  return null;
}

const SIGNALS: { pattern: RegExp; weight: number; reason: string }[] = [
  { pattern: /\b(gcash|g-cash|maya|paymaya|bank transfer|usdt|crypto|bitcoin|forex)\b/i, weight: 2, reason: "mentions payment or crypto" },
  { pattern: /\b(invest(ment)?|passive income|kita agad|earn \d|profit|returns?)\b/i, weight: 2, reason: "investment pitch" },
  { pattern: /\b(limited slots?|last chance|hurry|today only|ngayon na|first come|before (it'?s|slots?) (gone|run out))\b/i, weight: 2, reason: "pressure tactic" },
  { pattern: /\b(dm me|pm me|message me|add me on|chat me on)\b/i, weight: 1, reason: "pushes private contact" },
  { pattern: /\b(telegram|whatsapp|viber|signal app)\b/i, weight: 1, reason: "mentions an off-platform app" },
  { pattern: /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ph|io|xyz|top|link|click)\b/i, weight: 1, reason: "contains a link" },
  { pattern: /(💰|💸|🤑|🔥{2,}|💯{2,})/u, weight: 1, reason: "money/hype emojis" },
];

export type Assessment = { score: number; severity: "none" | "low" | "medium" | "high"; reasons: string[]; hold: string | null };

/** Scam/spam risk for one message. */
export function assessMessage(text: string): Assessment {
  const hold = holdReason(text);
  const reasons: string[] = hold ? [hold] : [];
  let score = hold ? 4 : 0;
  for (const s of SIGNALS) {
    if (s.pattern.test(text)) {
      score += s.weight;
      reasons.push(s.reason);
    }
  }
  const severity = score >= 5 ? "high" : score >= 3 ? "medium" : score >= 2 ? "low" : "none";
  return { score, severity, reasons: [...new Set(reasons)], hold };
}

/** "Meet at my place" style suggestions: risky for strangers' first meetups. */
const PRIVATE_MEETUP =
  /\b(my (house|place|condo|unit|apartment|room)|sa (bahay|condo|unit) (ko|namin)|our (house|place)|my address is|address ko|pick (you|u) up|sunduin (kita|ko kayo))\b/i;

export function suggestsPrivateMeetup(text: string): boolean {
  return PRIVATE_MEETUP.test(text);
}

/** Exact or near-exact repeats in a short window. */
export function isRepeatSpam(text: string, recentBySameSender: string[]): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const t = norm(text);
  return t.length >= 15 && recentBySameSender.filter((r) => norm(r) === t).length >= 2;
}

export type ProfileInput = {
  displayName: string;
  bio: string | null;
  accountAgeMs: number;
  messageCount: number;
  flaggedMessageCount: number;
};

/** Fake/scam profile signals. Explainable reasons, not a black box. */
export function profileRisk(p: ProfileInput): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const text = `${p.displayName} ${p.bio ?? ""}`;
  if (/\b(invest|crypto|forex|trading|financial (coach|advisor)|passive income|earn)\b/i.test(text)) {
    score += 2;
    reasons.push("profile advertises money-making");
  }
  if (/(💰|💸|🤑|dm me|pm me|telegram|whatsapp)/iu.test(text)) {
    score += 1;
    reasons.push("profile pushes private contact");
  }
  if (/https?:\/\/|www\.|@\w{3,}/i.test(p.bio ?? "")) {
    score += 1;
    reasons.push("bio contains links or handles");
  }
  if (p.accountAgeMs < 24 * 3600_000 && p.flaggedMessageCount > 0) {
    score += 2;
    reasons.push("brand-new account whose messages were flagged");
  }
  if (p.messageCount > 0 && p.flaggedMessageCount / p.messageCount >= 0.5 && p.flaggedMessageCount >= 2) {
    score += 2;
    reasons.push("most of their messages were flagged");
  }
  return { score, reasons };
}

export const FAKE_PROFILE_THRESHOLD = 3;

export type EventRiskInput = {
  venueType: "public" | "private" | "online";
  venueVerified: boolean;
  startsAt: number;
  isFirstMeetup: boolean;
};

const manilaHour = (t: number) => new Date(t + 8 * 3600_000).getUTCHours();

/** Risk shown on the event card and stored on the event. */
export function assessEventRisk(e: EventRiskInput): { level: "none" | "low" | "medium" | "high"; reasons: string[] } {
  const reasons: string[] = [];
  let level: "none" | "low" | "medium" | "high" = "none";
  const raise = (to: typeof level, why: string) => {
    const order = ["none", "low", "medium", "high"];
    if (order.indexOf(to) > order.indexOf(level)) level = to;
    reasons.push(why);
  };
  if (e.venueType === "private") raise(e.isFirstMeetup ? "high" : "medium", "Private location");
  const h = manilaHour(e.startsAt);
  if (h >= 21 || h < 6) raise("high", "Very late or very early hour");
  else if (h >= 19 && e.isFirstMeetup) raise("low", "Evening first meetup");
  if (e.venueType === "public" && !e.venueVerified) raise("low", "Venue not verified");
  return { level, reasons };
}
