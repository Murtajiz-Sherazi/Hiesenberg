import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Account } from "@/domain/accounts";
import { COOKIE_NAME, verifyGoldenKey } from "@/lib/session";
import { lookupDigest, matchesCredential } from "./goldenKeys";
import { accountRPC } from "./database";
import type { AccountContext } from "./context";
export function sessionProof(
  token?: string,
): { p_session: string; p_digest: string } | undefined {
  const match = token?.match(
    /^v2\.([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([a-f0-9]{64})$/i,
  );
  if (!match) return;
  return {
    p_session: match[1],
    p_digest: createHash("sha256").update(match[2]).digest("hex"),
  };
}
export function cookieToken(request: Request) {
  return request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
}
export async function resolveAccount(
  request: Request,
): Promise<AccountContext | undefined> {
  const proof = sessionProof(cookieToken(request));
  if (!proof) return;
  const account = await accountRPC<Account | null>("hb_session", proof);
  return account
    ? { account, sessionId: proof.p_session, sessionDigest: proof.p_digest }
    : undefined;
}
export async function authenticateKey(key: string) {
  const credential = await accountRPC<{
    id: string;
    account_id: string;
    password_hash: string;
    salt: string;
    version: number;
  } | null>("hb_lookup_credential", { p_lookup: lookupDigest(key) });
  const matches = await matchesCredential(key, credential);
  // Retained owner-only compatibility path. The database still checks owner status/version.
  const legacy = verifyGoldenKey(key);
  if (!matches && !legacy) return;
  const id = randomUUID(),
    token = randomBytes(32).toString("hex");
  const account = await accountRPC<Account | null>("hb_login", {
    p_credential: matches ? credential!.id : null,
    p_legacy: !matches && legacy,
    p_expected_version: matches ? credential!.version : null,
    p_session: id,
    p_digest: createHash("sha256").update(token).digest("hex"),
  });
  return account ? { account, token: `v2.${id}.${token}` } : undefined;
}
export async function verifyAccountKey(accountId: string, key: string) {
  const credential = await accountRPC<{
    account_id: string;
    password_hash: string;
    salt: string;
  } | null>("hb_lookup_credential", { p_lookup: lookupDigest(key) });
  const matches = await matchesCredential(key, credential);
  const legacy = verifyGoldenKey(key);
  return (
    (matches && credential?.account_id === accountId) ||
    (legacy && accountId === "owner")
  );
}
