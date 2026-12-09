import { NextResponse } from "next/server";
import type { Capability } from "@/domain/accounts";
import { resolveAccount } from "./sessions";
import { withAccountContext } from "./context";
import { distributedRetryAfter } from "@/lib/loginRateLimit";

export function routeCapability(
  path: string,
  method: string,
): Capability | undefined {
  const read = method === "GET" || method === "HEAD";
  if (
    path === "/api/account" ||
    path === "/api/auth/session" ||
    path === "/api/auth/logout" ||
    path.startsWith("/api/admin/")
  )
    return;
  if (path.startsWith("/api/ai/")) return "professor.chat";
  if (path.startsWith("/api/conversations")) return "professor.chat";
  if (path.startsWith("/api/approvals")) return "professor.actions";
  if (path.startsWith("/api/memory") || /\/memory$/.test(path))
    return read ? "memory.read" : "memory.write";
  if (path.startsWith("/api/research"))
    return read ? "research.read" : "research.execute";
  if (path.startsWith("/api/autonomy"))
    return read ? "research.read" : "research.execute";
  if (path.startsWith("/api/reports")) return "reports.read";
  return read ? "goals.read" : "goals.write";
}
export function withAccount<T extends (...args: any[]) => Promise<Response>>(
  handler: T,
): T {
  return (async (...args: Parameters<T>) => {
    const request = args[0] as Request;
    const path = new URL(request.url).pathname;
    const read = ["GET", "HEAD"].includes(request.method);
    const origin = request.headers.get("origin");
    const host = request.headers.get("host") || new URL(request.url).host;
    const scheme =
      request.headers.get("x-forwarded-proto") === "https"
        ? "https:"
        : new URL(request.url).protocol;
    if (!read && origin && origin !== `${scheme}//${host}`)
      return NextResponse.json(
        { error: "Cross-origin mutation refused" },
        { status: 403 },
      );
    try {
      const context = await resolveAccount(request);
      if (!context)
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      const account = context.account;
      if (path.startsWith("/api/admin/") && account.account_type !== "ADMIN")
        return NextResponse.json(
          { error: "Administrator access required" },
          { status: 403 },
        );
      if (
        !read &&
        account.account_type === "DEMO" &&
        path !== "/api/auth/logout"
      )
        return NextResponse.json(
          { error: "Demo experience is read-only. No changes were made." },
          { status: 403 },
        );
      const capability = routeCapability(path, request.method);
      if (
        capability &&
        account.account_type !== "ADMIN" &&
        !account.permissions.includes(capability)
      )
        return NextResponse.json(
          { error: "Feature unavailable for this account" },
          { status: 403 },
        );
      if (
        !read &&
        account.account_type !== "ADMIN" &&
        !account.permissions.includes("calendar.write")
      ) {
        const body = await request.clone().text();
        if (/"(?:deadline|targetDate)"\s*:/.test(body))
          return NextResponse.json(
            { error: "Calendar editing is unavailable for this account" },
            { status: 403 },
          );
      }
      if (
        !read &&
        (path.startsWith("/api/admin/") ||
          path.startsWith("/api/ai/") ||
          path === "/api/autonomy/tick")
      ) {
        const retry = await distributedRetryAfter(
          request,
          path.startsWith("/api/admin/") ? "admin" : "ai",
          account.id,
        );
        if (retry)
          return NextResponse.json(
            { error: "Too many requests. Try again later." },
            { status: 429, headers: { "Retry-After": String(retry) } },
          );
      }
      const response = await withAccountContext({...context, cacheWorkspaceReads: read}, () =>
        handler(...args),
      );
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("Vary", "Cookie");
      return response;
    } catch {
      return NextResponse.json(
        { error: "Account service temporarily unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  }) as T;
}
