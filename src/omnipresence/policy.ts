export type AccountabilitySettings = {
  enabled: boolean; timezone: string; intensity: "gentle" | "balanced" | "relentless";
  workStart: string; workEnd: string; daysOff: number[];
  quietStart: string; quietEnd: string; dailyCap: number; intervalMinutes: number;
  pauseUntil?: string; priorityGoals: string[];
};
export const DEFAULT_ACCOUNTABILITY: AccountabilitySettings = {
  enabled: false, timezone: "Asia/Dubai", intensity: "balanced", workStart: "09:00", workEnd: "22:00",
  daysOff: [], quietStart: "00:00", quietEnd: "08:00", dailyCap: 6, intervalMinutes: 120, priorityGoals: [],
};
export function validateSettings(value: unknown): AccountabilitySettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid accountability settings.");
  const v = value as AccountabilitySettings;
  if (typeof v.enabled !== "boolean" || !["gentle", "balanced", "relentless"].includes(v.intensity)) throw Error("Invalid mode.");
  if (typeof v.timezone !== "string" || v.timezone.length > 80) throw Error("Invalid timezone.");
  try { new Intl.DateTimeFormat("en", { timeZone: v.timezone }); } catch { throw Error("Unknown timezone."); }
  for (const time of [v.workStart, v.workEnd, v.quietStart, v.quietEnd]) if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error("Use HH:MM times.");
  if (v.quietStart === v.quietEnd || v.workStart === v.workEnd) throw Error("Start and end times must differ.");
  if (!Number.isInteger(v.dailyCap) || v.dailyCap < 0 || v.dailyCap > 12 || !Number.isInteger(v.intervalMinutes) || v.intervalMinutes < 30 || v.intervalMinutes > 1440) throw Error("Invalid notification limits.");
  if (!Array.isArray(v.daysOff) || v.daysOff.length > 7 || v.daysOff.some(d => !Number.isInteger(d) || d < 0 || d > 6)) throw Error("Invalid days off.");
  if (!Array.isArray(v.priorityGoals) || v.priorityGoals.length > 20 || v.priorityGoals.some(id => typeof id !== "string" || id.length > 100)) throw Error("Invalid priority goals.");
  if (v.pauseUntil !== undefined && (!Number.isFinite(Date.parse(v.pauseUntil)) || Date.parse(v.pauseUntil) > Date.now() + 366 * 86400000)) throw Error("Invalid pause date.");
  return { ...DEFAULT_ACCOUNTABILITY, enabled:v.enabled,timezone:v.timezone,intensity:v.intensity,workStart:v.workStart,workEnd:v.workEnd,daysOff:[...new Set(v.daysOff)],quietStart:v.quietStart,quietEnd:v.quietEnd,dailyCap:v.dailyCap,intervalMinutes:v.intervalMinutes,priorityGoals:[...new Set(v.priorityGoals)],...(v.pauseUntil ? {pauseUntil:new Date(v.pauseUntil).toISOString()} : {}) };
}
export function localClock(now: Date, timezone: string) {
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const get=(key:string)=>parts.find(p=>p.type===key)?.value || "";
  return {date:`${get("year")}-${get("month")}-${get("day")}`,time:`${get("hour")}:${get("minute")}`,weekday:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(get("weekday"))};
}
export function withinWindow(time:string,start:string,end:string) { return start < end ? time >= start && time < end : time >= start || time < end; }
export function canNotify(settings: AccountabilitySettings, now: Date) {
  const c=localClock(now,settings.timezone);
  return settings.enabled && settings.dailyCap > 0 && (!settings.pauseUntil || Date.parse(settings.pauseUntil) <= now.getTime()) && !withinWindow(c.time,settings.quietStart,settings.quietEnd);
}
export function splitTelegramText(text: string, max = 3800): string[] {
  if (!Number.isSafeInteger(max) || max < 100 || max > 4096) throw Error("Invalid Telegram part size.");
  if (typeof text !== "string" || !text.trim() || text.length > 64000) throw Error("Invalid Telegram text.");
  const chunks:string[]=[];
  let remaining=text;
  while (remaining.length) {
    let end=Math.min(max,remaining.length);
    if (end < remaining.length) {
      const newline=remaining.lastIndexOf("\n",end);
      if(newline > end/2) end=newline+1;
      if(end>0 && /[\uD800-\uDBFF]/.test(remaining[end-1])) end--;
    }
    chunks.push(remaining.slice(0,end));remaining=remaining.slice(end);
  }
  return chunks;
}
export type TelegramInbound={updateId:number;userId:string;chatId:string;text:string};
export function parseTelegramUpdate(value: unknown): TelegramInbound | undefined {
  if(!value || typeof value!=="object")return;
  const u=value as {update_id?:unknown;message?:{from?:{id?:unknown;is_bot?:unknown};chat?:{id?:unknown;type?:unknown};text?:unknown}};
  const m=u.message;
  if(!Number.isSafeInteger(u.update_id)||Number(u.update_id)<0||m?.chat?.type!=="private"||m.from?.is_bot!==false||!Number.isSafeInteger(m.chat.id)||m.chat.id!==m.from.id||typeof m.text!=="string"||!m.text.trim()||m.text.length>8000)return;
  return {updateId:Number(u.update_id),userId:String(m.from.id),chatId:String(m.chat.id),text:m.text};
}
