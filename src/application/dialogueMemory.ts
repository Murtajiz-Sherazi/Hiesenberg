import { HeisenbergService } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { exclusionsFrom, sourceExcluded } from "@/domain/memoryKnowledge";
type Fact = { key:string; kind:string; text:string; threadId:string; messageId:string; at:string };
const service = new HeisenbergService(repository);
const kinds = new Set(["preference","commitment","decision","context"]);
export function continuityForTurn(message:string,notes:Array<{key:string;kind:string;text:string}>,messageId:string) {
  const sensitive=/(?:golden key|password|api[ _-]?key|secret|credential|bearer token|sk-[a-z0-9]{12}|gh[pousr]_|AIza)/i;
  const stated=/\b(?:i (?:am|have|prefer|want|need|will|can|cannot)|my|remember|portfolio|tomorrow)\b/i.test(message);
  const literal=stated&&!sensitive.test(message)?[{key:`utterance_${messageId.replaceAll("-","")}`,kind:"context",text:`User said${message.length>500?" (excerpt)":""}: ${message.slice(0,500)}`}]:[];
  return [...literal,...notes.filter(n=>!sensitive.test(n.text))].slice(-8);
}
export function extractDialogueNotes(raw:string) {
  const match=raw.match(/<heisenberg_continuity>([\s\S]*?)<\/heisenberg_continuity>/i);
  const message=raw.replace(/<heisenberg_continuity>[\s\S]*?(?:<\/heisenberg_continuity>|$)/gi,"").trim();
  if(!match)return {message,notes:[] as Array<{key:string;kind:string;text:string}>};
  try {
    const notes=JSON.parse(match[1]);
    if(!Array.isArray(notes)||notes.length>8||notes.some(n=>!n||typeof n.key!=="string"||!/^[a-z0-9_-]{1,60}$/.test(n.key)||!kinds.has(n.kind)||typeof n.text!=="string"||!n.text.trim()||n.text.length>600))return {message,notes:[]};
    return {message,notes:notes.filter(n=>!/(?:golden key|password|api[ _-]?key|secret|credential|bearer token|sk-[a-z0-9]{12}|gh[pousr]_|AIza)/i.test(n.text))};
  }catch{return {message,notes:[]};}
}
export async function saveDialogueNotes(threadId:string,messageId:string,notes:Array<{key:string;kind:string;text:string}>) {
  if(!notes.length)return;
  const key=`private.dialogue.${threadId}`;
  await repository.runTransaction!(async()=>{
    if(sourceExcluded(threadId,messageId,exclusionsFrom(await service.listSettings()),await service.listMemories()))return;
    const record=await service.getSetting(key);
    const prior:Fact[]=record?JSON.parse(record.value):[];
    const keep=prior.filter(f=>!notes.some(n=>n.key===f.key));
    const at=new Date().toISOString();
    await service.setSetting(key,JSON.stringify([...keep,...notes.map(n=>({...n,threadId,messageId,at}))].slice(-80)));
  });
}
export async function dialogueContext(query:string) {
  const settings=await service.listSettings(),exclusions=exclusionsFrom(settings),memories=await service.listMemories();
  const words=query.toLowerCase().split(/\W+/).filter(w=>w.length>3);
  const facts:Fact[]=settings.filter(s=>s.key.startsWith("private.dialogue.")).flatMap(s=>{try{const v=JSON.parse(s.value);return Array.isArray(v)?v:[];}catch{return [];}})
    .filter(f=>typeof f.text==="string"&&typeof f.at==="string"&&!sourceExcluded(f.threadId,f.messageId,exclusions,memories));
  facts.sort((a,b)=>words.filter(w=>b.text.toLowerCase().includes(w)).length-words.filter(w=>a.text.toLowerCase().includes(w)).length||b.at.localeCompare(a.at));
  // Current values supersede older keys even across conversations.
  const latest=new Map<string,Fact>();for(const f of [...facts].sort((a,b)=>b.at.localeCompare(a.at)))if(!latest.has(f.key))latest.set(f.key,f);
  const profile=settings.find(s=>s.key==="private.partnership.preferences");
  const retained=facts.filter(f=>latest.get(f.key)===f).slice(0,19).map(f=>({...f,certainty:"conversation_derived_unverified"}));
  if(profile)try{const data=JSON.parse(profile.value);retained.unshift({key:"owner_partnership",kind:"preference",text:JSON.stringify(data).slice(0,1200),threadId:"external:owner",messageId:"owner-agreement",at:profile.updatedAt,certainty:"user_stated_external"});}catch{ /* Invalid preferences are not instructions. */ }
  return retained;
}
