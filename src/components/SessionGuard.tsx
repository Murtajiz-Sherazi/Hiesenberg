"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
const IDLE_MS=15*60*1000;
export function SessionGuard() {
 const pathname=usePathname();
 const [locked,setLocked]=useState(false),[key,setKey]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const accountId=useRef<string>(undefined);
 const lockedRef=useRef(false), lastActivity=useRef(Date.now()), input=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  if(pathname==="/login" || pathname==="/demo")return;
  let active=true, checking=false;
  const lock=()=>{if(!active||lockedRef.current)return;lockedRef.current=true;setLocked(true);setKey("");};
  const activity=()=>{if(!lockedRef.current)lastActivity.current=Date.now();};
  const check=async()=>{
   if(document.hidden||lockedRef.current||checking)return;
   if(Date.now()-lastActivity.current>=IDLE_MS){lock();void fetch("/api/auth/logout",{method:"POST"}).catch(()=>{});return;}
   checking=true;
   try{const r=await fetch("/api/auth/session",{cache:"no-store",signal:AbortSignal.timeout(10000)});if(r.status===401)lock();else if(r.ok){const data=await r.json();accountId.current=data.accountId;}}catch{/* Offline is not an authentication failure. */}finally{checking=false;}
  };
  const authChange=(event:StorageEvent)=>{if(event.key==="heisenberg:auth"){lock();location.replace("/");}};
  window.addEventListener("storage",authChange);
  const visibility=()=>{if(!document.hidden)void check();};
  const interval=window.setInterval(()=>{if(Date.now()-lastActivity.current>=IDLE_MS)void check();},20000);
  const heartbeat=window.setInterval(()=>void check(),4*60*1000);
  window.addEventListener("heisenberg:locked",lock);
  window.addEventListener("pointerdown",activity,{passive:true});window.addEventListener("keydown",activity);
  document.addEventListener("visibilitychange",visibility);window.addEventListener("online",visibility);
  void check();
  return()=>{active=false;window.removeEventListener("storage",authChange);clearInterval(interval);clearInterval(heartbeat);window.removeEventListener("heisenberg:locked",lock);window.removeEventListener("pointerdown",activity);window.removeEventListener("keydown",activity);document.removeEventListener("visibilitychange",visibility);window.removeEventListener("online",visibility);};
 },[pathname]);
 useEffect(()=>{
  const apps=document.querySelectorAll(".app,.admin-center");
  if(locked && pathname!=="/login" && pathname!=="/demo"){document.body.dataset.locked="true";apps.forEach(app=>app.setAttribute("inert",""));input.current?.focus();}
  else{delete document.body.dataset.locked;apps.forEach(app=>app.removeAttribute("inert"));}
  return()=>{delete document.body.dataset.locked;apps.forEach(app=>app.removeAttribute("inert"));};
 },[locked,pathname]);
 async function unlock(event:FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setError("");const chosen=key;setKey("");
  try{const r=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key:chosen}),signal:AbortSignal.timeout(15000)});if(!r.ok){const d=await r.json();throw Error(d.error||"Verification failed.");}const data=await r.json();try{localStorage.setItem("heisenberg:auth",crypto.randomUUID());}catch{}if(!accountId.current || data.accountId!==accountId.current){location.assign("/");return;}lastActivity.current=Date.now();lockedRef.current=false;setLocked(false);window.dispatchEvent(new CustomEvent("heisenberg:unlocked"));}
  catch(cause){setError(cause instanceof Error?cause.message:"Verification unavailable. Please retry.");}finally{setBusy(false);}
 }
 if(!locked||pathname==="/login"||pathname==="/demo")return null;
 return <div className="session-lock"><section role="dialog" aria-modal="true" aria-labelledby="session-lock-title" className="session-lock-card" onKeyDown={event=>{if(event.key==="Tab"){const controls=event.currentTarget.querySelectorAll<HTMLElement>("input,button");const first=controls[0],last=controls[controls.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}}}>
  <span className="eyebrow">PRIVATE WORKSPACE · LOCKED</span><h2 id="session-lock-title">Welcome back.</h2><p>Your session expired, was inactive, or changed browser/network. Verify your Golden Key to continue. Unsaved drafts stay in this open page.</p>
  <form onSubmit={unlock}><label>Golden Key to unlock<input ref={input} type="password" autoComplete="current-password" value={key} onChange={e=>setKey(e.target.value)} required maxLength={128}/></label><button className="button primary" disabled={busy||!key}>{busy?"Verifying…":"Unlock workspace"}</button>{error&&<p role="alert">{error}</p>}</form>
 </section></div>;
}
