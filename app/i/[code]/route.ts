import { NextResponse, type NextRequest } from "next/server";
import { acceptInvite, FormingError } from "@/lib/groups/forming";
import { currentUser } from "@/lib/session";

// F1 invite links. Signed out: remember the code and sign in first (home sends you back here).
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[a-z0-9]{6,16}$/.test(code)) return NextResponse.redirect(new URL("/home", request.url));
  const user = await currentUser(request.headers);
  if (!user) {
    const res = NextResponse.redirect(new URL("/login", request.url));
    res.cookies.set("hostless_invite", code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86_400, secure: request.nextUrl.protocol === "https:" });
    return res;
  }
  try {
    const communityId = await acceptInvite(user.id, code);
    const res = NextResponse.redirect(new URL(`/c/${communityId}`, request.url));
    res.cookies.delete("hostless_invite");
    return res;
  } catch (err) {
    if (!(err instanceof FormingError)) console.error("invite failed", err);
    const res = NextResponse.redirect(new URL("/home?invite=expired", request.url));
    res.cookies.delete("hostless_invite");
    return res;
  }
}
