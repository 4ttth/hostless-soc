import "server-only";
import { platform } from "@/lib/platform";

// One private R2 bucket. Nothing in it is public on its own: the Worker serves objects through
// routes that check who is asking. Public art (banners, invites, persona avatars, demo assets)
// is served by /media/*; member photos only by /api/photos/* after a membership check.

/** Prefixes /media/* may serve to anyone: AI-generated art with no personal data. */
export const PUBLIC_PREFIXES = ["banners/", "invites/", "avatars/", "demo/"] as const;

export const keys = {
  banner: (communityId: string, ext: string) => `banners/${communityId}.${ext}`,
  invite: (eventId: string, ext: string) => `invites/${eventId}.${ext}`,
  avatar: (personaKey: string, ext: string) => `avatars/${personaKey}.${ext}`,
  demoPhoto: (n: number) => `demo/meetup-${n}.jpg`,
  photoOriginal: (communityId: string, photoId: string) => `photos/original/${communityId}/${photoId}.jpg`,
  photoPublic: (communityId: string, photoId: string) => `photos/public/${communityId}/${photoId}-${Date.now()}.jpg`,
};

/** URL for a public object (a path on this site, so it works locally and deployed). */
export const mediaUrl = (key: string) => `/media/${key}`;

export async function putObject(key: string, body: Uint8Array | ArrayBuffer, contentType: string) {
  const { MEDIA } = await platform();
  await MEDIA.put(key, body, { httpMetadata: { contentType } });
}

export async function getObjectBytes(key: string): Promise<Uint8Array | null> {
  const { MEDIA } = await platform();
  const obj = await MEDIA.get(key);
  return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
}

export async function deleteObject(key: string) {
  const { MEDIA } = await platform();
  await MEDIA.delete(key);
}

/** A streaming response for an object, or 404. Callers decide who may receive it. */
export async function objectResponse(key: string, cache: "public" | "private"): Promise<Response> {
  const { MEDIA } = await platform();
  const obj = await MEDIA.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("x-content-type-options", "nosniff");
  headers.set(
    "cache-control",
    cache === "public" ? "public, max-age=86400, immutable" : "private, no-store",
  );
  return new Response(obj.body, { headers });
}
