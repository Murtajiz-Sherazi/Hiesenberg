"use client";
import { FormEvent, useState } from "react";
export function ResearchActions({ id, title, objective, onChanged }: { id: string; title: string; objective?: string; onChanged: () => Promise<void> }) {
  const [finding, setFinding] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function post(path: string, body: unknown) {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json(); if (!response.ok || result.status === "failed") throw new Error(result.error || "Research request failed."); return result;
  }
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setStatus("");
    try {
      if (url) await post(`/api/research/${id}/sources`, { title: finding.slice(0, 120) || title, url });
      else await post(`/api/research/${id}/findings`, { title: finding.slice(0, 100), content: finding, evidenceType: "uncertain" });
      setFinding(""); setUrl(""); setStatus("Evidence saved. Reopen or save a fresh report snapshot to include it."); await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save research."); }
    finally { setBusy(false); }
  }
  async function run() {
    if (busy) return; setBusy(true); setError(""); setStatus("Submitting your reviewed objective to the public-web research worker…");
    try {
      await post("/api/autonomy/jobs", { researchId: id });
      const result = await post("/api/autonomy/tick", { researchId: id });
      setStatus(result.ran ? "Research completed and persisted. Save a fresh report snapshot to include it." : "No eligible work. Failed jobs have bounded retries and a short backoff; check the saved job history.");
      await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Research failed."); setStatus(""); }
    finally { setBusy(false); }
  }
  async function saveReport() {
    setBusy(true); setError("");
    try { await post(`/api/research/${id}/report`, {}); setStatus("Report snapshot saved. Reopen the report to view it."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Report save failed."); }
    finally { setBusy(false); }
  }
  return <details className="record-editor"><summary>Add evidence or run research</summary>
    <form onSubmit={save} className="form-stack"><label>Finding or source description<textarea value={finding} onChange={event => setFinding(event.target.value)} required maxLength={4000} /></label>
      <label>Source URL (optional)<input type="url" value={url} onChange={event => setUrl(event.target.value)} /></label>
      <button className="button outline small" disabled={busy}>Save evidence</button></form>
    <p><strong>Review before sending externally:</strong> {objective || title}</p>
    <p>Running this sends the objective to Gemini with Google Search. Remove private details first. It runs only when requested here.</p>
    <div className="form-actions"><button className="button primary small" disabled={busy} onClick={() => void run()}>Run public-web research</button>
      <button className="button outline small" disabled={busy} onClick={() => void saveReport()}>Save report snapshot</button></div>
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
  </details>;
}
