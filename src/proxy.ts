import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/session";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const origin = request.headers.get("origin");
  // Next can normalize its internal URL to localhost. Compare against the
  // browser-facing Host instead; Vercel supplies the forwarded HTTPS scheme.
  const scheme = request.headers.get("x-forwarded-proto") === "https" ? "https:" : request.nextUrl.protocol;
  const expectedOrigin = `${scheme}//${request.headers.get("host") || request.nextUrl.host}`;
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && origin && origin !== expectedOrigin) {
    return NextResponse.json({ error: "Cross-origin mutation refused" }, { status: 403 });
  }
  if (path === "/login" || path === "/api/auth/login" || path === "/demo" && ["GET", "HEAD"].includes(request.method)) return NextResponse.next();
  let authenticated = false;
  try { authenticated = /^v2\.[a-f0-9-]{36}\.[a-f0-9]{64}$/i.test(request.cookies.get(COOKIE_NAME)?.value || ""); } catch { /* Fail closed on configuration errors. */ }
  if (authenticated) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (path === "/api" || path.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
