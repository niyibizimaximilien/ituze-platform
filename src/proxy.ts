import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic routing only. Real authorisation happens in the server layer on
 * every request (see src/server/auth). Here we just keep signed-out visitors
 * off app pages (auth pages themselves send
 * signed-in users on, after checking the session is really valid).
 */
const PUBLIC_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password", "/invite", "/join", "/verify-email", "/welcome"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has("ituze_session");
  const isPublic = pathname === "/" || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));

  if (!hasSession && !isPublic) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|brand|illustrations|.*\\.(?:png|jpg|svg|webp)$).*)"],
};
