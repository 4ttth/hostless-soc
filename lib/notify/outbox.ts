import "server-only";
import { and, eq, gte, inArray, lt, lte } from "drizzle-orm";
import { outbox, user } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { getDb } from "@/lib/db";
import { platform } from "@/lib/platform";
import { renderEmail, type EmailContent } from "./template";

// The email outbox. enqueueEmail() writes a row (dedupe_key makes it idempotent); drainOutbox()
// runs every minute and sends through Cloudflare Email Sending, or keeps a preview when the binding
// or EMAIL_FROM isn't configured (local dev, tests). Addresses come from env, never code.

const MAX_ATTEMPTS = 5;

export function ownerAlertEmail(): string | null {
  return process.env.OWNER_ALERT_EMAIL?.trim() || null;
}

export function appUrl(path = "/"): string {
  const base = (process.env.APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

type Attachment = { filename: string; type: string; content: string };
type Renderer = (payload: Record<string, unknown>, ctx: { userId: string | null }) => Promise<(EmailContent & { attachments?: Attachment[] }) | null>;
const renderers = new Map<string, Renderer>();

/** Each email kind registers how to turn its payload into content (null = skip sending). */
export function registerEmail(kind: string, render: Renderer) {
  renderers.set(kind, render);
}

export async function enqueueEmail(o: {
  kind: string;
  userId?: string | null;
  toEmail?: string | null;
  payload: Record<string, unknown>;
  dedupeKey: string;
  sendAfter?: Date;
}) {
  const db = await getDb();
  await db
    .insert(outbox)
    .values({
      kind: o.kind,
      user_id: o.userId ?? null,
      to_email: o.toEmail ?? null,
      payload: o.payload,
      dedupe_key: o.dedupeKey.slice(0, 200),
      send_after: (o.sendAfter ?? new Date()).toISOString(),
    })
    .onConflictDoNothing();
}

/** Cancels queued mail whose dedupe key starts with a prefix (e.g. an event's reminders after a change). */
export async function cancelQueued(prefix: string) {
  const db = await getDb();
  await db
    .update(outbox)
    .set({ status: "skipped", last_error: "superseded" })
    // A range, not LIKE: D1 rejects LIKE patterns over 50 bytes, and "meetup:<event>:<user>:" is longer.
    .where(and(eq(outbox.status, "queued"), gte(outbox.dedupe_key, prefix), lt(outbox.dedupe_key, `${prefix}\uffff`)));
}

function transportMode(email: SendEmail | null | undefined): "cloudflare" | "preview" {
  if (process.env.EMAIL_TRANSPORT === "preview") return "preview";
  return email && process.env.EMAIL_FROM ? "cloudflare" : "preview";
}

export async function drainOutbox(limit = 25): Promise<{ sent: number; failed: number }> {
  const db = await getDb();
  const due = await db
    .select()
    .from(outbox)
    .where(and(eq(outbox.status, "queued"), lte(outbox.send_after, new Date().toISOString())))
    .limit(limit);
  if (!due.length) return { sent: 0, failed: 0 };
  const userIds = due.map((d) => d.user_id).filter((x): x is string => !!x);
  const emails = new Map(userIds.length ? (await db.select({ id: user.id, email: user.email }).from(user).where(inArray(user.id, userIds))).map((u) => [u.id, u.email]) : []);
  const { email } = await platform();
  const mode = transportMode(email);
  let sent = 0;
  let failed = 0;
  for (const row of due) {
    // Claim the row so an overlapping drain never sends it twice.
    const claimed = await db
      .update(outbox)
      .set({ attempts: row.attempts + 1 })
      .where(and(eq(outbox.id, row.id), eq(outbox.status, "queued"), eq(outbox.attempts, row.attempts)))
      .returning({ id: outbox.id });
    if (!claimed.length) continue;
    try {
      const to = row.to_email ?? (row.user_id ? emails.get(row.user_id) : null);
      const render = renderers.get(row.kind);
      const content = to && render ? await render(row.payload, { userId: row.user_id }) : null;
      if (!to || !content) {
        await db.update(outbox).set({ status: "skipped", last_error: !to ? "no address" : "nothing to send" }).where(eq(outbox.id, row.id));
        continue;
      }
      const { html, text } = renderEmail(content);
      if (mode === "cloudflare" && email) {
        await email.send({
          from: process.env.EMAIL_FROM!,
          to,
          subject: content.subject,
          html,
          text,
          attachments: content.attachments?.map((a) => ({ disposition: "attachment" as const, filename: a.filename, type: a.type, content: a.content })),
        });
      }
      await db.update(outbox).set({ status: "sent", sent_at: new Date().toISOString(), transport: mode, subject: content.subject, last_error: null }).where(eq(outbox.id, row.id));
      await track("email_sent", { kind: row.kind, transport: mode }, { userId: row.user_id });
      sent++;
    } catch (err) {
      failed++;
      const attempts = row.attempts + 1;
      await db
        .update(outbox)
        .set({
          status: attempts >= MAX_ATTEMPTS ? "failed" : "queued",
          send_after: new Date(Date.now() + 60_000 * 2 ** attempts).toISOString(),
          last_error: (err instanceof Error ? err.message : String(err)).slice(0, 300),
        })
        .where(eq(outbox.id, row.id));
    }
  }
  return { sent, failed };
}
