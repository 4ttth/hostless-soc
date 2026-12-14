import "server-only";
import { agent_actions, nowIso } from "@/db/schema";
import { getDb } from "@/lib/db";
import { publishAction } from "@/lib/live/publish";

export type HostActionRow = Pick<
  typeof agent_actions.$inferSelect,
  "id" | "tool" | "reason" | "status" | "result" | "created_at"
>;

/** Logs a host decision (with its reason) and shows it live in the activity feed. */
export async function insertAction(values: typeof agent_actions.$inferInsert): Promise<HostActionRow> {
  const db = await getDb();
  const [row] = await db
    .insert(agent_actions)
    .values({ created_at: nowIso(), ...values })
    .returning({
      id: agent_actions.id,
      tool: agent_actions.tool,
      reason: agent_actions.reason,
      status: agent_actions.status,
      result: agent_actions.result,
      created_at: agent_actions.created_at,
    });
  await publishAction(values.community_id, row);
  return row;
}
