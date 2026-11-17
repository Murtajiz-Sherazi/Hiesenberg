"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useAccount } from "@/components/AccountIdentity";
import { DEFAULT_ACCOUNTABILITY, type AccountabilitySettings } from "@/omnipresence/policy";
type Status = { ready: boolean; accountabilityReady: boolean; settings: AccountabilitySettings; telegram: { linked: boolean; threadId?: string }; conversations: { id: string; title: string }[]; deliveries: { id: string; status: string }[] };
export function TelegramLink() {
  const account = useAccount();
  const [status, setStatus] = useState<Status>();
  const [thread, setThread] = useState("new"), [key, setKey] = useState("");
  const [message, setMessage] = useState(""), [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<AccountabilitySettings>(DEFAULT_ACCOUNTABILITY);
  async function refresh() {
    try {
      const response = await fetch("/api/admin/telegram", { cache: "no-store" });
      if (!response.ok) throw Error();
      const next = await response.json(); setStatus(next); setSettings(next.settings ?? DEFAULT_ACCOUNTABILITY);
    } catch { setMessage("Telegram status is temporarily unavailable."); }
  }
  useEffect(() => { if (account?.account_type === "ADMIN") void refresh(); }, [account?.account_type]);
  if (account?.account_type !== "ADMIN" || account.id !== "owner") return null;
  async function act(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setUrl("");
    const operation = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || "link";
    try {
      const response = await fetch("/api/admin/telegram", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation, threadId: thread, key, ...(operation === "accountability" ? { settings } : {}) }) });
      setKey("");
      const data = await response.json();
      if (!response.ok) throw Error(typeof data.error === "string" ? data.error : "Could not link Telegram.");
      if (data.url) { setUrl(data.url); setMessage("Open Telegram and press Start within 10 minutes. This link is private and works once."); }
      else setMessage(operation === "accountability" ? "Follow-up settings saved." : "Telegram disconnected. New messages and deliveries are disabled.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Telegram unavailable."); }
    finally { setKey(""); setBusy(false); }
  }
  return <section className="panel telegram-connection" aria-label="Telegram connection">
    <h3>Professor on Telegram</h3>
    <p>{status?.telegram.linked ? "Linked to one conversation." : "Connect one conversation to your private Telegram chat."} New messages are shared with Telegram and the configured AI provider. Existing history stays in Heisenberg.</p>
    <p>Approve exact ordinary proposals by replying “yes, save it” in the linked conversation. Deletion and sensitive changes require website verification. Never send your Golden Key to the bot.</p>
    <form className="telegram-form" onSubmit={act}>
      <label>Conversation <select value={thread} onChange={e => setThread(e.target.value)} disabled={busy}>
        <option value="new">Create a Telegram conversation</option>
        {status?.conversations.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select></label>
      <fieldset className="followup-settings" disabled={busy}><legend>Contextual follow-ups</legend>
        <p>Professor follows specific commitments and goals, adapts his tone, and asks about blockers. He may follow up after two hours for urgent matters or four hours otherwise, with at most two unanswered follow-ups. He proposes changes; you decide.</p>
        <label className="followup-toggle"><input type="checkbox" checked={settings.enabled} disabled={!status?.accountabilityReady} onChange={e => setSettings({ ...settings, enabled: e.target.checked })} /> Enable proactive conversations</label>
        {!status?.accountabilityReady && <p>Follow-ups await deployment activation.</p>}
        <label>Timezone <input value={settings.timezone} onChange={e => setSettings({ ...settings, timezone: e.target.value })} /></label>
        <label>Manner <select value={settings.intensity} onChange={e => setSettings({ ...settings, intensity: e.target.value as AccountabilitySettings["intensity"] })}><option value="gentle">Gentle</option><option value="balanced">Adaptive</option><option value="relentless">Demanding, respectful</option></select></label>
        <label>Work window begins <input type="time" value={settings.workStart} onChange={e => setSettings({ ...settings, workStart: e.target.value })} /></label>
        <label>Work window ends <input type="time" value={settings.workEnd} onChange={e => setSettings({ ...settings, workEnd: e.target.value })} /></label>
        <label>Quiet hours begin <input type="time" value={settings.quietStart} onChange={e => setSettings({ ...settings, quietStart: e.target.value })} /></label>
        <label>Quiet hours end <input type="time" value={settings.quietEnd} onChange={e => setSettings({ ...settings, quietEnd: e.target.value })} /></label>
        <label>Maximum proactive messages per day <input type="number" min={0} max={12} value={settings.dailyCap} onChange={e => setSettings({ ...settings, dailyCap: Number(e.target.value) })} /></label>
        <label>Minimum spacing in minutes <input type="number" min={30} max={1440} value={settings.intervalMinutes} onChange={e => setSettings({ ...settings, intervalMinutes: Number(e.target.value) })} /></label>
        <div className="followup-days"><span>Days off</span>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day, index) => <label key={day}><input type="checkbox" checked={settings.daysOff.includes(index)} onChange={e => setSettings({ ...settings, daysOff: e.target.checked ? [...settings.daysOff, index] : settings.daysOff.filter(d => d !== index) })} />{day}</label>)}</div>
        <p>Telegram commands: /snooze pauses for two hours; /pause stops follow-ups; /resume resumes them. Reply normally to continue the conversation.</p>
        <button className="button outline" type="submit" value="accountability" disabled={!status?.ready}>Save follow-up settings</button>
      </fieldset>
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
