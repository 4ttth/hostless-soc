import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { photos } from "@/db/schema";
import { UUID } from "@/lib/authz";
import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { objectResponse } from "@/lib/storage";

/**
 * The unblurred original, ONLY for its uploader and ONLY while they tag faces. After sharing,
 * nobody (the uploader included) can fetch the original again.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const user = await currentUser(request.headers);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const db = await getDb();
  const [photo] = await db
    .select({ uploader_id: photos.uploader_id, status: photos.status, original_path: photos.original_path })
    .from(photos)
    .where(eq(photos.id, id));
  if (!photo || photo.uploader_id !== user.id || photo.status !== "tagging") return new Response("Not found", { status: 404 });
  return objectResponse(photo.original_path, "private");
}
