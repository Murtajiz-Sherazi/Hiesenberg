import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, validSession } from "@/lib/session";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/login" || path === "/api/auth/login") return NextResponse.next();
  let authenticated = false;
  try { authenticated = validSession(request.cookies.get(COOKIE_NAME)?.value); } catch { /* Fail closed on configuration errors. */ }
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
