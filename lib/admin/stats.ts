import "server-only";
import { and, avg, count, desc, eq, gte, max, sql, sum } from "drizzle-orm";
import {
  agent_runs,
  communities,
  join_requests,
  memberships,
  messages,
  model_calls,
  profiles,
  safety_flags,
  user,
} from "@/db/schema";
import { getSetting } from "@/lib/config";
import { getDb } from "@/lib/db";

// Read-only numbers for the admin console.

export const since = (ms: number) => new Date(Date.now() - ms).toISOString();
export const HOUR = 3600_000;
export const DAY = 24 * HOUR;

/** Start of today in Manila (UTC+8), matching the host's daily token budget. */
export const manilaDayStart = () => new Date(Date.now() - ((Date.now() + 8 * HOUR) % DAY)).toISOString();

export async function overview() {
  const db = await getDb();
  const day = since(DAY);
  const [
    [{ humans }],
    [{ anonymous }],
    [{ personas }],
    [{ groups }],
    [{ demoGroups }],
    [{ msgs }],
    runs,
    [{ tokensToday }],
    [lastRun],
    [{ openFlags }],
    [{ pendingRequests }],
    budget,
  ] = await Promise.all([
    db.select({ humans: count() }).from(user).where(eq(user.isAnonymous, false)),
    db.select({ anonymous: count() }).from(user).where(eq(user.isAnonymous, true)),
    db.select({ personas: count() }).from(profiles).where(eq(profiles.is_persona, true)),
    db.select({ groups: count() }).from(communities),
    db.select({ demoGroups: count() }).from(communities).where(eq(communities.is_demo, true)),
    db.select({ msgs: count() }).from(messages).where(gte(messages.created_at, day)),
    db.select({ outcome: agent_runs.outcome, n: count() }).from(agent_runs).where(gte(agent_runs.started_at, day)).groupBy(agent_runs.outcome),
    db.select({ tokensToday: sum(agent_runs.input_tokens) }).from(agent_runs).where(gte(agent_runs.started_at, manilaDayStart())),
    db.select({ at: agent_runs.started_at }).from(agent_runs).orderBy(desc(agent_runs.started_at)).limit(1),
    db.select({ openFlags: count() }).from(safety_flags).where(eq(safety_flags.status, "open")),
    db.select({ pendingRequests: count() }).from(join_requests).where(eq(join_requests.status, "pending")),
    getSetting("agent_daily_token_budget"),
  ]);
  return {
    humans,
    anonymous,
    personas,
    groups,
    demoGroups,
    messages24h: msgs,
    runs24h: Object.fromEntries(runs.map((r) => [r.outcome ?? "running", r.n])) as Record<string, number>,
    tokensToday: Number(tokensToday ?? 0),
    budget,
    lastHeartbeat: lastRun?.at ?? null,
    heartbeatAgeMs: lastRun ? Date.now() - Date.parse(lastRun.at) : Infinity,
    openFlags,
    pendingRequests,
  };
}

export async function recentErrors(limit = 12) {
  const db = await getDb();
  const [runs, calls] = await Promise.all([
    db
      .select({ at: agent_runs.started_at, community: communities.name, error: agent_runs.error })
      .from(agent_runs)
      .leftJoin(communities, eq(communities.id, agent_runs.community_id))
      .where(eq(agent_runs.outcome, "error"))
      .orderBy(desc(agent_runs.started_at))
      .limit(limit),
    db
      .select({ at: model_calls.created_at, provider: model_calls.provider, route: model_calls.route, error: model_calls.error })
      .from(model_calls)
      .where(eq(model_calls.ok, false))
      .orderBy(desc(model_calls.created_at))
      .limit(limit),
  ]);
  return { runs, calls };
}

export type Range = "24h" | "7d" | "30d";
export const RANGE_MS: Record<Range, number> = { "24h": DAY, "7d": 7 * DAY, "30d": 30 * DAY };

