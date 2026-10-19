"use client";
import { FormEvent, useRef, useState } from "react";
export function QuickCapture({ onSaved }: { onSaved: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [type, setType] = useState("thought");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title: text.trim(),
          content: text.trim(),
          source: "command_center",
        }),
      });
      if (!response.ok)
        throw Error(
          `Capture could not be saved (HTTP ${response.status}). Your text is preserved.`,
        );
      setText("");
      setMessage("Captured in your inbox.");
      await onSaved();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Connection interrupted. Your text is preserved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="capture-trigger"
        aria-label="Quick capture"
        onClick={() => {
          setMessage("");
          dialog.current?.showModal();
        }}
      >
        + <span>Capture</span>
      </button>
      <dialog className="chapter-menu capture-dialog" ref={dialog}>
        <div className="modal-heading">
          <div>
            <span className="eyebrow">Capture now. Organize later.</span>
            <h2>Catch the thought.</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close quick capture"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <form onSubmit={save} className="form-stack">
          <label>
            Your thought
            <textarea
              autoFocus
              required
              maxLength={4000}
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Give it a place to land…"
            />
          </label>
          <label>
            Capture as
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {["thought", "idea", "task", "note"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <button className="button primary" disabled={busy || !text.trim()}>
            {busy ? "Saving…" : "Save to inbox ↗"}
          </button>
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
        </form>
      </dialog>
    </>
  );
}
