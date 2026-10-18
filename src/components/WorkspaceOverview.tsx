"use client";
import { useEffect, useMemo, useState } from "react";
type RecordItem = {id:string;name?:string;title?:string;status?:string;weight?:number;pressure?:number;createdAt?:string;[key:string]:unknown};
type Mini = RecordItem & {tasks:RecordItem[]};
type Goal = RecordItem & {miniGoals:Mini[]};
const closed = (item:RecordItem) => ["completed","done","cancelled","skipped","dead"].includes(item.status || "");
export function DigitalClock(){
 const [now,setNow]=useState<Date>();
 useEffect(()=>{setNow(new Date());const timer=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(timer);},[]);
 return <div className="page-date"><span>THE PRESENT MOMENT</span><strong>{now?.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}) || "—"}</strong><time className="digital-clock" suppressHydrationWarning>{now?.toLocaleTimeString("en-GB",{hour12:false}) || "--:--:--"}</time><small>Local time</small></div>;
}
function remaining(goal:Goal){return closed(goal)?0:goal.miniGoals.flatMap(m=>m.tasks).filter(t=>!closed(t)).reduce((sum,t)=>sum+(typeof t.weight==="number" && Number.isFinite(t.weight) && t.weight>0?t.weight:1),0);}
export function PressurePie({title,goals,onSelect}:{title:string;goals:Goal[];onSelect:(id:string)=>void}){
 const colors=["#77364b","#b48a48","#557c79","#9e6b7c","#6a688d","#a46b40"];
 const slices=goals.map(g=>({goal:g,weight:remaining(g),value:remaining(g)*(1+Math.max(0,g.pressure || 0)/100)})).filter(s=>s.value>0);
 const total=slices.reduce((n,s)=>n+s.value,0);let angle=-Math.PI/2;
 return <article className="panel pressure-overview"><span className="eyebrow">WEIGHT OF EXECUTION</span><h2>{title}</h2><p>Slice area = remaining task weight × (1 + pressure / 100). Completed, skipped and cancelled work contributes no load. Hover to lift; select to explore.</p>
 {!total?<p>No weighted work remaining. Create tasks to see the distribution.</p>:<div className="pressure-layout"><svg viewBox="0 0 420 280" className="pressure-pie" role="group" aria-label={title}>{slices.map((s,i)=>{
 const start=angle;const end=angle+=s.value/total*Math.PI*2;const point=(a:number)=>`${210+170*Math.cos(a)},${125+90*Math.sin(a)}`;
 const path=slices.length===1?"M40,125 a170,90 0 1,0 340,0 a170,90 0 1,0 -340,0":`M210,125 L${point(start)} A170,90 0 ${end-start>Math.PI?1:0},1 ${point(end)} Z`;
 const label=`${s.goal.name || s.goal.title}: ${Math.round(s.value/total*100)}% of load, pressure ${Math.round(s.goal.pressure || 0)}, remaining weight ${s.weight}`;
 return <g className="pie-slice" key={s.goal.id} role="button" tabIndex={0} aria-label={label} onClick={()=>onSelect(s.goal.id)} onKeyDown={e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();onSelect(s.goal.id);}}}><title>{label}</title><path d={path} fill={colors[i%colors.length]} transform="translate(0 20)" className="pie-depth"/><path d={path} fill={colors[i%colors.length]} stroke="#fff5e5" strokeWidth="2"/></g>;
 })}</svg><div className="pie-legend">{slices.map((s,i)=><button key={s.goal.id} onClick={()=>onSelect(s.goal.id)}><i style={{background:colors[i%colors.length]}}/><span>{s.goal.name || s.goal.title}<small>{Math.round(s.value/total*100)}% · pressure {Math.round(s.goal.pressure || 0)} · weight {s.weight}</small></span><b>↗</b></button>)}</div></div>}
 </article>;
}
type Entry={id:string;label:string;date:string;goalId?:string;anchor:string;section:"goals"|"research"};
function dateKey(date:Date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;}
export function ActivityCalendar({goals,research,onOpen}:{goals:Goal[];research:RecordItem[];onOpen:(goalId:string|undefined,id:string,section:"goals"|"research")=>void}){
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [selected,setSelected]=useState(()=>dateKey(new Date()));
 const entries=useMemo(()=>{
 const list:Entry[]=[];
 function add(item:RecordItem,kind:string,anchor:string,goalId?:string,section:"goals"|"research"="goals"){
 for(const [field,verb] of [["createdAt","created"],["startedAt","started"],["completedAt","completed"]]){
 const value=item[field];if(typeof value!=="string")continue;const date=new Date(value);if(!Number.isFinite(date.getTime()))continue;
 list.push({id:`${item.id}-${field}`,label:`${kind} ${verb} · ${item.name || item.title || "Untitled"}`,date:dateKey(date),anchor,goalId,section});
 }}
 for(const goal of goals){add(goal,"Goal",`goal-${goal.id}`,goal.id);for(const mini of goal.miniGoals){add(mini,"Milestone",`milestone-${mini.id}`,goal.id);for(const task of mini.tasks)add(task,"Task",`task-${task.id}`,goal.id);}}
 for(const project of research)add(project,"Research",`research-${project.id}`,undefined,"research");return list;
 },[goals,research]);
 const start=new Date(month.getFullYear(),month.getMonth(),1);const offset=(start.getDay()+6)%7;const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const selectedEntries=entries.filter(e=>e.date===selected);
 return <article className="panel activity-calendar"><div className="calendar-heading"><div><span className="eyebrow">YOUR RECORDED JOURNEY</span><h2>Execution calendar</h2><p>Dates follow your local timezone. Stickers reflect saved creation, start and completion timestamps.</p></div><div className="calendar-controls"><button aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>←</button><h3 aria-live="polite">{month.toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</h3><button aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>→</button><button onClick={()=>{setMonth(new Date(new Date().getFullYear(),new Date().getMonth(),1));setSelected(dateKey(new Date()));}}>Today</button></div></div>
 <div className="calendar-grid">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=><strong key={d}>{d}</strong>)}{Array.from({length:offset},(_,i)=><span key={`blank-${i}`} />)}{Array.from({length:count},(_,i)=>{const day=i+1;const key=dateKey(new Date(month.getFullYear(),month.getMonth(),day));const events=entries.filter(e=>e.date===key);return <button key={key} className={`calendar-day ${selected===key?"selected":""} ${key===dateKey(new Date())?"today":""}`} aria-pressed={selected===key} aria-label={`${key}, ${events.length} recorded events`} onClick={()=>setSelected(key)}><b>{day}</b>{events.slice(0,3).map(e=><span className="calendar-sticker" key={e.id}>{e.label}</span>)}{events.length>3&&<small>+{events.length-3} more</small>}</button>;})}</div>
 <div className="calendar-agenda" aria-live="polite"><h3>{selected}</h3>{!selectedEntries.length?<p>No recorded events on this date.</p>:selectedEntries.map(e=><button className="calendar-event" key={e.id} onClick={()=>onOpen(e.goalId,e.anchor,e.section)}>{e.label}<span>Open record ↗</span></button>)}</div></article>;
}
