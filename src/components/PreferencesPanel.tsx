"use client";
import { FormEvent, useEffect, useState } from "react";
export function PreferencesPanel() {
  const [name, setName] = useState("Professor Heisenberg");
  const [timezone, setTimezone] = useState("Asia/Dubai");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void fetch("/api/settings").then(async response => {
    if (!response.ok) throw Error("Unable to load preferences.");
    const settings = await response.json() as Array<{key:string;value:string}>;
    const saved = settings.find(item => item.key === "ui.professor.name")?.value;
    if (saved) { try { setName(JSON.parse(saved)); } catch { setName(saved); } }
    setTimezone(settings.find(item => item.key === "ui.timezone")?.value || "Asia/Dubai");
  }).catch(() => setStatus("Preferences could not be loaded; existing saved values are unchanged.")); }, []);
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setStatus("");
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone });
      for (const [key, value] of [["ui.professor.name", name], ["ui.timezone", timezone]]) {
        const response = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({key,value}) });
        if (!response.ok) throw Error("Unable to save preferences.");
      }
      setStatus("Saved. Reopen Professor to refresh the display name.");
    } catch { setStatus("Could not save preferences. Check the timezone and retry."); }
    finally { setBusy(false); }
  }
  return <section className="panel record"><h3>Personal preferences</h3><form className="form-stack" onSubmit={save}>
    <label>Assistant display name<input value={name} required maxLength={60} onChange={event => setName(event.target.value)} /></label>
    <label>Timezone<input value={timezone} required maxLength={80} onChange={event => setTimezone(event.target.value)} /></label>
    <button className="button outline" disabled={busy}>Save preferences</button><p role="status">{status}</p></form></section>;
}
