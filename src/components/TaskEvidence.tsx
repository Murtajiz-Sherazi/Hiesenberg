"use client";
import { FormEvent, useState } from "react";
import type { Proof } from "@/domain/entities";
export function TaskEvidence({ taskId }: { taskId: string }) {
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const path = `/api/tasks/${encodeURIComponent(taskId)}/proof`;
  async function load() {
    try { const response = await fetch(path); if (!response.ok) throw Error("Unable to load evidence."); setProofs(await response.json()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load evidence."); }
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "text", content: text }) });
      if (!response.ok) throw Error("Unable to save evidence."); setText(""); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save evidence."); }
    finally { setBusy(false); }
  }
  return <details className="record-editor" onToggle={event => { if (event.currentTarget.open) void load(); }}><summary>Evidence & notes</summary>
    {proofs.map(proof => <div key={proof.id}><p>{proof.content || proof.description}</p><small>{proof.verificationStatus} · {new Date(proof.createdAt).toLocaleString()}</small></div>)}
    <form className="form-stack" onSubmit={save}><label>Completion evidence<textarea required maxLength={4000} value={text} onChange={event => setText(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}<button disabled={busy || !text.trim()} className="button outline small">Save evidence</button></form>
    <small>Saved evidence is pending review; it does not imply AI verification.</small></details>;
}
