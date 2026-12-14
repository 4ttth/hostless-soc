import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { runAllTicks } from "@/lib/agent/tick";
import { env } from "@/lib/env";

function authorized(request: NextRequest): boolean {
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${env.agentTickSecret()}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Manual trigger for the host heartbeat (the Worker's cron runs it every 2 minutes on its own).
 * Bearer AGENT_TICK_SECRET only.
 */
export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const started = Date.now();
  const results = await runAllTicks((task) => after(task), 80_000);
  return NextResponse.json({ ms: Date.now() - started, ticks: results });
}
