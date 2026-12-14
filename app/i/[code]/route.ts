import { NextResponse, type NextRequest } from "next/server";
import { acceptInvite, FormingError } from "@/lib/groups/forming";
import { INVITE_CODE_PATTERN, INVITE_COOKIE } from "@/constants/invites";
import { currentUser, isOnboarded } from "@/lib/session";

// F1 invite links (shared as a link or a QR code). Signed out, or not onboarded yet: remember the code,
// then sign up / sign in and onboard first. Onboarding (or /home for returning users) joins the group.
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!INVITE_CODE_PATTERN.test(code)) return NextResponse.redirect(new URL("/home", request.url));
  const user = await currentUser(request.headers);
  if (!user || !(await isOnboarded(user.id))) {
    // The code is also in the URL so link previews (which keep no cookies) can name the group.
    const res = NextResponse.redirect(new URL(user ? "/onboarding" : `/login?invite=${code}`, request.url));
    res.cookies.set(INVITE_COOKIE, code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86_400, secure: request.nextUrl.protocol === "https:" });
    return res;
  }
  try {
    const communityId = await acceptInvite(user.id, code);
    const res = NextResponse.redirect(new URL(`/c/${communityId}`, request.url));
    res.cookies.delete(INVITE_COOKIE);
    return res;
  } catch (err) {
    if (!(err instanceof FormingError)) console.error("invite failed", err);
    const res = NextResponse.redirect(new URL("/home?invite=expired", request.url));
    res.cookies.delete(INVITE_COOKIE);
    return res;
  }
}
