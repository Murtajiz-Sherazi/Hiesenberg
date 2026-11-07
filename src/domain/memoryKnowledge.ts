import { createHash } from "node:crypto";
import type { AIMemory, SystemSetting } from "./entities";
export class MemoryPolicyError extends Error { constructor(message: string) { super(message); this.name="MemoryPolicyError"; } }
export const EXCLUSION_KEY = "private.memory.exclusions.v1";
export type MemoryExclusion = { memoryId: string; key: string; value: string; sources: NonNullable<AIMemory["knowledge"]>["sources"]; excludedAt: string };
export const MEMORY_KINDS = ["episodic","semantic","project","commitment","interaction","outcome"] as const;
export const MEMORY_CERTAINTIES = ["user_stated","preference","inference","hypothesis","unknown"] as const;
const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export function memoryKey(memory: Pick<AIMemory,"scope"|"goalId"|"title">) { return hash(JSON.stringify([memory.scope,memory.goalId || "",normalize(memory.title)])); }
export function memoryValue(content: string) { return hash(normalize(content)); }
export function exclusionsFrom(settings: SystemSetting[]): MemoryExclusion[] {
  const value = settings.find(s => s.key === EXCLUSION_KEY)?.value;
  if (!value) return [];
  const records = JSON.parse(value);
  if (!Array.isArray(records) || records.some(r => !r || !/^[a-f0-9]{64}$/.test(r.key) || !/^[a-f0-9]{64}$/.test(r.value) || !Array.isArray(r.sources))) throw new MemoryPolicyError("Memory privacy controls could not be read. Retrieval is disabled.");
  return records;
}
export function memoryExcluded(memory: AIMemory, exclusions: MemoryExclusion[]) { return !!memory.neverLearn || exclusions.some(e => e.key === memoryKey(memory) || e.value === memoryValue(memory.content)); }
export function addMemoryExclusion(settings: SystemSetting[], memory: AIMemory, now: string) {
  const entries = exclusionsFrom(settings);
  const versions = [{title:memory.title,content:memory.content,sources:memory.knowledge?.sources || []},...(memory.knowledge?.history || [])];
  for (const version of versions) {
    const key = memoryKey({...memory,title:version.title}), value = memoryValue(version.content);
    const prior = entries.find(e => e.memoryId === memory.id && e.key === key && e.value === value);
    if (!prior) entries.push({memoryId:memory.id,key,value,sources:version.sources,excludedAt:now});
    else for (const source of version.sources) if (!prior.sources.some(s=>s.threadId===source.threadId&&s.messageId===source.messageId&&s.kind===source.kind)) prior.sources.push(source);
  }
  const setting = {id:EXCLUSION_KEY,key:EXCLUSION_KEY,value:JSON.stringify(entries),updatedAt:now};
  const index = settings.findIndex(s => s.key === EXCLUSION_KEY);
  if (index < 0) settings.push(setting); else settings[index] = setting;
}
export function memoryForContext(memory: AIMemory): AIMemory {
  return {...memory,...(memory.knowledge ? {knowledge:{...memory.knowledge,history:[]}} : {})};
}
export function sourceExcluded(threadId: string | undefined, messageId: string | undefined, exclusions: MemoryExclusion[], memories: AIMemory[]) {
  if (!threadId || !messageId) return false;
  const sources = [...exclusions.flatMap(e=>e.sources),...memories.flatMap(m=>m.knowledge?.history.flatMap(h=>h.sources) || [])];
  return sources.some(s => s.kind === "conversation" && s.threadId === threadId && s.messageId === messageId.replace(/:reply$/, ""));
}
export function versionMemory(memory: AIMemory, previous: AIMemory | undefined, source: {kind:"conversation"|"manual"|"unknown";observedAt:string;threadId?:string;messageId?:string}): AIMemory {
  if (!previous && !["global","goal","cross_goal"].includes(memory.scope)) throw new MemoryPolicyError("Invalid memory scope.");
  if (memory.neverLearn !== undefined && typeof memory.neverLearn !== "boolean") throw new MemoryPolicyError("Never Learn must be a boolean.");
  const changed = !!previous && (memory.content !== previous.content || memory.title !== previous.title || memory.knowledge?.certainty !== previous.knowledge?.certainty || memory.knowledge?.kind !== previous.knowledge?.kind);
  const revised = changed || !!previous && (memory.neverLearn !== previous.neverLearn || memory.confidence !== previous.confidence || memory.strength !== previous.strength);
  if ((!previous || memory.title !== previous.title) && (!memory.title.trim() || memory.title.length > 300)) throw new MemoryPolicyError("Memory titles must contain 1–300 characters.");
  if ((!previous || memory.content !== previous.content) && (!memory.content.trim() || memory.content.length > 4000)) throw new MemoryPolicyError("Memory content must contain 1–4,000 characters.");
  const existing = previous?.knowledge;
  const history = [...(existing?.history || [])];
  if (changed) {
    if (history.length >= 50) throw new MemoryPolicyError("Memory revision limit reached. Export and review this memory before another correction.");
    history.push({revision:existing?.revision || 1,title:previous!.title,content:previous!.content,certainty:existing?.certainty || "unknown",supersededAt:source.observedAt,sources:existing?.sources || []});
  }
  const kind = memory.knowledge?.kind || existing?.kind || (memory.goalId ? "project" : "semantic");
  const certainty = memory.knowledge?.certainty || existing?.certainty || (source.kind === "unknown" ? "unknown" : "user_stated");
  if (!MEMORY_KINDS.includes(kind) || !MEMORY_CERTAINTIES.includes(certainty)) throw new MemoryPolicyError("Invalid memory type or certainty.");
  return {...memory,knowledge:{version:1,kind,certainty,revision:existing ? existing.revision + (revised ? 1 : 0) : revised ? 2 : 1,sources:changed || !existing ? [source] : existing.sources,history}};
}
