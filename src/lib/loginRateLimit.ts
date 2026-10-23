import { createHash } from "node:crypto";
import { accountRPC } from "@/lib/accounts/database";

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

export async function distributedRetryAfter(request: Request, bucket: string, dimension?: string): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  // Vercel overwrites x-forwarded-for. Elsewhere, never trust client headers.
  const ip = process.env.VERCEL === "1"
    ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
    : "local";
  const id = createHash("sha256").update(ip).digest("hex");
  const keys = [`heisenberg:${bucket}:ip:${id}`];
  const limits = [bucket === "login" ? "10" : bucket === "ai" ? "60" : "30"];
  if(bucket==="login"){keys.unshift("heisenberg:login:global");limits.unshift("1000");}
  if (dimension) { keys.push(`heisenberg:${bucket}:dimension:${createHash("sha256").update(dimension).digest("hex")}`); limits.push(bucket === "ai" || bucket === "admin" || bucket === "step-up" ? "30" : "10"); }
  const backend = process.env.HEISENBERG_RATE_LIMIT_BACKEND || "redis";
  if (backend === "postgres") {
    const retry = await accountRPC<unknown>("hb_rate_limit", {
      p_keys: keys, p_limits: limits.map(Number), p_window_seconds: bucket === "ai" ? 60 : 900,
    });
    if (typeof retry !== "number" || !Number.isSafeInteger(retry) || retry < 0) {
      throw new Error("Invalid rate limit response");
    }
    return retry;
  }
  if (backend !== "redis" || !url || !token || new URL(url).protocol !== "https:") {
    throw new Error("Login rate limiting is not configured");
  }
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      "EVAL", SCRIPT, String(keys.length), ...keys, bucket === "ai" ? "60" : "900", ...limits,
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

export async function loginRetryAfter(request: Request): Promise<number> { return distributedRetryAfter(request,"login"); }

export async function verificationRetryAfter(request: Request): Promise<number> { return distributedRetryAfter(request,"step-up"); }
