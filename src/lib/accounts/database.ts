import { neon } from "@neondatabase/serverless";

export class AccountDatabaseError extends Error {
  constructor(public readonly code: string) {
    super("Account service unavailable.");
  }
}
export async function accountRPC<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const backend = process.env.HEISENBERG_DATABASE_BACKEND || "supabase";
  if (backend === "neon") {
    if (!/^hb_[a-z_]+$/.test(name) || Object.keys(body).some(key => !/^[a-z_]+$/.test(key)))
      throw new AccountDatabaseError("invalid_rpc");
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new AccountDatabaseError("configuration");
    try {
      const url = new URL(connectionString);
      if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname.endsWith(".neon.tech") ||
          !url.username || !url.password || url.searchParams.get("sslmode") === "disable")
        throw new AccountDatabaseError("configuration");
      const entries = Object.entries(body);
      const sql = neon(connectionString, {fetchOptions:{signal:AbortSignal.timeout(10000)}});
      // Each existing RPC remains one atomic PostgreSQL statement. No write retries.
      const rows = await sql.query(
        `select public."${name}"(${entries.map(([key], index) => `"${key}" => $${index+1}`).join(",")}) as result`,
        entries.map(([key, value]) => Array.isArray(value) && ["p_messages", "p_parts"].includes(key) ? JSON.stringify(value) : value),
      );
      if (rows.length !== 1 || !Object.hasOwn(rows[0], "result")) throw new AccountDatabaseError("invalid_response");
      return rows[0].result as T;
    } catch (error) {
      if (error instanceof AccountDatabaseError) throw error;
      const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "unavailable";
      throw new AccountDatabaseError(code);
    }
  }
  if (backend !== "supabase") throw new AccountDatabaseError("configuration");
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new AccountDatabaseError("configuration");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    // Never expose provider messages, SQL details or credential fields.
    let code = "unavailable";
    try {
      const data = await response.json();
      if (typeof data.code === "string") code = data.code;
    } catch {}
    throw new AccountDatabaseError(code);
  }
  return response.json() as Promise<T>;
}
