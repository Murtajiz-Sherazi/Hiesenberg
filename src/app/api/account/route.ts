import { NextResponse } from "next/server";
import { withAccount } from "@/lib/accounts/route";
import { requireAccountContext } from "@/lib/accounts/context";
import { accountRPC } from "@/lib/accounts/database";
async function GETHandler() {
  const context = requireAccountContext();
  const { notes, ...account } = context.account;
  const usage = await accountRPC("hb_own_usage", {
    p_session: context.sessionId,
    p_digest: context.sessionDigest,
  });
  return NextResponse.json({
    account,
    usage,
    period: new Date().toISOString().slice(0, 7),
  });
}
export const GET = withAccount(GETHandler);
