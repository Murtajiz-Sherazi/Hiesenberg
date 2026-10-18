"use client";
import { FormEvent, useState } from "react";
import { ideaLifecycle } from "@/domain/ideaLifecycle";
import type { Idea } from "@/domain/entities";
export function IdeaCapture({ onChanged }: { onChanged: () => Promise<void> }) {
  const [text, setText] = useState(""); const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true);
    try { const response = await fetch("/api/ideas", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:text.slice(0,120),description:text})});
      if (!response.ok) throw Error(); setText(""); setStatus("Idea saved."); await onChanged();
    } catch { setStatus("Unable to save. Your draft is preserved."); } finally { setBusy(false); }
  }
  return <form className="panel form-stack" onSubmit={save}><label>Capture an idea<textarea value={text} onChange={event => setText(event.target.value)} required maxLength={4000} /></label>
    <button disabled={busy || !text.trim()} className="button primary">Save idea</button><p role="status">{status}</p></form>;
}
export function IdeaControls({ idea, onChanged }: { idea: Pick<Idea,"id"|"createdAt"|"updatedAt"|"convertedGoalId"> & {status: string}; onChanged: () => Promise<void> }) {
  const [action, setAction] = useState(""); const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  const lifecycle = ideaLifecycle(idea);
  async function post(path: string, body: unknown) {
    setBusy(true); setStatus("");
    try { const response = await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if (!response.ok) throw Error((await response.json()).error || "Unable to update idea."); await onChanged(); setStatus("Saved.");
    } catch (cause) { setStatus(cause instanceof Error ? cause.message : "Unable to update idea."); } finally { setBusy(false); }
  }
  return <div><p><strong>{lifecycle.stage}:</strong> {lifecycle.recommendation}</p>
    <div className="form-actions"><button className="button outline small" disabled={busy} onClick={() => void post(`/api/ideas/${idea.id}/status`,{status:"on_hold"})}>On hold</button>
      <button className="button outline small" disabled={busy} onClick={() => void post(`/api/ideas/${idea.id}/status`,{status:"archived"})}>Archive</button>
      <button className="button outline small" disabled={busy} onClick={() => void post(`/api/ideas/${idea.id}/status`,{status:"new"})}>Restart</button></div>
    {!idea.convertedGoalId && <form className="form-stack" onSubmit={event => {event.preventDefault();void post(`/api/ideas/${idea.id}/convert`,{firstAction:action});}}>
      <label>First action within 24 hours<input value={action} required maxLength={300} onChange={event => setAction(event.target.value)} /></label>
      <button className="button outline small" disabled={busy || !action.trim()}>Convert to goal</button></form>}
    <p role="status">{status}</p></div>;
}
