"use client";
import { useState, type FormEvent } from "react";
import type { Account } from "@/domain/accounts";
import { demoPasswordWarning } from "@/domain/demoAccess";

export function DemoAccess({demo, refresh}:{demo?:Account;refresh:()=>Promise<void>}) {
  const [name,setName]=useState("Heisenberg Demo"), [password,setPassword]=useState(""),
    [accepted,setAccepted]=useState(false), [adminKey,setAdminKey]=useState(""),
    [action,setAction]=useState(""), [confirmation,setConfirmation]=useState<{id:string}>(),
    [busy,setBusy]=useState(false), [error,setError]=useState(""), [message,setMessage]=useState("");
  const warning=demoPasswordWarning(password);
  async function send(body:Record<string,unknown>) {
    const response=await fetch("/api/admin/accounts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok) throw Error(result.error ?? "The request failed. Your entries are preserved; try again.");
    return result;
  }
  async function submit(event:FormEvent) {
    event.preventDefault(); if(busy)return;
    setBusy(true);setError("");setMessage("");
    try {
      if(!demo) {
        const result=await send({phase:"demo_create",display_name:name,chosenKey:password,acceptWeakKey:accepted});
        setMessage(result.message ?? "Demo created. Sign in using the password you chose.");
      } else if(action === "reactivate") {
        await send({phase:"demo_reactivate"});setMessage("Demo reactivated. Its password and data are preserved.");
      } else if(!confirmation) {
        setConfirmation(await send({phase:"prepare",operation:action,target:demo.id,key:adminKey,chosenKey:password,acceptWeakKey:accepted}));
        return;
      } else {
        await send({phase:"execute",confirmationId:confirmation.id,exactTarget:demo.id,key:adminKey});
        setMessage(action === "rotate" ? "Demo password changed and access activated." : "Demo sample data reset. Its password is unchanged.");
      }
      setPassword("");setAdminKey("");setAccepted(false);setConfirmation(undefined);setAction("");
      await refresh();
    } catch(cause) {setError(cause instanceof Error ? cause.message : "Request unavailable. Your entries are preserved.");}
    finally {setBusy(false);}
  }
  function choose(value:string){setAction(value);setConfirmation(undefined);setError("");setPassword("");setAccepted(false);setAdminKey("");}
  return <section className="panel" id="demo-access">
    <h2>Shared demo access</h2>
    <p>One reusable demo with fictional sample data. Permissions and allowances are configured automatically.</p>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {demo && <><p>{demo.display_name} · {demo.status}</p><p><a href="/login">Open demo login</a> — use the existing demo password.</p>
      <button type="button" onClick={()=>{void navigator.clipboard.writeText(new URL("/login",location.origin).href).then(()=>setMessage("Login link copied."),()=>setError("Could not copy. Open the demo login link above."));}}>Copy login link</button>
      {demo.status === "suspended" && <button type="button" onClick={()=>choose("reactivate")}>Reactivate demo</button>}
      <button type="button" onClick={()=>choose("rotate")}>{demo.status === "revoked" ? "Set password and reactivate" : "Change demo password"}</button>
      <button type="button" onClick={()=>choose("reset_demo")}>Reset demo data</button></>}
    {(!demo || action) && <form onSubmit={submit}>
      {!demo && <label>Demo name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>}
      {(!demo || action === "rotate") && !confirmation && <>
        <label>Demo password<input required type="password" autoComplete="new-password" maxLength={128} value={password} onChange={e=>{setPassword(e.target.value);setAccepted(false);}}/></label>
        <p>Use a memorable password. It must differ from other account passwords.</p>
        {password && warning && <><p>{warning}</p><label><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/>I accept this weak password for the demo.</label></>}
      </>}
      {demo && action !== "reactivate" && !confirmation && <label>Admin Golden Key<input required type="password" autoComplete="off" value={adminKey} onChange={e=>setAdminKey(e.target.value)}/></label>}
      {demo && action === "reactivate" && <p>Restore demo access using its existing password and data.</p>}
      {confirmation && <p>{action === "rotate" ? "Confirm replacing the demo password and signing out existing demo sessions?" : "Confirm replacing this demo’s data with fresh sample data? Its password stays the same."}</p>}
      <button disabled={busy} type="submit">{busy ? "Working…" : !demo ? "Create demo" : confirmation ? "Confirm change" : action === "reactivate" ? "Restore access" : "Review change"}</button>
      {demo && <button disabled={busy} type="button" onClick={()=>choose("")}>Cancel</button>}
    </form>}
    {!demo && message && <p><a href="/login">Open demo login</a></p>}
  </section>;
}
