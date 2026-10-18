"use client";
import { FormEvent, useState } from "react";
export function KnowledgeControls({ id, kind, title, content, onChanged }: {
  id: string; kind: "memory" | "decision"; title: string; content?: string; onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState(title);
  const [text, setText] = useState(content || "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setStatus("");
    try {
      const response = await fetch(kind === "memory" ? `/api/memory/${id}` : `/api/decisions/${id}/outcome`, {
        method: kind === "memory" ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kind === "memory" ? {title:name, content:text} : {actualOutcome:text}),
      });
      if (!response.ok) throw Error("Unable to save."); await onChanged(); setStatus("Saved.");
    } catch { setStatus("Unable to save. Your draft is preserved."); }
    finally { setBusy(false); }
  }
  return <details className="record-editor"><summary>{kind === "memory" ? "Correct this memory" : "Record actual outcome"}</summary><form className="form-stack" onSubmit={save}>
    {kind === "memory" && <label>Memory title<input required maxLength={300} value={name} onChange={event => setName(event.target.value)} /></label>}
    <label>{kind === "memory" ? "Memory content" : "Actual outcome"}<textarea required maxLength={4000} value={text} onChange={event => setText(event.target.value)} /></label>
    <button className="button outline small" disabled={busy}>Save</button><p role="status">{status}</p></form></details>;
}
