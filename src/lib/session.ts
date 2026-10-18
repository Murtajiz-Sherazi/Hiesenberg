import { createHmac, timingSafeEqual, scryptSync } from "node:crypto";
export const COOKIE_NAME = "heisenberg_session";
function secret(): string { const value = process.env.HEISENBERG_SESSION_SECRET; if (!value || value.length < 32) throw new Error("HEISENBERG_SESSION_SECRET must be at least 32 characters"); return value; }
export function verifyGoldenKey(key: string): boolean {
  const salt = process.env.HEISENBERG_KEY_SALT;
  const hash = process.env.HEISENBERG_KEY_HASH;
  if (!salt || !hash || !/^[0-9a-f]{128}$/i.test(hash)) throw new Error("Golden Key hash configuration missing");
  const computed = scryptSync(key, salt, 64);
  return timingSafeEqual(computed, Buffer.from(hash,"hex"));
}
function sign(payload: string): string { return createHmac("sha256",secret()).update(payload).digest("hex"); }
export function createSession(): string { const payload = `owner.${Math.floor(Date.now()/1000)+60*60*24*30}`; return `${payload}.${sign(payload)}`; }
export function validSession(token?: string): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "owner" || !/^\d+$/.test(parts[1]) || Number(parts[1]) < Date.now()/1000) return false;
  if (!Number.isSafeInteger(Number(parts[1])) || !/^[0-9a-f]{64}$/i.test(parts[2])) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(payload),"hex");
  const received = Buffer.from(parts[2],"hex");
  return received.length === expected.length && timingSafeEqual(expected,received);
}
