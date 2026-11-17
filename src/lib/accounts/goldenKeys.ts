import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

import { verifyGoldenKey } from "@/lib/session";
import { demoPasswordWarning } from "@/domain/demoAccess";
const derive = (
  key: string,
  salt: string,
  length: number,
  options: { N: number; r: number; p: number; maxmem: number },
) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(key, salt, length, options, (error, value) =>
      error ? reject(error) : resolve(value),
    ),
  );
export function lookupDigest(key: string): string {
  const pepper = process.env.HEISENBERG_LOOKUP_SECRET;
  if (!pepper || pepper.length < 32)
    throw new Error("Credential lookup is not configured.");
  return createHmac("sha256", pepper).update(key).digest("hex");
}
export function assertStrongKey(key: unknown, accountType: "USER" | "DEMO" = "USER", acceptWeakKey = false): asserts key is string {
  const demo=accountType==="DEMO";
  if (demo) {
    if (typeof key !== "string" || !key.trim() || key.length > 128)
      throw Error("Enter a demo password of 1–128 characters.");
    if (demoPasswordWarning(key) && !acceptWeakKey)
      throw Error("Accept the weak-password warning to use this demo password.");
    if (verifyGoldenKey(key)) throw Error("This Golden Key cannot be registered.");
    return;
  }
  if (
    typeof key !== "string" ||
    key.length < 12 ||
    key.length > 128 ||
    key.trim() !== key ||
    new Set(key).size < (demo ? 4 : 10) ||
    /(password|golden.?key|heisenberg|qwerty|123456|letmein|changeme|demo.?key)/i.test(
      key,
    ) ||
    /(.{1,8})\1\1/.test(key) ||
    !demo && (!/[a-z]/.test(key) ||
    !/[A-Z]/.test(key) ||
    !/[0-9]/.test(key) ||
    !/[^a-zA-Z0-9]/.test(key))
  ) {
    throw new Error(
      demo ? "Choose a demo key of 12–128 characters. Common or highly repetitive keys are not accepted; mixed character types are optional." : "Choose 12–128 characters with varied letters, numbers and symbols; common or repetitive keys are not accepted.",
    );
  }
  if (verifyGoldenKey(key))
    throw new Error("This Golden Key cannot be registered.");
}
export async function hashCredential(key: string, accountType: "USER" | "DEMO" = "USER", acceptWeakKey = false) {
  assertStrongKey(key,accountType,acceptWeakKey);
  const salt = randomBytes(24).toString("hex");
  const hash = (await derive(key, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 67108864,
  })) as Buffer;
  return {
    lookup_digest: lookupDigest(key),
    password_hash: hash.toString("hex"),
    salt,
    algorithm: "scrypt-n32768-r8-p1",
  };
}
export async function matchesCredential(
  key: string,
  credential?: { password_hash: string; salt: string } | null,
) {
  // The same expensive derivation runs for an unknown lookup as for a registered key.
  const hash = (await derive(
    key,
    credential?.salt ?? "unregistered-synthetic-salt",
    64,
    { N: 32768, r: 8, p: 1, maxmem: 67108864 },
  )) as Buffer;
  const expected = Buffer.from(
    credential?.password_hash ?? "0".repeat(128),
    "hex",
  );
  return (
    expected.length === hash.length &&
    timingSafeEqual(expected, hash) &&
    Boolean(credential)
  );
}
