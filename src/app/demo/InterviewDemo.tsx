"use client";
import { useState } from "react";
import { demoState } from "@/application/demo";
import { DemoProfessor } from "@/components/DemoProfessor";
import "./demo.css";

const sample = demoState(new Date("2026-12-10T08:00:00Z"));
const sections = ["Overview", "Goals & tasks", "Memory", "Research"] as const;
type Section = typeof sections[number];
const completed = sample.tasks.filter(t => t.status === "completed").length;
function status(value:string) { return value.replaceAll("_", " "); }

export function InterviewDemo() {
  const [section,setSection] = useState<Section>("Overview");
  const [goalId,setGoalId] = useState(sample.goals[0].id);
  const goal = sample.goals.find(g=>g.id === goalId)!;
  const talk = () => window.dispatchEvent(new Event("heisenberg:professor"));
  return <div className="interview-demo">
    <div className="demo-notice">INTERACTIVE SHOWCASE · FICTIONAL DATA · SCRIPTED CONVERSATION</div>
    <header className="demo-header"><a href="/demo" className="demo-brand">H<span>HEISENBERG</span></a><button className="button outline" onClick={talk}>Meet Professor ↗</button></header>
    <main className="demo-main">
      <section className="demo-hero">
        <span className="eyebrow">A thinking partner. A plan. A next step.</span>
        <h1>Intention,<br/><em>into reality.</em></h1>
        <p>Heisenberg brings goals, tasks, memory and accountability into one conversation—helping you decide what matters and carry it forward.</p>
        <div className="demo-actions"><button className="button primary" onClick={talk}>Talk to Professor ↗</button><button className="button outline" onClick={()=>setSection("Goals & tasks")}>Explore the workspace</button></div>
        <p className="demo-caption">Explore authored sample records and scripted answers. This showcase makes no live AI calls, changes no records and sends no follow-ups.</p>
      </section>
      <nav className="demo-tabs" aria-label="Showcase sections">{sections.map(item=><button key={item} className={section===item?"active":""} aria-current={section===item?"page":undefined} onClick={()=>setSection(item)}>{item}</button>)}</nav>
      {section === "Overview" && <section aria-label="Workspace overview">
        <div className="demo-metrics">{[[sample.goals.length,"Active goals"],[sample.miniGoals.length,"Mini-goals"],[sample.tasks.length,"Tasks"],[`${completed}/${sample.tasks.length}`,"Tasks complete"]].map(([value,label])=><article className="panel" key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
        <div className="demo-grid">
          <article className="panel"><span className="eyebrow">Your next move</span><h2>{sample.goals[0].name}</h2><p>Turn an ambitious idea into milestones, practical tasks and recorded evidence.</p><button className="button outline" onClick={()=>setSection("Goals & tasks")}>See the plan →</button></article>
          <article className="panel"><span className="eyebrow">The Professor approach</span><h2>Continuity, beyond reminders.</h2><p>The vision is to remember commitments, ask what happened, understand obstacles and suggest a better strategy. Your explicit approval controls changes to your records.</p><button className="button outline" onClick={talk}>Hear the introduction →</button></article>
        </div>
      </section>}
      {section === "Goals & tasks" && <section aria-label="Sample goal plan">
        <label className="demo-goal-select">Explore a fictional goal<select value={goalId} onChange={e=>setGoalId(e.target.value)}>{sample.goals.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></label>
        <article className="panel"><span className="eyebrow">{goal.priority} priority · {goal.status}</span><h2>{goal.name}</h2><p>{goal.description}</p>
          {sample.miniGoals.filter(m=>m.goalId===goal.id).map(mini=><section className="demo-milestone" key={mini.id}><h3>{mini.name} <small>{status(mini.status)}</small></h3><ul>{sample.tasks.filter(t=>t.miniGoalId===mini.id).map(task=><li key={task.id}><span aria-hidden="true">{task.status==="completed"?"✓":"○"}</span><div><strong>{task.name}</strong><small>{status(task.status)} · weight {task.weight}</small></div></li>)}</ul></section>)}
        </article><p className="demo-caption">Sample records are read-only. Creating, editing and completing real tasks requires an authenticated account and the appropriate approval.</p>
      </section>}
      {section === "Memory" && <section aria-label="Sample memory"><span className="eyebrow">Context that carries forward</span><h2>Remember what matters.</h2><p>Memory supports continuity across conversations. These examples are fictional.</p><div className="demo-grid">{sample.memories.map(memory=><article className="panel" key={memory.id}><h3>{memory.title}</h3><p>{memory.content}</p><small>{memory.scope} · {memory.strength}</small></article>)}{sample.patterns.map(pattern=><article className="panel" key={pattern.id}><h3>{pattern.title}</h3><p>{pattern.description}</p><small>Hypothesis · open to correction</small></article>)}</div></section>}
      {section === "Research" && <section aria-label="Sample research"><span className="eyebrow">Evidence before assumptions</span><h2>Explore the reasoning.</h2>{sample.researchProjects.map(project=><article className="panel" key={project.id}><h3>{project.title}</h3><p>{project.description}</p><h4>Sample conclusion</h4><p>{project.conclusion}</p><h4>Uncertainty</h4><p>{project.uncertainty}</p></article>)}</section>}
      <footer className="demo-footer"><span>HEISENBERG · A private operating system for your goals.</span><a href="/login">Account sign-in ↗</a></footer>
    </main>
    <DemoProfessor icon={<span aria-hidden="true">H</span>}/>
  </div>;
}
