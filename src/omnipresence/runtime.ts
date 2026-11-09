import { accountRPC } from "@/lib/accounts/database";
import { requireAccountContext } from "@/lib/accounts/context";

export async function accountabilityRuntime(): Promise<string> {
  const context = requireAccountContext();
  if (context.account.id !== "owner" || context.account.account_type !== "ADMIN") return "Telegram proactive follow-ups are unavailable for this account.";
  try {
    const proof = { p_session: context.sessionId, p_digest: context.sessionDigest };
    const cloud = context.actor === "cloud";
    const status = await accountRPC<{ settings?: { enabled?: boolean; pauseUntil?: string; timezone?: string }; telegram?: { linked?: boolean } }>(cloud ? "hb_omni_job_info" : "hb_omni_settings_get", proof);
    return JSON.stringify({ capability: "Scheduled contextual Telegram follow-ups", deploymentActivated: process.env.HEISENBERG_ACCOUNTABILITY_READY === "true", linked: cloud || status.telegram?.linked === true, enabled: status.settings?.enabled === true, timezone: status.settings?.timezone, pauseUntil: status.settings?.pauseUntil, limits: "Quiet hours, work window, daily caps and unanswered-attempt limits apply; delivery is not guaranteed. Approval of record changes takes place in the website." });
  } catch { return "Telegram follow-up runtime status is unavailable. Do not claim follow-ups are active or that scheduling is absent."; }
}
