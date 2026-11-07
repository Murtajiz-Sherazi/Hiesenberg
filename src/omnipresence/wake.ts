// Best-effort nudge. The durable cron remains the recovery path.
export async function wakeTelegram() {
  const base = process.env.HEISENBERG_AI_GATEWAY_URL, secret = process.env.HEISENBERG_WORKER_SECRET;
  if (process.env.HEISENBERG_TELEGRAM_READY !== "true" || !base || !secret) return;
  try {
    await fetch(new URL("/wake", base), { method: "POST", headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(2000) });
  } catch { /* A later scheduled sync recovers; never fail a saved web reply. */ }
}
