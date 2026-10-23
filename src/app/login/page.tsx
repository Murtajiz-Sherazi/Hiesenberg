"use client";
import { useState } from "react";
export default function Login() {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      if (!r.ok) {
        setError("Golden Key not accepted");
        return;
      }
      try{localStorage.setItem("heisenberg:auth",crypto.randomUUID());}catch{}
      location.replace("/");
    } catch {
      setError("Connection failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-stage">
      <div className="login-statement">
        <span className="eyebrow">
          Professor Heisenberg / Private intelligence
        </span>
        <h1>
          A space for
          <br />
          <em>what matters.</em>
        </h1>
        <p>
          Your ambitions. Your evidence. Your next meaningful move. Welcome to
          your personal operating environment.
        </p>
      </div>
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow">Private account access</span>
        <h2>Welcome back.</h2>
        <label htmlFor="key">Golden Key</label>
        <input
          id="key"
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          required
        />
        <button className="button primary" disabled={busy}>
          {busy ? "Authorizing…" : "Enter your workspace ↗"}
        </button>
        {error && <p role="alert">{error}</p>}
        <small>
          A private environment. Your existing secure session and records are
          preserved.
        </small>
      </form>
    </main>
  );
}
