import "server-only";
import { decodeMaskToRaster } from "@meta-sam/parser";
import { and, count, eq, gte, inArray } from "drizzle-orm";
import { memberships, nowIso, photo_faces, photos, profiles } from "@/db/schema";
import { insertAction } from "@/lib/data/actions";
import { insertMessage } from "@/lib/data/messages";
import { getDb } from "@/lib/db";
import { segmentation, type EncodedMask } from "@/lib/models";
import { deleteObject, getObjectBytes, keys, putObject } from "@/lib/storage";
import { blurFaces, normalizePhoto, type FaceRegion } from "./blur";

// Photo privacy pipeline:
//   upload → normalize (strip EXIF/GPS) → SAM 3.1 finds faces → uploader tags who's who →
//   blur opted-out AND untagged faces → only the blurred copy is ever shown to members.
// Originals stay private in R2 so a photo can be re-blurred if someone opts out later.
// No face recognition or embeddings: identity comes only from the uploader's tags.

const MIN_CONFIDENCE = 0.4;
const MAX_UPLOADS_PER_HOUR = 10;

export type DetectedFace = { id: string; box: { left: number; top: number; right: number; bottom: number } };
export type UploadResult = { photoId: string; width: number; height: number; faces: DetectedFace[]; previewUrl: string };

export class PhotoError extends Error {}

/** Only the uploader, only while tagging: see app/api/photos/[id]/original/route.ts. */
export const originalPreviewUrl = (photoId: string) => `/api/photos/${photoId}/original`;
/** The privacy-processed copy, for members: see app/api/photos/[id]/route.ts. */
export const processedUrl = (photoId: string, processedPath: string) =>
  `/api/photos/${photoId}?v=${encodeURIComponent(processedPath.split("/").pop() ?? "")}`;

export async function uploadPhoto(opts: { communityId: string; uploaderId: string; input: Uint8Array }): Promise<UploadResult> {
  const db = await getDb();

  const [membership] = await db
    .select({ muted_until: memberships.muted_until })
    .from(memberships)
    .where(and(eq(memberships.community_id, opts.communityId), eq(memberships.user_id, opts.uploaderId)));
  if (!membership) throw new PhotoError("Not a member of this community.");
  if (membership.muted_until && Date.parse(membership.muted_until) > Date.now()) throw new PhotoError("You can't post right now.");

  const [{ n: recent }] = await db
    .select({ n: count() })
    .from(photos)
    .where(and(eq(photos.uploader_id, opts.uploaderId), gte(photos.created_at, new Date(Date.now() - 3600_000).toISOString())));
  if (recent >= MAX_UPLOADS_PER_HOUR) throw new PhotoError("Upload limit reached. Try again later.");

  let photo: Awaited<ReturnType<typeof normalizePhoto>>;
  try {
    photo = await normalizePhoto(opts.input);
  } catch {
    throw new PhotoError("That file isn't a supported image.");
  }

  const photoId = crypto.randomUUID();
  const originalKey = keys.photoOriginal(opts.communityId, photoId);
  await putObject(originalKey, photo.bytes, "image/jpeg");

  await db.insert(photos).values({
    id: photoId,
    community_id: opts.communityId,
    uploader_id: opts.uploaderId,
    original_path: originalKey,
    status: "detecting",
    width: photo.width,
    height: photo.height,
    created_at: nowIso(),
  });

  const result = await segmentation.segmentByText({ bytes: photo.bytes, mimeType: "image/jpeg" }, "human face");
  const minArea = photo.width * photo.height * 0.0004;
  const faces = result.objects
    .filter((o) => (o.confidence ?? 1) >= MIN_CONFIDENCE)
    .filter((o) => (o.box.right - o.box.left) * (o.box.bottom - o.box.top) >= minArea)
    .sort((a, b) => a.box.left - b.box.left);

  let detected: DetectedFace[] = [];
  if (faces.length) {
    const rows = await db
      .insert(photo_faces)
      .values(
        faces.map((f) => ({
          photo_id: photoId,
          box: f.box,
          confidence: f.confidence ?? null,
          mask_rle: f.encodedMask ?? null,
        })),
      )
      .returning({ id: photo_faces.id, box: photo_faces.box });
    detected = rows.map((r) => ({ id: r.id, box: r.box }));
    detected.sort((a, b) => a.box.left - b.box.left);
  }
  await db.update(photos).set({ status: "tagging" }).where(eq(photos.id, photoId));

  return { photoId, width: photo.width, height: photo.height, faces: detected, previewUrl: originalPreviewUrl(photoId) };
}

