// @mentions in chat. Pure, shared by the server (who to notify, whether the host was called) and the
// browser (highlighting, the @ menu). A mention is "@" + a member's display name, matched whole and
// case-insensitively; "@Host" always means the AI host. Members can't be named so as to take it over.

/** "@Host" as a word of its own (not part of an email address like name@host.com). */
export const HOST_MENTION = /(^|[^\w@.])@host\b/i;

export type MentionMember = { id: string; name: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Members whose names can be mentioned, longest first so "@Ana Cruz" wins over "@Ana". */
function candidates(members: MentionMember[]) {
  return members
    .filter((m) => m.name.trim().length > 0 && m.name.trim().toLowerCase() !== "host")
    .sort((a, b) => b.name.length - a.name.length)
    .map((m) => ({ id: m.id, re: new RegExp(`(^|[^\\w@.])@${escape(m.name.trim())}(?![\\w])`, "i") }));
}

export function findMentions(body: string, members: MentionMember[]): { host: boolean; userIds: string[] } {
  const userIds: string[] = [];
  let rest = body;
  for (const c of candidates(members)) {
    if (c.re.test(rest)) {
      userIds.push(c.id);
      // Blank the match so a shorter name inside it ("@Ana" in "@Ana Cruz") doesn't match again.
      rest = rest.replace(c.re, (m) => m.replace(/\S/g, " "));
    }
  }
  return { host: HOST_MENTION.test(body), userIds: [...new Set(userIds)] };
}

export type Segment = { text: string; mention?: "host" | string };

/** Splits a message into plain text and mentions, for highlighting. */
export function splitMentions(body: string, members: MentionMember[]): Segment[] {
  const names = [
    { id: "host", name: "Host" },
    ...members.filter((m) => m.name.trim() && m.name.trim().toLowerCase() !== "host"),
  ].sort((a, b) => b.name.length - a.name.length);
  if (!body.includes("@")) return [{ text: body }];
  const pattern = new RegExp(`(^|[^\\w@.])@(${names.map((n) => escape(n.name.trim())).join("|")})(?![\\w])`, "gi");
  const out: Segment[] = [];
  let last = 0;
  for (const m of body.matchAll(pattern)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start > last) out.push({ text: body.slice(last, start) });
    const found = names.find((n) => n.name.trim().toLowerCase() === m[2].toLowerCase());
    out.push({ text: `@${m[2]}`, mention: found?.id ?? "host" });
    last = start + m[2].length + 1;
  }
  if (last < body.length) out.push({ text: body.slice(last) });
  return out;
}

/** The "@word" being typed at the caret, if any (for the @ menu). */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,30})$/.exec(before);
  if (!m) return null;
  return { start: caret - m[2].length - 1, query: m[2] };
}
