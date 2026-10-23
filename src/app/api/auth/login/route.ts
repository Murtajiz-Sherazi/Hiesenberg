import { NextRequest, NextResponse } from "next/server";
import { createSession, COOKIE_NAME, verifyGoldenKey, SESSION_IDLE_SECONDS } from "@/lib/session";
import { loginRetryAfter } from "@/lib/loginRateLimit";
export const runtime="nodejs";
export async function POST(request: NextRequest) {
  try {
    const retryAfter = await loginRetryAfter(request);
    if (retryAfter > 0) return NextResponse.json({error:"Too many login attempts. Try again later."},{status:429,headers:{"Retry-After":String(retryAfter),"Cache-Control":"no-store"}});
  } catch {
    return NextResponse.json({error:"Login is temporarily unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({error:"Invalid request"},{status:400}); }
  const key = body && typeof body === "object" && "key" in body ? body.key : undefined;
  if (typeof key !== "string" || key.length > 128) return NextResponse.json({error:"Invalid credentials"},{status:401});
  let accepted = false;
  try { accepted = verifyGoldenKey(key); } catch { return NextResponse.json({error:"Authentication is not configured"},{status:503}); }
  if (!accepted) return NextResponse.json({error:"Invalid credentials"},{status:401});
  let session: string;
  try { session = createSession(request); } catch { return NextResponse.json({error:"Authentication is not configured"},{status:503}); }
  const response=NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  response.cookies.set(COOKIE_NAME,session,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:SESSION_IDLE_SECONDS});
  return response;
}
