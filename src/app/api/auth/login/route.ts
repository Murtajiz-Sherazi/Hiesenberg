import { accountRPC } from "@/lib/accounts/database";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, SESSION_MAX_SECONDS } from "@/lib/session";
import { authenticateKey } from "@/lib/accounts/sessions";
import { lookupDigest } from "@/lib/accounts/goldenKeys";
import { loginRetryAfter, distributedRetryAfter } from "@/lib/loginRateLimit";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const retry = await loginRetryAfter(request);
    if (retry)
      return NextResponse.json(
        { error: "Too many login attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(retry) } },
      );
    const raw = await request.text();
    if (raw.length > 1024)
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 },
      );
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const key = body?.key;
    if (typeof key !== "string" || !key.length || key.length > 128)
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 },
      );
    const retryKey = await distributedRetryAfter(
      request,
      "credential",
      lookupDigest(key),
    );
    if (retryKey)
      return NextResponse.json(
        { error: "Too many login attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(retryKey) } },
      );
    const result = await authenticateKey(key,request);
    if (!result) {
      await accountRPC("hb_login_failed",{});
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    const response = NextResponse.json(
      { ok: true, accountId: result.account.id },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(COOKIE_NAME, result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_MAX_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Login is temporarily unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
