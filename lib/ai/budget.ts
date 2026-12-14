import "server-only";
import { and, desc, eq, gte, isNull, ne, sql, sum } from "drizzle-orm";
import { ai_controls, ai_incidents, communities, messages, model_calls, nowIso, token_usage, type AiBucket, type HostRestReason } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { getSetting } from "@/lib/config";
import { getDb } from "@/lib/db";
import { isEnabled } from "@/lib/flags";
import { publishRefresh } from "@/lib/live/publish";
import { enqueueEmail, ownerAlertEmail } from "@/lib/notify/outbox";
import { COMMUNITY_DAILY_CAP, decideSpend, hostStreak, isSpike, LOOP_THRESHOLD, manilaDay, nextManilaMidnight, type SpendDecision } from "./budget-core";
import { currentAiScope } from "./scope";

// F4 AI spending guard: every model call is counted (recordUsage, from lib/models/log.ts) and gated
// (canSpend). Communities that hit their cap or loop rest; the global switch stops every host.

export class AiPausedError extends Error {
  constructor(readonly reason: string) {
    super(`AI paused: ${reason}`);
  }
}

const KILL = "global_kill";
const capKey = (id: string) => `cap:${id}`;

async function control(key: string): Promise<Record<string, unknown> | null> {
  const db = await getDb();
  const [row] = await db.select({ value: ai_controls.value }).from(ai_controls).where(eq(ai_controls.key, key));
  return row?.value ?? null;
}

async function setControl(key: string, value: Record<string, unknown>) {
  const db = await getDb();
  await db.insert(ai_controls).values({ key, value, updated_at: nowIso() }).onConflictDoUpdate({ target: ai_controls.key, set: { value, updated_at: nowIso() } });
}

export async function globalKillOn(): Promise<boolean> {
  return (await control(KILL))?.on === true;
}

export async function communityCap(communityId: string): Promise<number> {
  const v = (await control(capKey(communityId)))?.tokens;
  return typeof v === "number" ? v : COMMUNITY_DAILY_CAP;
}

async function usedToday(where: ReturnType<typeof and>) {
  const db = await getDb();
  const [r] = await db
    .select({ t: sum(sql`${token_usage.input_tokens} + ${token_usage.output_tokens}`) })
    .from(token_usage)
    .where(and(eq(token_usage.day, manilaDay()), where));
  return Number(r?.t ?? 0);
}

/** Whether a call of about `est` tokens may run now, for this community and bucket. */
export async function canSpend(communityId: string | null, est: number, bucket: AiBucket = "host"): Promise<SpendDecision> {
  if (!(await isEnabled("spending_guard", { communityId }))) return { ok: true };
  const db = await getDb();
  const [community] = communityId
    ? await db.select({ state: communities.host_state, until: communities.host_resting_until }).from(communities).where(eq(communities.id, communityId))
    : [];
  const resting = community?.state === "resting" && !(community.until && Date.parse(community.until) <= Date.now());
  if (community?.state === "resting" && !resting && communityId) await resumeCommunity(communityId, "auto");
  return decideSpend(
    {
      bucket,
      globalKill: await globalKillOn(),
      communityResting: bucket !== "safety" && resting,
      communityUsed: communityId ? await usedToday(and(eq(token_usage.community_id, communityId), ne(token_usage.bucket, "safety"))) : 0,
      communityCap: communityId ? await communityCap(communityId) : Number.MAX_SAFE_INTEGER,
      globalUsed: await usedToday(ne(token_usage.bucket, "safety")),
      globalBudget: await getSetting("agent_daily_token_budget"),
      safetyUsed: await usedToday(eq(token_usage.bucket, "safety")),
    },
    est,
  );
}

/** Model-wrapper backstop: throws AiPausedError when the current scope may not spend. */
export async function guardSpend(est: number) {
  const scope = currentAiScope();
  if (scope.bucket === "other" && !scope.communityId) return; // onboarding, scripts: global kill only
  const decision = await canSpend(scope.communityId, est, scope.bucket);
  if (!decision.ok) throw new AiPausedError(decision.reason);
}

