import { NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/session";
import { sessionProof, cookieToken } from "@/lib/accounts/sessions";
import { accountRPC } from "@/lib/accounts/database";
import { withAccount } from "@/lib/accounts/route";
async function POSTHandler(request: Request) {
  const proof = sessionProof(cookieToken(request),request);
  if (proof) await accountRPC("hb_logout", proof);
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
export const POST = withAccount(POSTHandler);
