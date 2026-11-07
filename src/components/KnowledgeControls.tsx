"use client";
import { FormEvent, useState } from "react";
import type { AIMemory } from "@/domain/entities";
function memoryMetadata(value: unknown): AIMemory["knowledge"] | undefined {
  if (!value || typeof value!=="object") return;
  const v=value as NonNullable<AIMemory["knowledge"]>;
  if (v.version!==1 || !Number.isSafeInteger(v.revision) || !["episodic","semantic","project","commitment","interaction","outcome"].includes(v.kind) || !["unknown","user_stated","preference","inference","hypothesis"].includes(v.certainty) || !Array.isArray(v.sources) || !Array.isArray(v.history)) return;
  if (v.sources.some(s=>!s||typeof s.kind!=="string") || v.history.some(h=>!h||!Number.isSafeInteger(h.revision)||typeof h.content!=="string"||typeof h.certainty!=="string"||typeof h.supersededAt!=="string")) return;
  return v;
}
export function KnowledgeControls({ id, kind, title, content, onChanged, knowledge:rawKnowledge, neverLearn }: {
  id: string; kind: "memory" | "decision"; title: string; content?: string; onChanged: () => Promise<void>;
  knowledge?: unknown; neverLearn?: unknown;
}) {
  const knowledge=memoryMetadata(rawKnowledge);
  const [name, setName] = useState(title);
  const [text, setText] = useState(content || "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [revision,setRevision]=useState(knowledge?.revision || 1);
  const [memoryKind,setMemoryKind]=useState(knowledge?.kind || "semantic");
  const [certainty,setCertainty]=useState(knowledge?.certainty || "unknown");
  const [excluded,setExcluded]=useState(!!neverLearn);
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setStatus("");
    try {
      const response = await fetch(kind === "memory" ? `/api/memory/${id}` : `/api/decisions/${id}/outcome`, {
        method: kind === "memory" ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kind === "memory" ? {title:name, content:text,expectedRevision:revision,kind:memoryKind,certainty,neverLearn:excluded} : {actualOutcome:text}),
      });
      const result=await response.json();
      if (!response.ok) throw Error(typeof result.error==="string"?result.error:"Unable to save.");
      if (kind==="memory") setRevision(result.knowledge?.revision || revision);
      await onChanged(); setStatus("Saved.");
    } catch(error) { setStatus(`${error instanceof Error?error.message:"Unable to save."} Your draft is preserved.`); }
    finally { setBusy(false); }
  }
  return <details className="record-editor"><summary>{kind === "memory" ? "Correct this memory" : "Record actual outcome"}</summary><form className="form-stack" onSubmit={save}>
    {kind === "memory" && <label>Memory title<input required maxLength={300} value={name} onChange={event => setName(event.target.value)} /></label>}
    <label>{kind === "memory" ? "Memory content" : "Actual outcome"}<textarea required maxLength={4000} value={text} onChange={event => setText(event.target.value)} /></label>
    {kind === "memory" && <>
      <label>Memory type<select aria-label="Memory type" value={memoryKind} onChange={e=>setMemoryKind(e.target.value as typeof memoryKind)}>{["episodic","semantic","project","commitment","interaction","outcome"].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
      <label>What supports this memory?<select aria-label="What supports this memory?" value={certainty} onChange={e=>setCertainty(e.target.value as typeof certainty)}>{["unknown","user_stated","preference","inference","hypothesis"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
      <label><input type="checkbox" checked={excluded} onChange={e=>setExcluded(e.target.checked)} /> Never Learn / exclude from Professor</label>
      <small>Excludes this memory and its known conversation sources. It does not erase original chats. Corrections preserve earlier versions for your review.</small>
      <p>Revision {knowledge?.revision || 1} · Source: {knowledge?.sources[0]?.kind || "unknown (legacy)"}</p>
      {!!knowledge?.sources.length && <details><summary>Source information</summary>{knowledge.sources.map((source,index)=><p key={index}>{source.kind} · recorded {source.observedAt}{source.kind==="conversation"?" · linked to the original conversation message":""}</p>)}</details>}
      {!!knowledge?.history.length && <details><summary>Earlier versions ({knowledge.history.length})</summary>{knowledge.history.map(h=><div key={h.revision}><strong>Revision {h.revision} · superseded {h.supersededAt}</strong><p>{h.content}</p><small>{h.certainty.replaceAll("_"," ")}</small></div>)}</details>}
    </>}
    <button className="button outline small" disabled={busy}>Save</button><p role="status">{status}</p></form></details>;
}
