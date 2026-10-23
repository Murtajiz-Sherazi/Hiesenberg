import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

// Atomic counters shared across instances; rejected attempts do not extend TTL.
const SCRIPT = `
local retry = 0
for i, key in ipairs(KEYS) do
  local count = redis.call('INCR', key)
  if count == 1 then redis.call('EXPIRE', key, ARGV[1]) end
  if count > tonumber(ARGV[i + 1]) then
    retry = math.max(retry, 1, redis.call('TTL', key))
  end
end
return retry
`;

async function retryAfter(request: NextRequest, bucket: "login" | "verification"): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || new URL(url).protocol !== "https:") {
    throw new Error("Login rate limiting is not configured");
  }
  // Vercel overwrites x-forwarded-for. Elsewhere, never trust client headers.
  const ip = process.env.VERCEL === "1"
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
    : "local";
  const id = createHash("sha256").update(ip).digest("hex");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      "EVAL", SCRIPT, "2", `heisenberg:${bucket}:global`, `heisenberg:${bucket}:ip:${id}`,
      "900", "1000", bucket === "login" ? "5" : "30",
    ]),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Login rate limiting unavailable");
  const data = await response.json() as { result?: unknown; error?: unknown };
  if (data.error || typeof data.result !== "number" || !Number.isInteger(data.result) || data.result < 0) {
    throw new Error("Invalid rate limit response");
  }
  return data.result;
}
export async function loginRetryAfter(request: NextRequest): Promise<number> { return retryAfter(request,"login"); }
export async function verificationRetryAfter(request: NextRequest): Promise<number> { return retryAfter(request,"verification"); }
