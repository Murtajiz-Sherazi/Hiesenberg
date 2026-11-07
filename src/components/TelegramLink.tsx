"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useAccount } from "@/components/AccountIdentity";
type Status = { ready: boolean; telegram: { linked: boolean; threadId?: string }; conversations: { id: string; title: string }[]; deliveries: { id: string; status: string }[] };
export function TelegramLink() {
  const account = useAccount();
  const [status, setStatus] = useState<Status>();
  const [thread, setThread] = useState("new"), [key, setKey] = useState("");
  const [message, setMessage] = useState(""), [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      const response = await fetch("/api/admin/telegram", { cache: "no-store" });
      if (!response.ok) throw Error();
      setStatus(await response.json());
    } catch { setMessage("Telegram status is temporarily unavailable."); }
  }
  useEffect(() => { if (account?.account_type === "ADMIN") void refresh(); }, [account?.account_type]);
  if (account?.account_type !== "ADMIN" || account.id !== "owner") return null;
  async function act(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setUrl("");
    const operation = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || "link";
    try {
      const response = await fetch("/api/admin/telegram", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation, threadId: thread, key }) });
      setKey("");
      const data = await response.json();
      if (!response.ok) throw Error(typeof data.error === "string" ? data.error : "Could not link Telegram.");
      if (data.url) { setUrl(data.url); setMessage("Open Telegram and press Start within 10 minutes. This link is private and works once."); }
      else setMessage("Telegram disconnected. New messages and deliveries are disabled.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Telegram unavailable."); }
    finally { setKey(""); setBusy(false); }
  }
  return <section className="panel" aria-label="Telegram connection">
    <h3>Professor on Telegram</h3>
    <p>{status?.telegram.linked ? "Linked to one conversation." : "Connect one conversation to your private Telegram chat."} New messages are shared with Telegram and the configured AI provider. Existing history stays in Heisenberg.</p>
    <p>Golden Key verification stays here. Never send your key to the bot. Destructive actions still require approval in Heisenberg.</p>
    <form onSubmit={act}>
      <label>Conversation <select value={thread} onChange={e => setThread(e.target.value)} disabled={busy}>
        <option value="new">Create a Telegram conversation</option>
        {status?.conversations.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select></label>
      <label>Verify your Golden Key <input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} maxLength={128} required disabled={busy} /></label>
      <button className="button" type="submit" value="link" disabled={busy || !status?.ready}>{busy ? "Verifying…" : "Create private linking code"}</button>
      {status?.telegram.linked && <button className="button outline" type="submit" value="unlink" disabled={busy || !status.ready}>Disconnect Telegram</button>}
    </form>
    {url && <div>
      <p><a className="button" href={url} target="_blank" rel="noreferrer">Open Telegram and link</a></p>
      <p>If Telegram opens without linking, copy the complete command below and paste it into your private chat with the bot.</p>
      <button className="button outline" type="button" onClick={async () => {
        try {
          const code = new URL(url).searchParams.get("start");
          if (!code || !/^HB_[a-f0-9]{48}$/.test(code)) throw Error();
          await navigator.clipboard.writeText(`/start ${code}`);
          setMessage("Copied. Paste the full command into @HEISENBERG77_BOT within 10 minutes. This is a one-use linking code, not your Golden Key.");
        } catch { setMessage("Clipboard access was unavailable. Select and copy the complete command in the field below."); }
      }}>Copy Telegram linking command</button>
      <label>One-use Telegram command <input readOnly aria-label="One-use Telegram command" value={`/start ${new URL(url).searchParams.get("start") || ""}`} onFocus={event => event.currentTarget.select()} /></label>
    </div>}
    <p role="status">{message}</p>
    {status && !status.ready && <p>Telegram transport is not enabled yet.</p>}
    {status?.deliveries.some(d => d.status === "uncertain" || d.status === "dead") && <p>Some deliveries need review. They are not automatically resent if Telegram delivery is uncertain.</p>}
    <button className="button outline" onClick={() => void refresh()} disabled={busy}>Refresh connection status</button>
  </section>;
}
