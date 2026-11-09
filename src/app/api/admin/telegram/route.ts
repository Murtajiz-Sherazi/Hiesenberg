import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { withAccount } from "@/lib/accounts/route";
import { requireAccountContext } from "@/lib/accounts/context";
import { accountRPC } from "@/lib/accounts/database";
import { requireStepUp } from "@/lib/stepUp";
import { apiError, jsonBody } from "@/lib/api";
import { listConversations, createConversation } from "@/application/conversations";
import { validateSettings } from "@/omnipresence/policy";

function proof() {
  const context = requireAccountContext();
  if (context.account.id !== "owner" || context.account.account_type !== "ADMIN") throw Error("Owner admin required");
  return { p_session: context.sessionId, p_digest: context.sessionDigest };
}
export const GET = withAccount(async () => {
  const status = await accountRPC<Record<string, unknown>>("hb_omni_settings_get", proof());
  return NextResponse.json({ ...status, conversations: await listConversations(), ready: process.env.HEISENBERG_TELEGRAM_READY === "true", accountabilityReady: process.env.HEISENBERG_ACCOUNTABILITY_READY === "true" });
});
export const POST = withAccount(async (request: Request) => {
  try {
    if (process.env.HEISENBERG_TELEGRAM_READY !== "true") return NextResponse.json({ error: "Telegram service is not ready yet." }, { status: 503 });
    const body = await jsonBody(request);
    if (!["link", "unlink", "accountability"].includes(String(body.operation))) return NextResponse.json({ error: "Invalid operation." }, { status: 400 });
    const denied = await requireStepUp(request, body.key);
    if (denied) return denied;
    if (body.operation === "accountability") {
      const settings = validateSettings(body.settings);
      if (settings.enabled && process.env.HEISENBERG_ACCOUNTABILITY_READY !== "true") return NextResponse.json({ error: "Scheduled follow-ups have not been activated for this deployment." }, { status: 409 });
      await accountRPC("hb_omni_settings_save", { ...proof(), p_config: settings });
      return NextResponse.json({ saved: true });
    }
    if (body.operation === "unlink") {
      await accountRPC("hb_telegram_unlink", proof());
      return NextResponse.json({ unlinked: true });
    }
    const username = process.env.TELEGRAM_BOT_USERNAME;
    if (!username || !/^[A-Za-z0-9_]{5,32}$/.test(username)) throw Error("Bot configuration unavailable");
    const conversations = await listConversations();
    let threadId = body.threadId;
    if (threadId === "new") threadId = (await createConversation("Telegram · Professor")).id;
    if (typeof threadId !== "string" || !/^[a-f0-9-]{36}$/i.test(threadId) || (body.threadId !== "new" && !conversations.some(c => c.id === threadId))) return NextResponse.json({ error: "Choose one of your conversations." }, { status: 400 });
    const code = "HB_" + randomBytes(24).toString("hex");
    await accountRPC("hb_telegram_prepare", { ...proof(), p_code_digest: createHash("sha256").update(code).digest("hex"), p_thread: threadId });
    return NextResponse.json({ url: `https://t.me/${username}?start=${code}`, expiresIn: 600 });
  } catch (error) { return apiError(error); }
});
