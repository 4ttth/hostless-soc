import { and, count, eq, isNull } from "drizzle-orm";
import { after, NextResponse, type NextRequest } from "next/server";
import { messages } from "@/db/schema";
import { maybeHostTurn, runHostTick } from "@/lib/agent/tick";
import { isMember, UUID } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { planPersonaTurn, postPlanned } from "@/lib/personas/simulate";
import { currentUser } from "@/lib/session";

// Called by the community page while someone is viewing it. Cheap to call often:
// DB cooldowns (personas and host) make extra calls no-ops.
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  // Cookie-authenticated POST: reject cross-site requests (CSRF).
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const user = await currentUser(request.headers);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await isMember(user.id, id))) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Safety fast lane: a held message is reviewed right away instead of waiting for the host's
  // cooldown (the per-community lock still prevents overlapping turns). Otherwise, the host gets a
  // normal turn while someone is watching (sharing its cooldown with the cron).
  const db = await getDb();
  const [{ n: held }] = await db
    .select({ n: count() })
    .from(messages)
    .where(and(eq(messages.community_id, id), eq(messages.status, "held"), isNull(messages.safety_checked_at)));
  const defer = (task: () => Promise<void>) => after(task);
  after(() =>
    (held ? runHostTick(id, defer) : maybeHostTurn(id, defer)).then(
      () => undefined,
      (err) => console.error("viewer host turn failed", err),
    ),
  );

  try {
    const plan = await planPersonaTurn(id);
    if (plan.messages.length > 0) after(() => postPlanned(id, plan.messages));
    return NextResponse.json({ scheduled: plan.messages.length, skipped: plan.skipped ?? null });
  } catch (err) {
    console.error("persona turn failed", err);
    return NextResponse.json({ error: "turn failed" }, { status: 500 });
  }
}