/** Save the uploader's tags, render the privacy-safe copy, and share it in chat. */
export async function finalizePhoto(opts: {
  photoId: string;
  uploaderId: string;
  tags: Record<string, string | null>;
}): Promise<{ blurred: number; total: number }> {
  const db = await getDb();
  const [photo] = await db
    .select({ id: photos.id, community_id: photos.community_id, uploader_id: photos.uploader_id, status: photos.status })
    .from(photos)
    .where(eq(photos.id, opts.photoId));
  if (!photo || photo.uploader_id !== opts.uploaderId) throw new PhotoError("Photo not found.");
  if (photo.status !== "tagging") throw new PhotoError("This photo was already shared.");

  const [faces, members] = await Promise.all([
    db.select({ id: photo_faces.id }).from(photo_faces).where(eq(photo_faces.photo_id, photo.id)),
    db.select({ user_id: memberships.user_id }).from(memberships).where(eq(memberships.community_id, photo.community_id)),
  ]);
  const memberIds = new Set(members.map((m) => m.user_id));
  // Tags are untrusted input: only faces of this photo, only members of this community.
  for (const face of faces) {
    const tagged = opts.tags[face.id];
    await db
      .update(photo_faces)
      .set({ tagged_user_id: tagged && memberIds.has(tagged) ? tagged : null })
      .where(eq(photo_faces.id, face.id));
  }

  const outcome = await renderPhoto(photo.id);

  const msg = await insertMessage({
    community_id: photo.community_id,
    sender_id: photo.uploader_id,
    sender_type: "member",
    body: "📷 Shared a photo",
    photo_id: photo.id,
    status: "visible",
    safety_checked_at: nowIso(),
    created_at: nowIso(),
  });

  await insertAction({
    community_id: photo.community_id,
    tool: "photo_privacy",
    reason:
      outcome.blurred === 0
        ? `Checked a shared photo: all ${outcome.total} face(s) belong to members who are fine being in photos.`
        : `Blurred ${outcome.blurred} of ${outcome.total} face(s) in a shared photo: ` +
          [
            outcome.optedOut ? `${outcome.optedOut} for members who opted out of photos` : null,
            outcome.untagged ? `${outcome.untagged} not tagged as a group member` : null,
          ]
            .filter(Boolean)
            .join(", ") +
          ".",
    status: "executed",
    args: { photo_id: photo.id },
    result: { message_id: msg.id, blurred: outcome.blurred, total: outcome.total },
  });
  return { blurred: outcome.blurred, total: outcome.total };
}

/** (Re)build the shared copy from the original: blur opted-out and untagged faces. */
export async function renderPhoto(photoId: string) {
  const db = await getDb();
  const [photo] = await db
    .select({
      id: photos.id,
      community_id: photos.community_id,
      original_path: photos.original_path,
      processed_path: photos.processed_path,
    })
    .from(photos)
    .where(eq(photos.id, photoId));
  if (!photo) throw new Error("photo not found");
  const faces = await db
    .select({
      id: photo_faces.id,
      box: photo_faces.box,
      mask_rle: photo_faces.mask_rle,
      tagged_user_id: photo_faces.tagged_user_id,
      photo_opt_out: profiles.photo_opt_out,
    })
    .from(photo_faces)
    .leftJoin(profiles, eq(profiles.id, photo_faces.tagged_user_id))
    .where(eq(photo_faces.photo_id, photoId));

  const toBlur: FaceRegion[] = [];
  const optOutRegions: FaceRegion[] = [];
  const blurredIds: string[] = [];
  let optedOut = 0;
  let untagged = 0;
  for (const f of faces) {
    const optOut = f.tagged_user_id ? !!f.photo_opt_out : false;
    if (f.tagged_user_id && !optOut) continue;
    if (optOut) optedOut++;
    else untagged++;
    const encoded = f.mask_rle as EncodedMask | null;
    const region: FaceRegion = {
      box: f.box,
      mask: encoded ? { width: encoded.width, height: encoded.height, data: decodeMaskToRaster(encoded) } : undefined,
    };
    toBlur.push(region);
    if (optOut) optOutRegions.push(region);
    blurredIds.push(f.id);
  }

  let original = await getObjectBytes(photo.original_path);
  if (!original) throw new Error("original missing");
  // Blur at rest: a member who opted out never stays unblurred in storage. Their faces are burned
  // into the stored original as well, so no later render or download can show them.
  let originalBlurred = false;
  if (optOutRegions.length) {
    original = await blurFaces(original, optOutRegions);
    await putObject(photo.original_path, original, "image/jpeg");
    originalBlurred = true;
  }
  const output = await blurFaces(original, toBlur);

  // A new key per render: overwriting in place could let a cached, less-blurred copy be served
  // after someone opts out. The previous version is deleted once the new one is live.
  const processedPath = keys.photoPublic(photo.community_id, photo.id);
  await putObject(processedPath, output, "image/jpeg");

  const ids = faces.map((f) => f.id);
  if (ids.length) await db.update(photo_faces).set({ blurred: false }).where(inArray(photo_faces.id, ids));
  if (blurredIds.length) await db.update(photo_faces).set({ blurred: true }).where(inArray(photo_faces.id, blurredIds));
  await db
    .update(photos)
    .set({
      status: "ready",
      processed_path: processedPath,
      faces_blurred: blurredIds.length,
      blurred: blurredIds.length > 0,
      // Once burned in, it stays: an earlier opt-out can't be undone in the stored original.
      ...(originalBlurred && { original_blurred: true }),
    })
    .where(eq(photos.id, photo.id));
  if (photo.processed_path && photo.processed_path !== processedPath) await deleteObject(photo.processed_path);

  return { blurred: blurredIds.length, total: ids.length, optedOut, untagged };
}

/** Someone just opted out: re-blur every shared photo they're tagged in. */
export async function reblurForUser(userId: string) {
  const db = await getDb();
  const rows = await db
    .selectDistinct({ photo_id: photo_faces.photo_id })
    .from(photo_faces)
    .innerJoin(photos, eq(photos.id, photo_faces.photo_id))
    .where(and(eq(photo_faces.tagged_user_id, userId), eq(photos.status, "ready")));
  for (const r of rows) await renderPhoto(r.photo_id);
  return rows.length;
}
