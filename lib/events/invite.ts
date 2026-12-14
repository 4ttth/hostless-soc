import "server-only";
import { eq } from "drizzle-orm";
import { communities, events } from "@/db/schema";
import { getDb } from "@/lib/db";
import { publishEvent } from "@/lib/live/publish";
import { image } from "@/lib/models";
import { keys, mediaUrl, putObject } from "@/lib/storage";

/** Muse Image invite art for a confirmed meetup. Runs in the background; failure is non-fatal. */
export async function generateInvite(eventId: string) {
  const db = await getDb();
  try {
    const [event] = await db
      .select({
        title: events.title,
        description: events.description,
        venue_name: events.venue_name,
        community_id: events.community_id,
        city: communities.city,
      })
      .from(events)
      .innerJoin(communities, eq(communities.id, events.community_id))
      .where(eq(events.id, eventId));
    if (!event) return;
    const img = await image.generate({
      prompt:
        `Festive illustrated invitation artwork for a friendly meetup: "${event.title}". ` +
        `${event.description ?? ""} Setting: ${event.venue_name ?? "a public place"} in ${event.city ?? "the Philippines"}. ` +
        `Warm colors, flat illustration, inviting atmosphere. No text, no letters, no faces.`,
      size: "1536x1024",
      route: "invite",
    });
    const key = keys.invite(eventId, img.mimeType === "image/svg+xml" ? "svg" : "webp");
    await putObject(key, img.bytes, img.mimeType);
    await db.update(events).set({ invite_image_path: mediaUrl(key) }).where(eq(events.id, eventId));
    await publishEvent(event.community_id, eventId);
  } catch (err) {
    console.error("generateInvite failed", eventId, err);
  }
}
