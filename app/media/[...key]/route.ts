import { objectResponse, PUBLIC_PREFIXES } from "@/lib/storage";

/** AI-generated art (banners, invites, persona avatars, demo assets). Nothing personal lives here. */
export async function GET(_request: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await ctx.params;
  const key = parts.map((p) => decodeURIComponent(p)).join("/");
  if (key.includes("..") || !PUBLIC_PREFIXES.some((prefix) => key.startsWith(prefix))) {
    return new Response("Not found", { status: 404 });
  }
  return objectResponse(key, "public");
}
