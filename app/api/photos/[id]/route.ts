import type { NextRequest } from "next/server";
import { UUID } from "@/lib/authz";
import { getPhotoMeta } from "@/lib/data/member";
import { currentUser } from "@/lib/session";
import { objectResponse } from "@/lib/storage";

/** The privacy-processed copy of a shared photo, for members of its community only. */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const user = await currentUser(request.headers);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const meta = await getPhotoMeta(user.id, id);
  if (!meta?.processedPath || meta.status !== "ready") return new Response("Not found", { status: 404 });
  return objectResponse(meta.processedPath, "private");
}
