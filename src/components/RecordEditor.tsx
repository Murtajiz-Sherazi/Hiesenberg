"use client";
import { FormEvent, useState } from "react";
export function RecordEditor({ path, name, description, deadline, weight, onChanged }: {
  path: string; name: string; description?: string; deadline?: string; weight?: number; onChanged: () => Promise<void>;
}) {
  const [title, setTitle] = useState(name);
  const [notes, setNotes] = useState(description || "");
  const [date, setDate] = useState(deadline?.slice(0, 10) || "");
  const [size, setSize] = useState(weight ?? 10);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(path, { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: title, description: notes, ...(weight !== undefined ? { weight: size, deadline: date ? new Date(date).toISOString() : "" } : { targetDate: date ? new Date(date).toISOString() : "" }) }) });
      if (!response.ok) throw new Error((await response.json()).error || "Unable to save changes.");
      await onChanged();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Update failed."); }
    finally { setBusy(false); }
  }
  return <details className="record-editor"><summary>Edit details</summary><form onSubmit={save} className="form-stack">
    <label>Name<input required maxLength={300} value={title} onChange={event => setTitle(event.target.value)} /></label>
    <label>Description<textarea maxLength={4000} value={notes} onChange={event => setNotes(event.target.value)} /></label>
    <label>Deadline<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
    {weight !== undefined && <label>Weight<input type="number" min={1} required value={size} onChange={event => setSize(event.target.valueAsNumber)} /></label>}
    {error && <p role="alert">{error}</p>}<button className="button outline small" disabled={busy}>Save changes</button></form></details>;
}
