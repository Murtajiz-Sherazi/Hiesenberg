"use client";
import { useState } from "react";
export function GoalControls({ id, status }: { id: string; status?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function propose(action: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        type: "meaningful_change", title: `Owner request: ${action.replaceAll("_", " ")}`, description: "Review and verify this goal lifecycle change in Professor’s Approvals panel.",
        proposedChange: JSON.stringify({ action, args: { goalId: id } }), affectedObjects: [id], reversible: true,
      }) });
      if (!response.ok) throw Error("Unable to request authorization.");
      setMessage("Pending authorization. Open Professor → Approvals to review and enter your Golden Key.");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Request failed."); }
    finally { setBusy(false); }
  }
  return <div className="goal-controls"><small>Status: {status || "active"}</small><div className="form-actions">
    {status === "active" && <><button className="button outline small" disabled={busy} onClick={() => void propose("put_goal_on_hold")}>Request pause</button>
      <button className="button outline small" disabled={busy} onClick={() => void propose("complete_goal")}>Request completion</button></>}
    {status === "on_hold" && <button className="button outline small" disabled={busy} onClick={() => void propose("resume_goal")}>Request resume</button>}
    {status === "completed" && <button className="button outline small" disabled={busy} onClick={() => void propose("reopen_goal")}>Request reopen</button>}
    </div>{message && <p role="status">{message}</p>}</div>;
}
