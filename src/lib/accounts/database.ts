export class AccountDatabaseError extends Error {
  constructor(public readonly code: string) {
    super("Account service unavailable.");
  }
}
export async function accountRPC<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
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
