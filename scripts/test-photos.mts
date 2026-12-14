// Live photo-privacy test with SAM 3.1 on a synthetic (AI-generated) group photo.
// Run: npm run test:photos   (local D1 + R2; needs `npm run demo:photos` once)
import { and, eq, inArray } from "drizzle-orm";
import jpeg from "jpeg-js";
import { agent_actions, memberships, messages, nowIso, photos, profiles } from "../db/schema";
import { getPhotoMeta } from "../lib/data/member";
import { getDb } from "../lib/db";
import { placeUser } from "../lib/matching/place";
import { finalizePhoto, reblurForUser, uploadPhoto } from "../lib/photos/pipeline";
import { deleteObject, getObjectBytes, keys } from "../lib/storage";
import { connectScriptPlatform } from "./lib/platform.mts";
import { cleanupHuman, expect, finish, newHuman, persona } from "./lib/test-kit.mts";

const { dispose } = await connectScriptPlatform();
const db = await getDb();

/** Mean absolute difference between horizontal neighbors (grey): how much detail a region has. */
function detail(img: Uint8Array, box: { left: number; top: number; right: number; bottom: number }) {
  const { width, data } = jpeg.decode(img, { useTArray: true, formatAsRGBA: true });
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const x0 = box.left + Math.floor(w * 0.25);
  const y0 = box.top + Math.floor(h * 0.25);
  const x1 = x0 + Math.max(2, Math.floor(w / 2));
  const y1 = y0 + Math.max(2, Math.floor(h / 2));
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0 + 1; x < x1; x++) {
      const i = (y * width + x) * 4;
      const grey = (o: number) => 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      sum += Math.abs(grey(i) - grey(i - 4));
      n++;
    }
  }
  return sum / n;
}
const hasExif = (bytes: Uint8Array) => Buffer.from(bytes).includes(Buffer.from("Exif"));

const profile = { city: "Angeles", interests: ["coffee", "board games"], availability: ["weekend_afternoons"], onboarded_at: nowIso() };
const owner = await newHuman({ display_name: "Ana", ...profile });
const other = await newHuman({ display_name: "Ben", ...profile });
const outsider = await newHuman({ display_name: "Outsider", ...profile });
const objects: string[] = [];

try {
  const { communityId } = await placeUser(owner, true);
  const trish = await persona("Trish Gonzales"); // photo_opt_out = true
  const migs = await persona("Migs Dizon"); // photo_opt_out = false
  await db
    .insert(memberships)
    .values([other, trish, migs].map((user_id) => ({ community_id: communityId, user_id, joined_at: nowIso(), welcomed_at: nowIso() })))
    .onConflictDoNothing();

  const input = await getObjectBytes(keys.demoPhoto(1));
  if (!input) throw new Error("demo photo missing: run npm run demo:photos");

  // 1. Upload + SAM 3.1 face detection
  const up = await uploadPhoto({ communityId, uploaderId: owner, input });
  const [row] = await db.select({ original_path: photos.original_path }).from(photos).where(eq(photos.id, up.photoId));
  objects.push(row.original_path);
  expect("SAM 3.1 finds the faces in the photo", up.faces.length >= 4, `${up.faces.length} faces`);

  const original = (await getObjectBytes(row.original_path))!;
  expect("stored original has no EXIF metadata", !hasExif(original));
  expect("the uploader's preview is a private route, not a public URL", up.previewUrl === `/api/photos/${up.photoId}/original`);

  // 2. Nobody else can see it while it's being tagged.
  expect("other members can't see a photo before it's processed", (await getPhotoMeta(other, up.photoId)) === null);

  // 3. Tag: face 0 → Trish (opted out), face 1 → Migs, face 2 → Ana (uploader); the rest untagged.
  const [f0, f1, f2, ...rest] = up.faces;
  const tags: Record<string, string | null> = { [f0.id]: trish, [f1.id]: migs, [f2.id]: owner };
  for (const f of rest) tags[f.id] = null;
  const shared = await finalizePhoto({ photoId: up.photoId, uploaderId: owner, tags });
  expect(
    "opted-out and untagged faces are blurred; consenting members are not",
    shared.blurred === 1 + rest.length && shared.total === up.faces.length,
    `${shared.blurred} of ${shared.total} blurred`,
  );

  // 4. Members see only the processed copy; non-members see nothing.
  const visible = await getPhotoMeta(other, up.photoId);
  expect("members can view the processed photo", !!visible?.src && !!visible.processedPath);
  expect("members never get the original's location", !JSON.stringify(visible).includes(row.original_path));
  expect("non-members can't view it", (await getPhotoMeta(outsider, up.photoId)) === null);

  const processed = (await getObjectBytes(visible!.processedPath!))!;
  const [trishBefore, trishAfter, migsBefore, migsAfter] = [
    detail(original, f0.box),
    detail(processed, f0.box),
    detail(original, f1.box),
    detail(processed, f1.box),
  ];
  expect(
    "the opted-out face loses its detail; the consenting face keeps it",
    trishAfter < trishBefore * 0.35 && migsAfter > migsBefore * 0.7,
    `detail Trish ${trishBefore.toFixed(1)} → ${trishAfter.toFixed(1)}, Migs ${migsBefore.toFixed(1)} → ${migsAfter.toFixed(1)}`,
  );

  // 5. Shared in chat and logged by the host.
  const msg = await db.select({ id: messages.id }).from(messages).where(eq(messages.photo_id, up.photoId));
  const [log] = await db
    .select({ reason: agent_actions.reason })
    .from(agent_actions)
    .where(and(eq(agent_actions.community_id, communityId), eq(agent_actions.tool, "photo_privacy")));
  expect("photo posted in chat and the privacy decision logged", msg.length === 1 && !!log, log?.reason);

  // 6. Opting out later re-blurs photos you're already tagged in.
  await db.update(profiles).set({ photo_opt_out: true }).where(eq(profiles.id, migs));
  try {
    await reblurForUser(migs);
  } finally {
    await db.update(profiles).set({ photo_opt_out: false }).where(eq(profiles.id, migs));
  }
  const [reblurred] = await db
    .select({ faces_blurred: photos.faces_blurred, processed_path: photos.processed_path })
    .from(photos)
    .where(eq(photos.id, up.photoId));
  objects.push(reblurred.processed_path!);
  expect("the previous, less-blurred version is deleted", (await getObjectBytes(visible!.processedPath!)) === null);
  const migsLater = detail((await getObjectBytes(reblurred.processed_path!))!, f1.box);
  expect(
    "a later opt-out re-blurs existing photos",
    reblurred.faces_blurred === shared.blurred + 1 && migsLater < migsBefore * 0.35,
    `faces_blurred ${shared.blurred} → ${reblurred.faces_blurred}, Migs detail ${migsBefore.toFixed(1)} → ${migsLater.toFixed(1)}`,
  );
} finally {
  for (const key of objects) await deleteObject(key);
  await cleanupHuman(owner);
  await db.delete(profiles).where(inArray(profiles.id, [owner, other, outsider]));
  await dispose();
}

finish("photo privacy");
