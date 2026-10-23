import { timingSafeEqual, scryptSync } from "node:crypto";
export const SESSION_IDLE_SECONDS = 15 * 60;
export const SESSION_MAX_SECONDS = 8 * 60 * 60;
export const COOKIE_NAME = "heisenberg_session";
export function verifyGoldenKey(key: string): boolean {
  const salt = process.env.HEISENBERG_KEY_SALT;
  const hash = process.env.HEISENBERG_KEY_HASH;
  if (!salt || !hash || !/^[0-9a-f]{128}$/i.test(hash)) throw new Error("Golden Key hash configuration missing");
  const computed = scryptSync(key, salt, 64);
  return timingSafeEqual(computed, Buffer.from(hash,"hex"));
}