/** Calls, tokens, errors and latency per provider/model/route over a range. */
export async function modelStats(range: Range) {
  const db = await getDb();
  const from = since(RANGE_MS[range]);
  const byRoute = await db
    .select({
      provider: model_calls.provider,
      model: model_calls.model,
      op: model_calls.op,
      route: model_calls.route,
      calls: count(),
      errors: sum(sql<number>`case when ${model_calls.ok} then 0 else 1 end`),
      input: sum(model_calls.input_tokens),
      output: sum(model_calls.output_tokens),
      avgMs: avg(model_calls.latency_ms),
      maxMs: max(model_calls.latency_ms),
    })
    .from(model_calls)
    .where(gte(model_calls.created_at, from))
    .groupBy(model_calls.provider, model_calls.model, model_calls.op, model_calls.route)
    .orderBy(desc(count()));

  // Daily buckets (UTC days) per provider, for the trend chart.
  const days = range === "24h" ? 1 : range === "7d" ? 7 : 30;
  const daily = await db
    .select({
      day: sql<string>`substr(${model_calls.created_at}, 1, 10)`,
      provider: model_calls.provider,
      calls: count(),
      tokens: sum(sql<number>`${model_calls.input_tokens} + ${model_calls.output_tokens}`),
    })
    .from(model_calls)
    .where(gte(model_calls.created_at, since(days * DAY)))
    .groupBy(sql`substr(${model_calls.created_at}, 1, 10)`, model_calls.provider)
    .orderBy(sql`1`);

  const rows = byRoute.map((r) => ({
    ...r,
    errors: Number(r.errors ?? 0),
    input: Number(r.input ?? 0),
    output: Number(r.output ?? 0),
    avgMs: Math.round(Number(r.avgMs ?? 0)),
    maxMs: Number(r.maxMs ?? 0),
  }));
  const totals = (provider: string) => {
    const xs = rows.filter((r) => r.provider === provider);
    return {
      calls: xs.reduce((a, r) => a + r.calls, 0),
      errors: xs.reduce((a, r) => a + r.errors, 0),
      input: xs.reduce((a, r) => a + r.input, 0),
      output: xs.reduce((a, r) => a + r.output, 0),
    };
  };
  return {
    rows,
    meta: totals("meta"),
    fast: totals("fast"),
    daily: daily.map((d) => ({ ...d, tokens: Number(d.tokens ?? 0) })),
  };
}

/** Host agent outcomes and token use per community over a range. */
export async function hostStats(range: Range) {
  const db = await getDb();
  const from = since(RANGE_MS[range]);
  return db
    .select({
      community_id: agent_runs.community_id,
      name: communities.name,
      runs: count(),
      acted: sum(sql<number>`case when ${agent_runs.outcome} = 'acted' then 1 else 0 end`),
      limited: sum(sql<number>`case when ${agent_runs.outcome} = 'rate_limited' then 1 else 0 end`),
      errors: sum(sql<number>`case when ${agent_runs.outcome} = 'error' then 1 else 0 end`),
      tokens: sum(agent_runs.input_tokens),
    })
    .from(agent_runs)
    .leftJoin(communities, eq(communities.id, agent_runs.community_id))
    .where(gte(agent_runs.started_at, from))
    .groupBy(agent_runs.community_id)
    .orderBy(desc(sum(agent_runs.input_tokens)))
    .limit(30);
}

/** Every community with size, activity and host state, for the communities page. */
export async function communityRows() {
  const db = await getDb();
  const rows = await db
    .select({
      id: communities.id,
      name: communities.name,
      city: communities.city,
      is_demo: communities.is_demo,
      visibility: communities.visibility,
      origin: communities.origin,
      agent_paused: communities.agent_paused,
      simulation_enabled: communities.simulation_enabled,
      sandbox_owner: communities.sandbox_owner,
      host_next_at: communities.host_next_at,
      created_at: communities.created_at,
    })
    .from(communities)
    .orderBy(desc(communities.created_at))
    .limit(300);
  const [members, activity] = await Promise.all([
    db.select({ id: memberships.community_id, n: count() }).from(memberships).groupBy(memberships.community_id),
    db
      .select({ id: messages.community_id, n: count(), last: max(messages.created_at) })
      .from(messages)
      .groupBy(messages.community_id),
  ]);
  const m = new Map(members.map((r) => [r.id, r.n]));
  const a = new Map(activity.map((r) => [r.id, r]));
  return rows.map((r) => ({ ...r, members: m.get(r.id) ?? 0, messages: a.get(r.id)?.n ?? 0, lastMessage: a.get(r.id)?.last ?? null }));
}

export async function pendingJoinRequests() {
  const db = await getDb();
  return db
    .select({
      id: join_requests.id,
      community: communities.name,
      person: profiles.display_name,
      note: join_requests.note,
      attempts: join_requests.attempts,
      created_at: join_requests.created_at,
    })
    .from(join_requests)
    .innerJoin(communities, eq(communities.id, join_requests.community_id))
    .innerJoin(profiles, eq(profiles.id, join_requests.user_id))
    .where(eq(join_requests.status, "pending"))
    .orderBy(desc(join_requests.created_at))
    .limit(100);
}

export async function openFlags() {
  const db = await getDb();
  return db
    .select({
      id: safety_flags.id,
      community: communities.name,
      target_type: safety_flags.target_type,
      flag_type: safety_flags.flag_type,
      severity: safety_flags.severity,
      action_taken: safety_flags.action_taken,
      source: safety_flags.source,
      model_reason: safety_flags.model_reason,
      evidence: safety_flags.evidence,
      created_at: safety_flags.created_at,
    })
    .from(safety_flags)
    .leftJoin(communities, eq(communities.id, safety_flags.community_id))
    .where(and(eq(safety_flags.status, "open")))
    .orderBy(desc(safety_flags.created_at))
    .limit(100);
}