/** Adds one call's tokens to today's row for the current scope. Best effort. */
export async function recordUsage(model: string, inputTokens: number, outputTokens: number) {
  try {
    const { communityId, bucket } = currentAiScope();
    const db = await getDb();
    await db
      .insert(token_usage)
      .values({ community_id: communityId ?? "", day: manilaDay(), model, bucket, input_tokens: inputTokens, output_tokens: outputTokens, calls: 1 })
      .onConflictDoUpdate({
        target: [token_usage.community_id, token_usage.day, token_usage.model, token_usage.bucket],
        set: {
          input_tokens: sql`${token_usage.input_tokens} + ${inputTokens}`,
          output_tokens: sql`${token_usage.output_tokens} + ${outputTokens}`,
          calls: sql`${token_usage.calls} + 1`,
          updated_at: nowIso(),
        },
      });
  } catch (err) {
    console.error("token usage not recorded", err);
  }
}

async function openIncident(kind: "cap" | "loop" | "spike" | "manual" | "global", communityId: string | null, detail: Record<string, unknown>) {
  const db = await getDb();
  const [open] = await db
    .select({ id: ai_incidents.id })
    .from(ai_incidents)
    .where(and(eq(ai_incidents.kind, kind), communityId ? eq(ai_incidents.community_id, communityId) : isNull(ai_incidents.community_id), isNull(ai_incidents.resolved_at)));
  if (open) return open.id;
  const [row] = await db.insert(ai_incidents).values({ kind, community_id: communityId, detail }).returning({ id: ai_incidents.id });
  const to = ownerAlertEmail();
  if (to) {
    await enqueueEmail({
      kind: "owner_alert",
      toEmail: to,
      dedupeKey: `incident:${row.id}`,
      payload: { incidentKind: kind, communityId, ...detail },
    });
  }
  return row.id;
}

/** Puts a community's host to rest. Cap pauses lift at Manila midnight; loop pauses wait for an admin. */
export async function pauseCommunity(communityId: string, reason: HostRestReason, detail: Record<string, unknown> = {}) {
  const db = await getDb();
  await db
    .update(communities)
    .set({ host_state: "resting", host_state_reason: reason, host_resting_until: reason === "cap" ? nextManilaMidnight() : null })
    .where(eq(communities.id, communityId));
  if (reason === "cap" || reason === "loop") await openIncident(reason, communityId, detail);
  await track("ai_paused", { reason }, { communityId });
  await publishRefresh(communityId, "host_state");
}

export async function resumeCommunity(communityId: string, by: string) {
  const db = await getDb();
  await db.update(communities).set({ host_state: "active", host_state_reason: null, host_resting_until: null }).where(eq(communities.id, communityId));
  await db.update(ai_incidents).set({ resolved_at: nowIso(), resolved_by: by }).where(and(eq(ai_incidents.community_id, communityId), isNull(ai_incidents.resolved_at)));
  await track("ai_resumed", { by: by === "auto" ? "auto" : "admin" }, { communityId });
  await publishRefresh(communityId, "host_state");
}

export async function raiseCap(communityId: string, tokens: number) {
  await setControl(capKey(communityId), { tokens });
}

export async function setGlobalKill(on: boolean, by: string, reason = "manual") {
  await setControl(KILL, { on, by, reason, at: nowIso() });
  if (on) {
    await openIncident("global", null, { reason });
    await track("ai_kill_tripped", { reason });
  } else {
    const db = await getDb();
    await db.update(ai_incidents).set({ resolved_at: nowIso(), resolved_by: by }).where(and(isNull(ai_incidents.community_id), isNull(ai_incidents.resolved_at)));
  }
}

/** Loop detector: LOOP_THRESHOLD+ host messages in a row with no member reply pauses the group. */
export async function detectLoop(communityId: string): Promise<boolean> {
  const db = await getDb();
  const recent = await db
    .select({ sender_type: messages.sender_type })
    .from(messages)
    // Only the last hour: daily icebreakers and quiet forming groups are not loops.
    .where(and(eq(messages.community_id, communityId), gte(messages.created_at, new Date(Date.now() - 3600_000).toISOString())))
    .orderBy(desc(messages.created_at), desc(messages.id))
    .limit(LOOP_THRESHOLD + 5);
  const streak = hostStreak(recent.map((m) => m.sender_type));
  if (streak < LOOP_THRESHOLD) return false;
  await pauseCommunity(communityId, "loop", { hostMessages: streak, note: `${streak} host messages, no replies. Likely a loop.` });
  return true;
}

