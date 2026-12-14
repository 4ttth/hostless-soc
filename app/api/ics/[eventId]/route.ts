import { eq } from "drizzle-orm";
import { events } from "@/db/schema";
import { track } from "@/lib/analytics/track";
import { isMember, UUID } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { icsFor } from "@/lib/notify/meetup";
import { currentUser } from "@/lib/session";

/** "Add to calendar": the meetup's .ics (members only). */
export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const user = await currentUser(request.headers);
  if (!user || !UUID.test(eventId)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [e] = await db.select({ community_id: events.community_id }).from(events).where(eq(events.id, eventId));
  if (!e || !(await isMember(user.id, e.community_id))) return new Response("Not found", { status: 404 });
  const ics = await icsFor(eventId);
  if (!ics) return new Response("Not scheduled yet", { status: 409 });
  await track("ics_added", {}, { userId: user.id, communityId: e.community_id });
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="hostless-meetup.ics"` } });
}
