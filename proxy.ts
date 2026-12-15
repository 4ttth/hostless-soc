import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// The PWA files must load without a session (the browser fetches them on its own).
const PUBLIC_PATHS = ["/", "/login", "/terms", "/privacy", "/sw.js", "/manifest.webmanifest"];

// Gates app pages for visitors without a session cookie. This is only a fast, optimistic check:
// every page, action and route still verifies the session itself (lib/session.ts).
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const publicPrefix = path.startsWith("/i/") || path.startsWith("/unsubscribe/") || path.startsWith("/cant/");
  if (!PUBLIC_PATHS.includes(path) && !publicPrefix && !getSessionCookie(request, { cookiePrefix: "hostless" })) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Skip static assets, media and API routes (they do their own auth).
  matcher: ["/((?!api|media|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)"],
};
