import type { Conversation } from "@/application/conversations";
import { canNotify, localClock, withinWindow, type AccountabilitySettings } from "@/omnipresence/policy";

export function reviewDue(settings: AccountabilitySettings, thread: Conversation, now: Date) {
  if (!canNotify(settings, now) || thread.messages.length >= 1200 || thread.messages.some(m => m.status === "pending" && now.getTime()-Date.parse(m.createdAt)<90000)) return false;
  const clock = localClock(now, settings.timezone);
  if (settings.daysOff.includes(clock.weekday) || !withinWindow(clock.time, settings.workStart, settings.workEnd)) return false;
  const sent = thread.messages.filter(m => m.status === "sent");
  const user = sent.filter(m => m.role === "user").at(-1);
  const outstanding = sent.filter(m => m.proactive && (!user || Date.parse(m.createdAt) >= Date.parse(user.createdAt)));
  // One initial question plus at most two follow-ups until the user responds.
  if (outstanding.filter(m=>now.getTime()-Date.parse(m.createdAt)<86400000).length >= 3) return false;
  const latest = sent.at(-1);
  const hours = outstanding.at(-1)?.proactive?.urgency === "urgent" ? 2 : outstanding.length ? 4 : 2;
  return !latest || now.getTime() - Date.parse(latest.createdAt) >= Math.max(hours * 60, settings.intervalMinutes) * 60000;
}

export function parseReview(text: string): { send: false } | { send: true; topic: string; urgency: "normal" | "urgent"; message: string } {
  const value = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
  if (value?.send === false) return { send: false };
  if (value?.send !== true || typeof value.topic !== "string" || !value.topic.trim() || value.topic.length > 160 || !["normal", "urgent"].includes(value.urgency) || typeof value.message !== "string" || !value.message.trim() || value.message.length > 3500 || /<\/?heisenberg_actions\b/i.test(value.message)) throw Error("Invalid review; nothing sent");
  return { send: true, topic: value.topic.trim(), urgency: value.urgency, message: value.message.trim() };
}

// Retain older commitment exchanges alongside recent dialogue, including the answers
// immediately after each commitment. This is retrieval from history, not a new user record.
export function reviewHistory(messages: Conversation["messages"]) {
  const selected = new Set(messages.slice(-24).map(m => m.id));
  const candidates = messages.map((m, index) => ({ m, index })).filter(({m}) => m.role === "user" && /\b(?:i['’]ll|i will|i promised|tomorrow|next week|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|supplier|deadline|commitment)\b/i.test(m.content)).slice(-6);
  for (const {index} of candidates) for (const m of messages.slice(index, index + 5)) selected.add(m.id);
  const result = messages.filter(m => selected.has(m.id)).map(m => ({ id: m.id, role: m.role, content: m.content.slice(0, 1000), at: m.createdAt, followUp: m.proactive }));
  while (Buffer.byteLength(JSON.stringify(result)) > 40000 && result.length > 1) result.shift();
  return result;
}
