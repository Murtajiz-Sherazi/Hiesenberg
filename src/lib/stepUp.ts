import { accountRPC } from "@/lib/accounts/database";
import { NextResponse } from "next/server";
import { distributedRetryAfter } from "@/lib/loginRateLimit";
import { verifyAccountKey } from "@/lib/accounts/sessions";
import { requireAccountContext } from "@/lib/accounts/context";
export async function requireStepUp(
  request: Request,
  key: unknown,
): Promise<NextResponse | undefined> {
  try {
    const context = requireAccountContext();
    const { account } = context;
    if (account.account_type === "DEMO")
      return NextResponse.json({ error: "Demo is read-only" }, { status: 403 });
    const retry = await distributedRetryAfter(request, "step-up", account.id);
    if (retry)
      return NextResponse.json(
        { error: "Too many verification attempts" },
        { status: 429, headers: { "Retry-After": String(retry) } },
      );
    const accepted = typeof key === "string" && key.length <= 128 && await verifyAccountKey(account.id,key);
    await accountRPC("hb_step_up_event",{p_session:context.sessionId,p_digest:context.sessionDigest,p_result:accepted?"success":"failed"});
    if(!accepted) return NextResponse.json({error:"Verification failed"},{status:401});
  } catch {
    return NextResponse.json(
      { error: "Verification temporarily unavailable" },
      { status: 503 },
    );
  }
}
