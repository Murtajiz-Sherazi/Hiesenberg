"use client";
import { useAccount } from "@/components/AccountIdentity";
import { FormEvent, useEffect, useState } from "react";
import type { getInsights, saveMonthlyReport } from "@/application/insights";
import type { Notification, AuditEvent } from "@/domain/entities";
type Insights = Awaited<ReturnType<typeof getInsights>>;
type Report = Awaited<ReturnType<typeof saveMonthlyReport>>;
async function read<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...(body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load workspace."); return data;
}
export function IntelligenceWorkspace({ view }: { view: "reality" | "reports" | "notifications" | "tasks" | "activity" }) {
  const account=useAccount();
  const [insights, setInsights] = useState<Insights>();
  const [reports, setReports] = useState<Report[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activity, setActivity] = useState<AuditEvent[]>([]);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true); setError("");
    try {
      if (view === "reality" || view === "tasks") setInsights(await read<Insights>("/api/insights"));
      if (view === "reports") setReports(await read<Report[]>("/api/reports"));
      if (view === "activity") setActivity(await read<AuditEvent[]>("/api/security/audit"));
      if (view === "notifications") { if(account && account.account_type!=="DEMO") await read("/api/check-in", {}); setNotifications(await read<Notification[]>("/api/notifications")); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace unavailable."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [view, account?.account_type]);
  async function generate(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await read("/api/reports", { period }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Report could not be saved."); }
    finally { setBusy(false); }
  }
  return <section className="intelligence-workspace"><div className="section-heading"><div><span className="eyebrow">EVIDENCE BEFORE INTERPRETATION</span>
    <h2>{view === "reality" ? "Reality Check" : view === "reports" ? "Monthly reports" : view === "tasks" ? "Task ledger" : view === "activity" ? "Activity history" : "Notifications"}</h2></div>
    <button className="button outline" disabled={busy} onClick={() => void load()}>Refresh</button></div>
    {error && <p className="notice error" role="alert">{error}</p>}{busy && <p role="status">Retrieving recorded evidence…</p>}
    {view === "reality" && insights && <><div className="metric-grid">
      <article className="panel metric-card"><span>Active weighted progress</span><strong>{insights.overallProgress}%</strong></article>
      <article className="panel metric-card"><span>Priority-weighted pressure</span><strong>{insights.overallPressure}</strong></article>
      <article className="panel metric-card"><span>Overdue active tasks</span><strong>{insights.facts.overdue}</strong></article></div>
      <p>{insights.caveat}</p><p>{insights.baseline.label}</p><h3>What the records show</h3>
      {insights.details.map(item => <article className="panel record" key={item.goal.id}><span className="eyebrow">FACT · {item.goal.status}</span><h3>{item.goal.name}</h3>
        <p>{item.progress.completedTaskCount} of {item.progress.taskCount} required tasks complete · {item.progress.progressPercent}% · pressure {item.accountability.pressure}</p>
        <ul>{item.accountability.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
        <p><strong>Next recorded action:</strong> {item.tasks.find(task => task.status === "in_progress")?.name || item.tasks.find(task => task.status === "not_started")?.name || "No executable task recorded."}</p></article>)}
      <h3>Don’t lie to yourself</h3><p>HYPOTHESIS: If overdue or blocked work keeps increasing while plans grow, execution may need attention. UNKNOWN: whether rest, illness, changed priorities or unrecorded work explain it. Discuss the evidence with Professor before drawing conclusions.</p>
    </>}
    {view === "tasks" && insights && <div className="record-stack">{insights.tasks.map(task => <article className="panel record" key={task.id}><span className="eyebrow">{task.status.replaceAll("_", " ")}</span>
      <h3>{task.name}</h3><p>{task.description}</p><small>Weight {task.weight} · {task.deadline ? new Date(task.deadline).toLocaleDateString() : "No deadline"}</small></article>)}</div>}
    {view === "reports" && <><form className="inline-form" onSubmit={generate}><label>Report month<input type="month" required value={period} onChange={event => setPeriod(event.target.value)} /></label>
      <button disabled={busy} className="button primary">Save report snapshot</button></form>
      {!reports.length && !busy && <p>No saved reports yet. Generate one from recorded data.</p>}
      {reports.map(report => <article className="panel record" id={`report-${report.period}`} key={report.period}><h3>{report.period}</h3><small>Saved {new Date(report.savedAt).toLocaleString()}</small>
        <p>{report.completedTasks.length} completed tasks · {report.research.length} completed research projects · {report.decisions.length} recorded decisions</p>
        <h4>Completed work</h4><ul>{report.completedTasks.map(task => <li key={task.id}>{task.name}</li>)}</ul>
        <h4>Progress at generation</h4><ul>{report.progressSnapshot.map((goal, index) => <li key={index}>{goal.name}: {goal.progress}%</li>)}</ul>
        <h4>Next priorities</h4><ul>{report.nextPriorities.map((goal, index) => <li key={index}>{goal.name}: {goal.reasons.join(" ")}</li>)}</ul>
        <p><small>{report.limitations}</small></p></article>)}</>}
    {view === "notifications" && <><p>One consolidated daily check-in is created when you open this view. Notifications are in-app; delivery while the browser is closed is not configured.</p>
      {notifications.slice().reverse().map(item => <article className="panel record" key={item.id}><span className="eyebrow">{item.channel} · {item.priority}</span><h3>{item.title}</h3><p>{item.message}</p><time>{new Date(item.createdAt).toLocaleString()}</time></article>)}</>}
    {view === "activity" && <div className="record-stack">{activity.slice(-100).reverse().map(item => <article className="panel record" key={item.id}><span className="eyebrow">{item.actor || "application"} · {item.result || "recorded"}</span>
      <h3>{item.type.replaceAll("_", " ")}</h3><p>{item.objectType || "Record"} {item.objectId || ""}</p><time>{new Date(item.createdAt).toLocaleString()}</time></article>)}</div>}
  </section>;
}
