import { NextResponse, type NextRequest } from "next/server";
import { isMember, UUID } from "@/lib/authz";
import { PhotoError, uploadPhoto } from "@/lib/photos/pipeline";
import { currentUser } from "@/lib/session";

const MAX_BYTES = 6 * 1024 * 1024; // the browser downscales to 2048px JPEG first

/** Upload a photo: returns detected faces and a private preview for the uploader to tag. */
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const user = await currentUser(request.headers);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await isMember(user.id, id))) return NextResponse.json({ error: "not found" }, { status: 404 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo to upload." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That photo is too large." }, { status: 413 });
  if (file.type !== "image/jpeg") return NextResponse.json({ error: "Upload the photo as a JPEG." }, { status: 415 });

  try {
    const result = await uploadPhoto({ communityId: id, uploaderId: user.id, input: new Uint8Array(await file.arrayBuffer()) });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PhotoError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("photo upload failed", err);
    return NextResponse.json({ error: "Couldn't process that photo. Try again." }, { status: 500 });
  }
}
