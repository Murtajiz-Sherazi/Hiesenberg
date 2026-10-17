import { NextRequest, NextResponse } from "next/server";
import { createSession, COOKIE_NAME, verifyGoldenKey } from "@/lib/session";
export const runtime="nodejs";
export async function POST(request: NextRequest) {
  const {key} = await request.json() as {key?:unknown};
  if (typeof key !== "string" || key.length > 128) return NextResponse.json({error:"Invalid credentials"},{status:401});
  let accepted = false;
  try { accepted = verifyGoldenKey(key); } catch { return NextResponse.json({error:"Authentication is not configured"},{status:503}); }
  if (!accepted) return NextResponse.json({error:"Invalid credentials"},{status:401});
  const response=NextResponse.json({ok:true});
  response.cookies.set(COOKIE_NAME,createSession(),{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:60*60*24*30});
  return response;
}
