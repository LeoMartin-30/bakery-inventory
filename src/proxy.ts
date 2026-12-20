import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authEnabled, safeEqual, sessionToken } from "@/lib/auth";

/**
 * Everything is behind the login except the login page, static assets and the cron routes (CRON_SECRET, step 4).
 * Without APP_PASSWORD (or AUTH_SECRET): open in development, closed in production (fail closed).
 */
export async function proxy(req: NextRequest) {
  if (!authEnabled()) {
    return process.env.NODE_ENV === "production"
      ? new NextResponse("APP_PASSWORD manquant", { status: 503 })
      : NextResponse.next();
  }
  const cookie = req.cookies.get(AUTH_COOKIE)?.value ?? "";
  if (safeEqual(cookie, await sessionToken())) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const login = new URL("/login", req.url);
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!login|api/cron|_next/static|_next/image|favicon.ico|apple-icon|sw.js|manifest.webmanifest).*)"],
};
