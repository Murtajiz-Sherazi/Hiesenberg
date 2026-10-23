import { createHash, createHmac, randomBytes, timingSafeEqual, scryptSync } from "node:crypto";
export const COOKIE_NAME = "heisenberg_session";
export const SESSION_IDLE_SECONDS = 15 * 60;
export const SESSION_MAX_SECONDS = 8 * 60 * 60;
type Client = { headers: { get(name: string): string | null } };
function secret(): string { const value = process.env.HEISENBERG_SESSION_SECRET; if (!value || value.length < 32) throw new Error("Session configuration missing"); return value; }
export function verifyGoldenKey(key: string): boolean {
 const salt=process.env.HEISENBERG_KEY_SALT, hash=process.env.HEISENBERG_KEY_HASH;
 if (!salt || !hash || !/^[0-9a-f]{128}$/i.test(hash)) throw new Error("Golden Key hash configuration missing");
 return timingSafeEqual(scryptSync(key,salt,64),Buffer.from(hash,"hex"));
}
function fingerprint(client?: Client): string {
 const ua=client?.headers.get("user-agent") || "unknown";
 const ip=process.env.VERCEL === "1" ? client?.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown" : "local";
 return createHash("sha256").update(`${ua}\n${ip}`).digest("hex");
}
function sign(payload: string): string { return createHmac("sha256",secret()).update(payload).digest("hex"); }
export function createSession(client?: Client): string {
 const now=Math.floor(Date.now()/1000);
 const payload=`owner.${now+SESSION_IDLE_SECONDS}.${now}.${fingerprint(client)}.${randomBytes(16).toString("hex")}`;
 return `${payload}.${sign(payload)}`;
}
export function validSession(token?: string,client?: Client): boolean {
 if (!token) return false;
 const p=token.split("."), now=Math.floor(Date.now()/1000);
 if(p.length!==6 || p[0]!=="owner" || !/^\d+$/.test(p[1]) || !/^\d+$/.test(p[2]) || !/^[a-f0-9]{64}$/.test(p[3]) || !/^[a-f0-9]{32}$/.test(p[4]) || !/^[a-f0-9]{64}$/.test(p[5])) return false;
 const expires=Number(p[1]), issued=Number(p[2]);
 if(!Number.isSafeInteger(expires)||!Number.isSafeInteger(issued)||expires<=now||expires>issued+SESSION_MAX_SECONDS||expires>now+SESSION_IDLE_SECONDS+60||issued>now+60||now-issued>=SESSION_MAX_SECONDS||p[3]!==fingerprint(client)) return false;
 return timingSafeEqual(Buffer.from(sign(p.slice(0,5).join(".")),"hex"),Buffer.from(p[5],"hex"));
}
export function renewSession(token: string,client?: Client): string | undefined {
 if(!validSession(token,client))return;
 const p=token.split("."),now=Math.floor(Date.now()/1000);
 if(Number(p[1])-now>SESSION_IDLE_SECONDS/2)return;
 p[1]=String(Math.min(now+SESSION_IDLE_SECONDS,Number(p[2])+SESSION_MAX_SECONDS));
 const payload=p.slice(0,5).join(".");
 return `${payload}.${sign(payload)}`;
}
