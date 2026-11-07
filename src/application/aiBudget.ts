import { accountRPC, AccountDatabaseError } from "@/lib/accounts/database";
import { requireAccountContext } from "@/lib/accounts/context";
export class AIBudgetError extends Error {
  constructor() {
    super("This account's monthly AI allowance is exhausted (UTC month).");
  }
}
export async function reserveAICall(kind: "chat" | "research") {
  const context = requireAccountContext();
  try {
    return await accountRPC(context.actor === "cloud" ? "hb_cloud_reserve_usage" : "hb_reserve_usage", {
      p_session: context.sessionId,
      p_digest: context.sessionDigest,
      p_kind: kind,
    });
  } catch (error) {
    if (error instanceof AccountDatabaseError && error.code === "P0002")
      throw new AIBudgetError();
    throw error;
  }
}