/**
 * Cron (every 5 min): trips the global switch at 80% of the daily budget. A spike only alerts the
 * owner (one email per spike, the incident closes itself once the hour is back to normal); pausing
 * is their call, from the Spending page.
 */
export async function spendCheck(): Promise<string> {
  if (await globalKillOn()) return "already off";
  const db = await getDb();
  const budget = await getSetting("agent_daily_token_budget");
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const tokens = sql<number>`coalesce(sum(${model_calls.input_tokens} + ${model_calls.output_tokens}), 0)`;
  const [[h], [d]] = await Promise.all([
    db.select({ t: tokens }).from(model_calls).where(gte(model_calls.created_at, hourAgo)),
    db.select({ t: tokens }).from(model_calls).where(gte(model_calls.created_at, dayAgo)),
  ]);
  const globalUsed = await usedToday(ne(token_usage.bucket, "safety"));
  if (globalUsed >= budget * 0.8) {
    await setGlobalKill(true, "auto", "80% of the daily budget");
    return "tripped: threshold";
  }
  const lastHour = Number(h.t);
  const trailing = Number(d.t) - lastHour;
  if (isSpike(lastHour, trailing, budget)) {
    const usualHour = Math.round(trailing / 24);
    await openIncident("spike", null, {
      reason: "spend spike",
      lastHourTokens: lastHour,
      usualHourTokens: usualHour,
      note:
        `The last hour used ${lastHour.toLocaleString("en-US")} tokens, against a usual ${usualHour.toLocaleString("en-US")} per hour. ` +
        "Hosts keep running. If this looks wrong, pause all AI from the Spending page.",
    });
    return "alert: spike";
  }
  // The spike is over: close its incident so the next one alerts again.
  await db
    .update(ai_incidents)
    .set({ resolved_at: nowIso(), resolved_by: "auto" })
    .where(and(eq(ai_incidents.kind, "spike"), isNull(ai_incidents.community_id), isNull(ai_incidents.resolved_at)));
  return "ok";
}

/** Admin Spending page data. */
export async function spendingSummary() {
  const db = await getDb();
  const day = manilaDay();
  const budget = await getSetting("agent_daily_token_budget");
  const rows = await db
    .select({
      community_id: token_usage.community_id,
      t: sql<number>`sum(${token_usage.input_tokens} + ${token_usage.output_tokens})`,
    })
    .from(token_usage)
    .where(and(eq(token_usage.day, day), ne(token_usage.bucket, "safety")))
    .groupBy(token_usage.community_id);
  const used = rows.reduce((a, r) => a + Number(r.t), 0);
  const names = new Map((await db.select({ id: communities.id, name: communities.name }).from(communities)).map((c) => [c.id, c.name]));
  const groups = await Promise.all(
    rows
      .filter((r) => r.community_id)
      .sort((a, b) => Number(b.t) - Number(a.t))
      .slice(0, 12)
      .map(async (r) => ({ id: r.community_id, name: names.get(r.community_id) ?? "Deleted group", used: Number(r.t), cap: await communityCap(r.community_id) })),
  );
  const incidents = await db
    .select({ id: ai_incidents.id, kind: ai_incidents.kind, community_id: ai_incidents.community_id, detail: ai_incidents.detail, opened_at: ai_incidents.opened_at })
    .from(ai_incidents)
    .where(isNull(ai_incidents.resolved_at))
    .orderBy(desc(ai_incidents.opened_at));
  return {
    budget,
    used,
    safetyUsed: await usedToday(eq(token_usage.bucket, "safety")),
    killOn: await globalKillOn(),
    groups,
    incidents: incidents.map((i) => ({ ...i, communityName: i.community_id ? (names.get(i.community_id) ?? null) : null })),
  };
}

export async function openIncidentCount(): Promise<number> {
  const db = await getDb();
  const rows = await db.select({ id: ai_incidents.id }).from(ai_incidents).where(isNull(ai_incidents.resolved_at));
  return rows.length;
}
