"use client";
import { PatternExplorer } from "@/components/spatial/PatternExplorer";
import { QuickCapture } from "@/components/spatial/QuickCapture";
import { Arrival } from "@/components/spatial/Arrival";
import {
  SpatialProvider,
  MotionSettings,
  ChapterMenu,
  SpatialChoreography,
} from "@/components/spatial/SpatialShell";
import type { ProfessorState } from "@/components/spatial/ProfessorScene";
import {
  ActivityCalendar,
  DigitalClock,
  PressurePie,
} from "@/components/WorkspaceOverview";
import { ProfessorWorkspace } from "@/components/ProfessorWorkspace";
import { IntelligenceWorkspace } from "@/components/IntelligenceWorkspace";
import { RecordEditor } from "@/components/RecordEditor";
import { TaskEvidence } from "@/components/TaskEvidence";
import { ResearchActions } from "@/components/ResearchActions";
import { GoalControls } from "@/components/GoalControls";
import { PreferencesPanel } from "@/components/PreferencesPanel";
import { KnowledgeControls } from "@/components/KnowledgeControls";
import { IdeaCapture, IdeaControls } from "@/components/IdeaWorkspace";

import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";

type View =
  | "calendar"
  | "activity"
  | "reality"
  | "notifications"
  | "tasks"
  | "command"
  | "goals"
  | "inbox"
  | "ideas"
  | "research"
  | "decisions"
  | "patterns"
  | "memory"
  | "reports"
  | "settings";

type RecordData = {
  id: string;
  type?: string;
  name?: string;
  title?: string;
  description?: string;
  content?: string;
  why?: string;
  status?: string;
  priority?: string;
  targetDate?: string;
  deadline?: string;
  createdAt?: string;
  weight?: number;
  pressure?: number;
  health?: string;
  reasons?: string[];
  conclusion?: string;
  uncertainty?: string;
  selectedOption?: string;
  reasoning?: string;
  [key: string]: unknown;
};

type GoalData = RecordData & {
  miniGoals: Array<RecordData & { tasks: RecordData[] }>;
  progress: number;
  pressure: number;
};

type Message = {
  role: "user" | "assistant";
  content: string;
};

type AIState = ProfessorState;

const NAV: Array<{ id: View; label: string }> = [
  { id: "command", label: "Command Center" },
  { id: "reality", label: "Reality Check" },
  { id: "goals", label: "Goals" },
  { id: "calendar", label: "Calendar" },
  { id: "tasks", label: "Tasks" },
  { id: "inbox", label: "Inbox" },
  { id: "ideas", label: "Ideas" },
  { id: "research", label: "R&D" },
  { id: "decisions", label: "Decisions" },
  { id: "patterns", label: "Patterns" },
  { id: "reports", label: "Reports" },
  { id: "memory", label: "Memory" },
  { id: "notifications", label: "Notifications" },
  { id: "activity", label: "Activity" },
  { id: "settings", label: "Settings" },
];

function displayDate(value?: string) {
  if (!value) return "No deadline";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function numeric(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

async function getJSON<T>(path: string, _fallback: T): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (response.status === 401) {
    window.location.assign("/login");
    throw new Error("Your session has expired.");
  }
  if (!response.ok)
    throw new Error(
      `Unable to load data (HTTP ${response.status}). Previously loaded data is preserved.`,
    );
  return (await response.json()) as T;
}
async function postJSON(path: string, payload?: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Request failed (${response.status}): ${detail.slice(0, 150)}`,
    );
  }

  return response;
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const seconds = now ? now.getSeconds() + now.getMilliseconds() / 1000 : 0;
  const minutes = now ? now.getMinutes() + seconds / 60 : 0;
  const hours = now ? (now.getHours() % 12) + minutes / 60 : 0;

  return (
    <div className="ambient-clock" aria-hidden="true">
      <div className="clock-inner">
        {Array.from({ length: 60 }, (_, index) => (
          <span
            key={index}
            className={index % 5 === 0 ? "clock-mark major" : "clock-mark"}
            style={{
              transform: `rotate(${index * 6}deg)`,
            }}
          />
        ))}
        <span
          className="clock-hand hour"
          style={{
            transform: `rotate(${hours * 30}deg)`,
          }}
        />
        <span
          className="clock-hand minute"
          style={{
            transform: `rotate(${minutes * 6}deg)`,
          }}
        />
        <span
          className="clock-hand second"
          style={{
            transform: `rotate(${seconds * 6}deg)`,
          }}
        />
        <span className="clock-pin" />
      </div>
    </div>
  );
}

function Atom({ state = "online" }: { state?: AIState }) {
  return (
    <span className={`heisenberg-atom atom-${state}`} aria-hidden="true">
      <span className="orbit orbit-one">
        <i className="electron" />
      </span>
      <span className="orbit orbit-two">
        <i className="electron" />
      </span>
      <span className="orbit orbit-three">
        <i className="electron" />
      </span>
      <span className="atom-core" />
    </span>
  );
}

function ProgressRing({ value, size = 120 }: { value: number; size?: number }) {
  const safe = Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div
      className="progress-ring"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(
          #b99150 ${safe}%,
          rgba(185,145,80,.15) ${safe}% 100%
        )`,
      }}
    >
      <div className="progress-ring-inner">
        <strong>{safe}%</strong>
        <small>Complete</small>
      </div>
    </div>
  );
}

function Panel({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`panel ${className}`}>
      {children}
    </section>
  );
}

function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function Empty({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state">
      <span className="empty-symbol">✦</span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

function Composer({
  title,
  onClose,
  onSubmit,
  children,
  busy,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  busy: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLInputElement>("input,textarea")?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== "Tab") return;
      const controls = Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,textarea,[tabindex="0"]',
        ) || [],
      );
      const first = controls[0],
        last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, []);
  return (
    <div className="modal-backdrop">
      <div
        className="modal-card"
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-heading">
          <div>
            <span className="eyebrow">New entry</span>
            <h2>{title}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <form onSubmit={onSubmit} className="form-stack">
          {children}
          <div className="form-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? "Saving..." : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Home() {
  const [view, setView] = useState<View>("command");
  const [memorySearch, setMemorySearch] = useState("");
  const [goalFilter, setGoalFilter] = useState("");
  const [goalSort, setGoalSort] = useState("pressure");
  const [goals, setGoals] = useState<GoalData[]>([]);
  const [inbox, setInbox] = useState<RecordData[]>([]);
  const [ideas, setIdeas] = useState<RecordData[]>([]);
  const [research, setResearch] = useState<RecordData[]>([]);
  const [decisions, setDecisions] = useState<RecordData[]>([]);
  const [patterns, setPatterns] = useState<RecordData[]>([]);
  const [memories, setMemories] = useState<RecordData[]>([]);
  const [selectedGoal, setSelectedGoal] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [reportError, setReportError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<
    "goal" | "mini" | "task" | "research" | "decision" | null
  >(null);
  const [taskParent, setTaskParent] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [deadline, setDeadline] = useState("");
  const [weight, setWeight] = useState("10");
  const [capture, setCapture] = useState("");
  const [captureType, setCaptureType] = useState("thought");
  const [aiState, setAIState] = useState<AIState>("standby");
  useEffect(() => {
    const offline = () => setAIState("offline");
    const online = () => setAIState("standby");
    if (!navigator.onLine) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);

  const requestVersion = useRef(0);
  const [summary, setSummary] = useState({ progress: 0, pressure: 0 });
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError("");

    try {
      const data = await getJSON<{
        goals: GoalData[];
        inbox: RecordData[];
        ideas: RecordData[];
        research: RecordData[];
        decisions: RecordData[];
        patterns: RecordData[];
        memories: RecordData[];
        overallProgress: number;
        overallPressure: number;
      }>("/api/dashboard", {} as never);
      if (version !== requestVersion.current) return;
      setGoals(data.goals);
      setInbox(data.inbox);
      setIdeas(data.ideas);
      setResearch(data.research);
      setDecisions(data.decisions);
      setPatterns(data.patterns);
      setMemories(data.memories);
      setSummary({
        progress: data.overallProgress,
        pressure: data.overallPressure,
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load Heisenberg.",
      );
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeGoal = goals.find((goal) => goal.id === selectedGoal);

  const allTasks = useMemo(
    () =>
      goals.flatMap((goal) =>
        goal.miniGoals.flatMap((mini) =>
          mini.tasks.map((task) => ({
            ...task,
            goalName: goal.name,
            goalId: goal.id,
          })),
        ),
      ),
    [goals],
  );

  const openTasks = allTasks.filter(
    (task) =>
      !["completed", "done", "cancelled", "skipped"].includes(
        String(task.status || "").toLowerCase(),
      ),
  );

  const averageProgress = summary.progress;
  const averagePressure = summary.pressure;

  const scrollIntent = useRef(0);
  const [visited, setVisited] = useState<Set<View>>(new Set(["command"]));
  function scrollToRecord(id: string) {
    scrollIntent.current = Date.now() + 1800;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const go = () => {
          const target = document.getElementById(id);
          if (!target) return false;
          const mode = document.documentElement.dataset.motion;
          target.scrollIntoView({
            behavior: mode === "full" ? "smooth" : "instant",
            block: "start",
          });
          return true;
        };
        if (go()) return;
        const observer = new MutationObserver(() => {
          if (go()) observer.disconnect();
        });
        observer.observe(document.querySelector("main") || document.body, {
          childList: true,
          subtree: true,
        });
        window.setTimeout(() => observer.disconnect(), 5000);
      }),
    );
  }
  function navigate(next: View) {
    void load();
    setView(next);
    setVisited((p) => new Set([...p, next]));
    history.pushState(null, "", `#workspace-${next}`);
    scrollToRecord(next === "command" ? "arrival" : "workspace-" + next);
  }
  function openRecord(
    goalId: string | undefined,
    id: string,
    section: "goals" | "research" | "decisions" | "reports" = "goals",
  ) {
    if (goalId) setSelectedGoal(goalId);
    setView(section);
    setVisited((p) => new Set([...p, section]));
    history.pushState(null, "", `#${encodeURIComponent(id)}`);
    scrollToRecord(id);
  }
  useEffect(() => {
    const update = () => {
      const height = document.documentElement.scrollHeight - innerHeight;
      document.documentElement.style.setProperty(
        "--journey-progress",
        `${height > 0 ? (window.scrollY / height) * 100 : 0}%`,
      );
      if (Date.now() < scrollIntent.current) return;
      const offset =
        (document.querySelector(".topbar")?.getBoundingClientRect().height ||
          180) + 32;
      let current: View = "command";
      for (const item of NAV)
        if (
          (document
            .getElementById(`workspace-${item.id}`)
            ?.getBoundingClientRect().top ?? Infinity) <= offset
        )
          current = item.id;
      setView(current);
      setVisited((p) => (p.has(current) ? p : new Set([...p, current])));
    };
    const interrupt = () => {
      scrollIntent.current = 0;
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("wheel", interrupt, { passive: true });
    window.addEventListener("touchstart", interrupt, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("wheel", interrupt);
      window.removeEventListener("touchstart", interrupt);
    };
  }, []);

  useEffect(() => {
    const button = document.querySelector<HTMLButtonElement>(
      `.navigation [data-view="${view}"]`,
    );
    const nav = button?.parentElement;
    if (button && nav)
      nav.scrollTo({
        left:
          button.offsetLeft -
          nav.offsetLeft -
          nav.clientWidth / 2 +
          button.clientWidth / 2,
        behavior: "instant",
      });
  }, [view]);

  const restored = useRef(false);
  useEffect(() => {
    const restore = () => {
      let id: string;
      try {
        id = decodeURIComponent(location.hash.slice(1));
      } catch {
        return;
      }
      if (!id) {
        setView("command");
        scrollToRecord("arrival");
        return;
      }
      const section = NAV.find((item) => `workspace-${item.id}` === id);
      if (section) {
        setView(section.id);
        setVisited((p) => new Set([...p, section.id]));
        scrollToRecord(section.id === "command" ? "arrival" : id);
        return;
      }
      const goal = goals.find(
        (g) =>
          `goal-${g.id}` === id ||
          g.miniGoals.some(
            (m) =>
              `milestone-${m.id}` === id ||
              m.tasks.some((t) => `task-${t.id}` === id),
          ),
      );
      if (goal) {
        setSelectedGoal(goal.id);
        setView("goals");
        scrollToRecord(id);
        return;
      }
      const target = research.some((r) => `research-${r.id}` === id)
        ? "research"
        : decisions.some((d) => `decision-${d.id}` === id)
          ? "decisions"
          : undefined;
      if (target) {
        setView(target);
        setVisited((p) => new Set([...p, target]));
        scrollToRecord(id);
      }
    };
    if (!loading && !restored.current) {
      restored.current = true;
      restore();
    }
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, [goals, research, decisions, loading]);

  function openModal(next: typeof modal, parent = "") {
    setName("");
    setDescription("");
    setDeadline("");
    setPriority("medium");
    setWeight("10");
    setTaskParent(parent);
    setModal(next);
    setError("");
  }

  async function createEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || !name.trim()) return;

    let path = "";
    let payload: Record<string, unknown> = {
      name: name.trim(),
    };

    if (modal === "goal") {
      path = "/api/goals";
      payload = {
        name: name.trim(),
        why: description.trim(),
        description: description.trim(),
        priority,
        ...(deadline
          ? {
              targetDate: new Date(deadline).toISOString(),
            }
          : {}),
      };
    }

    if (modal === "mini" && selectedGoal) {
      path = `/api/goals/${encodeURIComponent(selectedGoal)}/mini-goals`;
    }

    if (modal === "task" && selectedGoal && taskParent) {
      path = `/api/goals/${encodeURIComponent(
        selectedGoal,
      )}/mini-goals/${encodeURIComponent(taskParent)}/tasks`;
      payload = {
        name: name.trim(),
        weight: Math.max(1, Number(weight) || 1),
        ...(deadline
          ? {
              deadline: new Date(deadline).toISOString(),
            }
          : {}),
      };
    }

    if (modal === "research") {
      path = "/api/research";
      payload = {
        title: name.trim(),
        description: description.trim(),
      };
    }

    if (modal === "decision") {
      path = "/api/decisions";
      payload = {
        title: name.trim(),
        description: description.trim(),
      };
    }

    if (!path) return;

    setBusy(true);
    setError("");

    try {
      await postJSON(path, payload);
      setModal(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }

  async function captureThought(event: FormEvent) {
    event.preventDefault();
    if (!capture.trim()) return;

    setBusy(true);
    setError("");

    try {
      await postJSON("/api/inbox", {
        type: captureType,
        title: capture.trim(),
        content: capture.trim(),
        source: "command_center",
      });
      setCapture("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Capture failed.");
    } finally {
      setBusy(false);
    }
  }

  async function updateTask(
    id: string,
    action: "start" | "complete" | "reopen",
  ) {
    setBusy(true);
    setError("");

    try {
      if (action === "reopen") {
        const response = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reopen: true }),
        });
        if (!response.ok)
          throw new Error(
            (await response.json()).error || "Unable to reopen task.",
          );
      } else await postJSON(`/api/tasks/${encodeURIComponent(id)}/${action}`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Task update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function openReport(id: string) {
    if (reportId === id) {
      setReportId(null);
      setReport(null);
      return;
    }

    setReportId(id);
    setReport(null);
    setReportError("");

    try {
      const response = await fetch(
        `/api/research/${encodeURIComponent(id)}/report`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        throw new Error(`Report unavailable (HTTP ${response.status}).`);
      }

      const data = (await response.json()) as Record<string, unknown>;

      setReport(data);
    } catch (cause) {
      setReportError(
        cause instanceof Error ? cause.message : "Could not load report.",
      );
    }
  }

  return (
    <div className="app">
      <SpatialChoreography />
      <a className="skip-link" href="#workspace-command">
        Skip to workspace
      </a>

      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => navigate("command")}>
            <span className="brand-diamond">H</span>
            <span className="brand-text">
              <small>PROFESSOR</small>
              <strong>Heisenberg</strong>
            </span>
          </button>

          <div className="topbar-right">
            <QuickCapture onSaved={load} />
            <ChapterMenu
              items={NAV}
              active={view}
              onNavigate={(id) => navigate(id as View)}
            />
            <span className="topbar-motto">Reality over intention.</span>
            <div className="ai-indicator">
              <Atom state={aiState} />
              <span>
                <small>ARTIFICIAL INTELLIGENCE</small>
                <strong>{aiState.toUpperCase()}</strong>
              </span>
            </div>
          </div>
        </div>

        <nav className="navigation" aria-label="Workspace">
          {NAV.map((item) => (
            <button
              key={item.id}
              data-view={item.id}
              aria-current={view === item.id ? "location" : undefined}
              className={view === item.id ? "nav active" : "nav"}
              onClick={() => navigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main">
        <div id="arrival">
          <Arrival
            state={aiState}
            taskCount={openTasks.length}
            goalCount={goals.length}
            priority={openTasks[0]?.name || goals[0]?.name}
            onGoals={() => navigate("goals")}
          />
        </div>
        {error && (
          <div className="notice error" role="alert">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}

        {loading && (
          <div className="loading-line">Synchronizing Heisenberg...</div>
        )}

        {NAV.map((item) => {
          const view = item.id;
          return (
            <section
              id={`workspace-${view}`}
              key={view}
              className="workspace-section"
              aria-label={item.label}
            >
              {view !== "command" && (
                <div className="workspace-divider">
                  <span className="eyebrow">HEISENBERG</span>
                  <h2>{item.label}</h2>
                </div>
              )}
              {view === "command" && (
                <>
                  <PressurePie
                    title="Where the pressure lives"
                    goals={goals}
                    onSelect={(id) => openRecord(id, `goal-${id}`)}
                  />

                  <div className="metric-grid">
                    <Panel className="metric-card">
                      <span className="eyebrow">ACTIVE GOALS</span>
                      <strong>{goals.length}</strong>
                      <small>Ambitions under management</small>
                    </Panel>
                    <Panel className="metric-card">
                      <span className="eyebrow">OPEN TASKS</span>
                      <strong>{openTasks.length}</strong>
                      <small>Execution remaining</small>
                    </Panel>
                    <Panel className="metric-card">
                      <span className="eyebrow">PROGRESS</span>
                      <strong>{Math.round(averageProgress)}%</strong>
                      <small>Average goal completion</small>
                    </Panel>
                    <Panel className="metric-card">
                      <span className="eyebrow">PRESSURE</span>
                      <strong>{Math.round(averagePressure)}</strong>
                      <small>Reported accountability score</small>
                    </Panel>
                  </div>

                  <div className="dashboard-grid">
                    <Panel className="feature-panel">
                      <Heading
                        eyebrow="01 / YOUR EMPIRE"
                        title="Goals in motion."
                        description="Your commitments, with the numbers attached."
                        action={
                          <button
                            className="button outline"
                            onClick={() => openModal("goal")}
                          >
                            + New goal
                          </button>
                        }
                      />
                      {goals.length ? (
                        <div className="goal-list">
                          {goals.map((goal, index) => (
                            <button
                              className="goal-list-item"
                              key={goal.id}
                              onClick={() => {
                                openRecord(goal.id, `goal-${goal.id}`);
                              }}
                            >
                              <span className="item-number">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                              <span className="item-body">
                                <strong>{goal.name}</strong>
                                <span className="progress-track">
                                  <span
                                    style={{
                                      width: `${goal.progress}%`,
                                    }}
                                  />
                                </span>
                              </span>
                              <span className="item-progress">
                                {Math.round(goal.progress)}%
                              </span>
                              <span className="item-arrow">↗</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <Empty
                          title="A blank ledger."
                          description="Create your first goal and give the system something worth tracking."
                        />
                      )}
                    </Panel>

                    <Panel className="dark-panel">
                      <span className="eyebrow gold">02 / REALITY CHECK</span>
                      <h2>Intention is not evidence.</h2>
                      <div className="dark-figure">{openTasks.length}</div>
                      <p>
                        unfinished tasks are waiting for action. Plans do not
                        complete themselves.
                      </p>
                      <button
                        className="button gold-button"
                        onClick={() => navigate("goals")}
                      >
                        Face the work ↗
                      </button>
                      <div className="dark-decoration">H</div>
                    </Panel>
                  </div>

                  <div className="dashboard-grid secondary-grid">
                    <Panel>
                      <Heading
                        eyebrow="03 / IMMEDIATE ACTION"
                        title="Execution queue."
                      />
                      {openTasks.length ? (
                        <div className="task-list">
                          {openTasks.slice(0, 6).map((task) => (
                            <div className="task-item" key={task.id}>
                              <div>
                                <small>{String(task.goalName || "")}</small>
                                <strong>{task.name}</strong>
                                <span>{displayDate(task.deadline)}</span>
                              </div>
                              <button
                                className="button outline small"
                                disabled={busy}
                                onClick={() => updateTask(task.id, "complete")}
                              >
                                Complete
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <Empty
                          title="Nothing in the queue."
                          description="Your open tasks will appear here."
                        />
                      )}
                    </Panel>

                    <Panel>
                      <Heading
                        eyebrow="04 / QUICK CAPTURE"
                        title="Catch the thought."
                        description="Capture now. Organize later."
                      />
                      <form className="capture-form" onSubmit={captureThought}>
                        <textarea
                          placeholder="What's on your mind?"
                          value={capture}
                          onChange={(event) => setCapture(event.target.value)}
                          required
                        />
                        <div className="capture-bottom">
                          <select
                            value={captureType}
                            onChange={(event) =>
                              setCaptureType(event.target.value)
                            }
                          >
                            <option value="thought">Thought</option>
                            <option value="idea">Idea</option>
                            <option value="task">Task</option>
                            <option value="note">Note</option>
                          </select>
                          <button className="button primary" disabled={busy}>
                            Capture ↗
                          </button>
                        </div>
                      </form>
                    </Panel>
                  </div>
                </>
              )}

              {view === "calendar" && (
                <ActivityCalendar
                  goals={goals}
                  research={research}
                  decisions={decisions}
                  onOpen={openRecord}
                />
              )}
              {view === "goals" && !activeGoal && (
                <>
                  <Heading
                    eyebrow="THE GOAL LEDGER"
                    title="Everything you intend to become."
                    action={
                      <button
                        className="button primary"
                        onClick={() => openModal("goal")}
                      >
                        + Create goal
                      </button>
                    }
                  />
                  <div className="gallery-tools">
                    <label>
                      Find a goal
                      <input
                        aria-label="Find a goal"
                        placeholder="A direction, a commitment…"
                        value={goalFilter}
                        onChange={(e) => setGoalFilter(e.target.value)}
                      />
                    </label>
                    <label>
                      Arrange by
                      <select
                        value={goalSort}
                        onChange={(e) => setGoalSort(e.target.value)}
                      >
                        <option value="pressure">Pressure</option>
                        <option value="progress">Progress</option>
                        <option value="name">Name</option>
                      </select>
                    </label>
                  </div>
                  <div className="cards-grid">
                    {goals
                      .filter((g) =>
                        (g.name || "")
                          .toLowerCase()
                          .includes(goalFilter.toLowerCase()),
                      )
                      .sort((a, b) =>
                        goalSort === "name"
                          ? (a.name || "").localeCompare(b.name || "")
                          : goalSort === "progress"
                            ? b.progress - a.progress
                            : b.pressure - a.pressure,
                      )
                      .map((goal) => (
                        <button
                          className="goal-card"
                          key={goal.id}
                          onClick={() => openRecord(goal.id, `goal-${goal.id}`)}
                        >
                          <div className="card-top">
                            <span className="eyebrow">
                              {goal.priority || "GOAL"}
                            </span>
                            <span className="gold-arrow">↗</span>
                          </div>
                          <h3>{goal.name}</h3>
                          <p>
                            {goal.description ||
                              goal.why ||
                              "Your commitment to execute."}
                          </p>
                          <div className="goal-card-bottom">
                            <ProgressRing value={goal.progress} />
                            <div className="goal-card-facts">
                              <span>
                                Pressure <b>{goal.pressure}</b>
                              </span>
                              <span>
                                Due <b>{displayDate(goal.targetDate)}</b>
                              </span>
                              <span>
                                Stages <b>{goal.miniGoals.length}</b>
                              </span>
                            </div>
                          </div>
                        </button>
                      ))}
                  </div>
                  {!goals.length && (
                    <Empty
                      title="No goals yet."
                      description="Start with one clear, measurable commitment."
                    />
                  )}
                </>
              )}

              {view === "goals" && activeGoal && (
                <>
                  <button
                    className="back-link"
                    onClick={() => setSelectedGoal(null)}
                  >
                    ← All goals
                  </button>
                  <div id={`goal-${activeGoal.id}`} className="record-anchor" />
                  <PressurePie
                    title="Milestone pressure"
                    goals={activeGoal.miniGoals.map((mini) => ({
                      ...mini,
                      pressure: mini.pressure || 0,
                      miniGoals: [mini],
                    }))}
                    onSelect={(id) => scrollToRecord(`milestone-${id}`)}
                  />
                  <Panel className="goal-detail-top">
                    <div>
                      <span className="eyebrow">
                        {activeGoal.priority || "ACTIVE"} GOAL
                      </span>
                      <h2>{activeGoal.name}</h2>
                      <GoalControls
                        id={activeGoal.id}
                        status={activeGoal.status}
                      />
                      <RecordEditor
                        path={`/api/goals/${encodeURIComponent(activeGoal.id)}`}
                        name={activeGoal.name || ""}
                        description={activeGoal.description}
                        deadline={activeGoal.targetDate}
                        onChanged={load}
                      />
                      <p>
                        {activeGoal.description ||
                          activeGoal.why ||
                          "Define the outcome. Then do the work."}
                      </p>
                      <div className="goal-facts">
                        <span>Due: {displayDate(activeGoal.targetDate)}</span>
                        <span>Pressure: {activeGoal.pressure}</span>
                      </div>
                    </div>
                    <ProgressRing value={activeGoal.progress} size={160} />
                  </Panel>

                  <Heading
                    eyebrow="EXECUTION STRUCTURE"
                    title="Milestones & tasks."
                    action={
                      <button
                        className="button primary"
                        onClick={() => openModal("mini")}
                      >
                        + Add milestone
                      </button>
                    }
                  />

                  <div className="milestone-stack">
                    {activeGoal.miniGoals.map((mini, index) => (
                      <div
                        key={mini.id}
                        id={`milestone-${mini.id}`}
                        className="record-anchor"
                      >
                        <Panel className="milestone">
                          <div className="milestone-heading">
                            <div>
                              <span className="eyebrow">
                                MILESTONE {String(index + 1).padStart(2, "0")}
                              </span>
                              <h3>{mini.name}</h3>
                              <RecordEditor
                                path={`/api/goals/${encodeURIComponent(activeGoal.id)}/mini-goals/${encodeURIComponent(mini.id)}`}
                                name={mini.name || ""}
                                description={mini.description}
                                deadline={mini.targetDate}
                                onChanged={load}
                              />
                            </div>
                            <button
                              className="button outline"
                              onClick={() => openModal("task", mini.id)}
                            >
                              + Task
                            </button>
                          </div>
                          {mini.tasks.length ? (
                            <div className="task-list">
                              {mini.tasks.map((task) => {
                                const status = String(
                                  task.status || "",
                                ).toLowerCase();
                                const done = ["completed", "done"].includes(
                                  status,
                                );

                                return (
                                  <div
                                    id={`task-${task.id}`}
                                    className={`task-item ${
                                      done ? "is-done" : ""
                                    }`}
                                    key={task.id}
                                  >
                                    <div>
                                      <small>
                                        {done
                                          ? "COMPLETED"
                                          : status.toUpperCase() ||
                                            "NOT STARTED"}
                                      </small>
                                      <strong>{task.name}</strong>
                                      <RecordEditor
                                        path={`/api/tasks/${encodeURIComponent(task.id)}`}
                                        name={task.name || ""}
                                        description={task.description}
                                        deadline={task.deadline}
                                        weight={numeric(task.weight)}
                                        onChanged={load}
                                      />
                                      <TaskEvidence taskId={task.id} />
                                      {(done ||
                                        ["cancelled", "skipped"].includes(
                                          status,
                                        )) && (
                                        <button
                                          className="button outline small"
                                          disabled={busy}
                                          onClick={() =>
                                            void updateTask(task.id, "reopen")
                                          }
                                        >
                                          Reopen task
                                        </button>
                                      )}
                                      <span>
                                        Weight: {numeric(task.weight)} ·{" "}
                                        {displayDate(task.deadline)}
                                      </span>
                                    </div>
                                    {!done &&
                                      !["cancelled", "skipped"].includes(
                                        status,
                                      ) && (
                                        <div className="task-actions">
                                          {status !== "in_progress" &&
                                            status !== "started" && (
                                              <button
                                                className="button outline small"
                                                disabled={busy}
                                                onClick={() =>
                                                  updateTask(task.id, "start")
                                                }
                                              >
                                                Start
                                              </button>
                                            )}
                                          <button
                                            className="button primary small"
                                            disabled={busy}
                                            onClick={() =>
                                              updateTask(task.id, "complete")
                                            }
                                          >
                                            Complete
                                          </button>
                                        </div>
                                      )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="muted">
                              No tasks in this milestone yet.
                            </p>
                          )}
                        </Panel>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {view === "inbox" && (
                <>
                  <Heading
                    eyebrow="UNPROCESSED THOUGHTS"
                    title="The capture vault."
                  />
                  <Panel>
                    <form className="capture-form" onSubmit={captureThought}>
                      <textarea
                        value={capture}
                        onChange={(event) => setCapture(event.target.value)}
                        placeholder="Capture an idea, task, or thought..."
                        required
                      />
                      <div className="capture-bottom">
                        <select
                          value={captureType}
                          onChange={(event) =>
                            setCaptureType(event.target.value)
                          }
                        >
                          <option value="thought">Thought</option>
                          <option value="idea">Idea</option>
                          <option value="task">Task</option>
                          <option value="note">Note</option>
                        </select>
                        <button className="button primary" disabled={busy}>
                          Save to Inbox
                        </button>
                      </div>
                    </form>
                  </Panel>
                  <div className="record-stack">
                    {inbox.map((item) => (
                      <Panel key={item.id} className="record">
                        <span className="eyebrow">
                          {item.type || "CAPTURE"}
                        </span>
                        <h3>{item.title || item.name}</h3>
                        <p>{item.content}</p>
                        <small>{displayDate(item.createdAt)}</small>
                      </Panel>
                    ))}
                  </div>
                </>
              )}

              {view === "ideas" && (
                <>
                  <IdeaCapture onChanged={load} />
                  <Heading
                    eyebrow="THE POSSIBILITY VAULT"
                    title="Ideas without pressure."
                    description="An idea becomes valuable when it becomes something real."
                  />
                  <div className="record-stack">
                    {ideas.map((idea) => (
                      <Panel key={idea.id} className="record">
                        <span className="eyebrow">{idea.status || "IDEA"}</span>
                        <h3>{idea.name || idea.title}</h3>
                        <IdeaControls
                          idea={{
                            id: idea.id,
                            status: idea.status || "new",
                            createdAt: idea.createdAt || "",
                            updatedAt:
                              typeof idea.updatedAt === "string"
                                ? idea.updatedAt
                                : undefined,
                            convertedGoalId:
                              typeof idea.convertedGoalId === "string"
                                ? idea.convertedGoalId
                                : undefined,
                          }}
                          onChanged={load}
                        />
                        <p>{idea.description}</p>
                        <small>{displayDate(idea.createdAt)}</small>
                      </Panel>
                    ))}
                  </div>
                  {!ideas.length && (
                    <Empty
                      title="No ideas recorded."
                      description="Your idea vault will populate as you capture and develop possibilities."
                    />
                  )}
                </>
              )}

              {view === "research" && (
                <>
                  <Heading
                    eyebrow="RESEARCH & DEVELOPMENT"
                    title="Curiosity with a purpose."
                    description="Investigate ideas, collect evidence, and form conclusions."
                    action={
                      <button
                        className="button primary"
                        onClick={() => openModal("research")}
                      >
                        + New research
                      </button>
                    }
                  />
                  <div className="record-stack">
                    {research.map((project) => (
                      <Panel
                        key={project.id}
                        id={`research-${project.id}`}
                        className="record research-record"
                      >
                        <div className="record-header">
                          <div>
                            <span className="eyebrow">
                              {project.status || "RESEARCH"}
                            </span>
                            <h3>{project.title || project.name}</h3>
                          </div>
                          <button
                            className="button outline"
                            onClick={() => void openReport(project.id)}
                          >
                            {reportId === project.id
                              ? "Close report"
                              : "Open report ↗"}
                          </button>
                        </div>
                        <p>{project.description}</p>
                        <ResearchActions
                          id={project.id}
                          title={project.title || project.name || "Research"}
                          objective={project.description}
                          onChanged={load}
                        />
                        <small>Started {displayDate(project.createdAt)}</small>

                        {reportId === project.id && (
                          <div className="research-report">
                            {reportError && (
                              <div className="notice error">{reportError}</div>
                            )}
                            {!report && !reportError && (
                              <p>Loading research report...</p>
                            )}
                            {report && (
                              <>
                                <h4>
                                  {report.saved
                                    ? "Saved research report"
                                    : "Current evidence digest"}
                                </h4>
                                <p>{String(report.executiveSummary || "")}</p>
                                <p>
                                  <strong>Objective:</strong>{" "}
                                  {String(report.objective || "")}
                                </p>
                                <h4>Research findings</h4>
                                {Array.isArray(report.findings) &&
                                report.findings.length ? (
                                  (report.findings as RecordData[]).map(
                                    (finding, index) => (
                                      <div
                                        className="finding"
                                        key={finding.id || index}
                                      >
                                        <strong>
                                          {finding.title ||
                                            `Finding ${index + 1}`}
                                        </strong>
                                        <p>{finding.content}</p>
                                        <small>
                                          {String(
                                            finding.evidenceType || "uncertain",
                                          )}{" "}
                                          · confidence{" "}
                                          {typeof finding.confidence ===
                                          "number"
                                            ? finding.confidence
                                            : "unrecorded"}
                                        </small>
                                      </div>
                                    ),
                                  )
                                ) : (
                                  <p>No findings have been recorded.</p>
                                )}

                                <h4>Sources</h4>
                                {Array.isArray(report.sources) &&
                                report.sources.length ? (
                                  (report.sources as RecordData[]).map(
                                    (source, index) => (
                                      <div
                                        className="finding"
                                        key={source.id || index}
                                      >
                                        <strong>
                                          {source.title ||
                                            `Source ${index + 1}`}
                                        </strong>
                                        {typeof source.url === "string" && (
                                          <p>
                                            <a
                                              href={
                                                /^https?:\/\//i.test(source.url)
                                                  ? source.url
                                                  : undefined
                                              }
                                              target="_blank"
                                              rel="noopener noreferrer"
                                            >
                                              {source.url}
                                            </a>
                                          </p>
                                        )}
                                      </div>
                                    ),
                                  )
                                ) : (
                                  <p>No sources are attached yet.</p>
                                )}

                                <h4>Limitations & open questions</h4>
                                <p>{String(report.limitations || "")}</p>
                                <p>{String(report.openQuestions || "")}</p>
                                <p>
                                  <strong>Next actions:</strong>{" "}
                                  {String(report.nextActions || "")}
                                </p>
                                <h4>Conclusion</h4>
                                <p>
                                  {typeof report.project === "object" &&
                                  report.project !== null
                                    ? String(
                                        (report.project as RecordData)
                                          .conclusion ||
                                          "No conclusion recorded.",
                                      )
                                    : String(
                                        project.conclusion ||
                                          "No conclusion recorded.",
                                      )}
                                </p>
                              </>
                            )}
                          </div>
                        )}
                      </Panel>
                    ))}
                  </div>
                </>
              )}

              {view === "decisions" && (
                <>
                  <Heading
                    eyebrow="DECISION INTELLIGENCE"
                    title="Choose with clarity."
                    action={
                      <button
                        className="button primary"
                        onClick={() => openModal("decision")}
                      >
                        + New decision
                      </button>
                    }
                  />
                  <div className="record-stack">
                    {decisions.map((decision) => (
                      <Panel
                        key={decision.id}
                        id={`decision-${decision.id}`}
                        className="record"
                      >
                        <span className="eyebrow">
                          {decision.status || "DECISION"}
                        </span>
                        <h3>{decision.title}</h3>
                        <KnowledgeControls
                          id={decision.id}
                          kind="decision"
                          title={decision.title || "Decision"}
                          content={
                            typeof decision.actualOutcome === "string"
                              ? decision.actualOutcome
                              : ""
                          }
                          onChanged={load}
                        />
                        <p>{decision.description}</p>
                        <dl className="decision-evidence">
                          <div>
                            <dt>Expected outcome</dt>
                            <dd>
                              {typeof decision.expectedOutcome === "string"
                                ? decision.expectedOutcome
                                : "Not recorded"}
                            </dd>
                          </div>
                          <div>
                            <dt>Observed outcome</dt>
                            <dd>
                              {typeof decision.actualOutcome === "string"
                                ? decision.actualOutcome
                                : "Not recorded"}
                            </dd>
                          </div>
                        </dl>
                        {Array.isArray(decision.options) && (
                          <div className="decision-options">
                            {decision.options
                              .filter(
                                (option): option is string =>
                                  typeof option === "string",
                              )
                              .map((option, index) => (
                                <article key={index}>
                                  <small>Option {index + 1}</small>
                                  <h4>{option}</h4>
                                  <p>
                                    {decision.selectedOption === option
                                      ? "Selected option"
                                      : "Under consideration"}
                                  </p>
                                </article>
                              ))}
                          </div>
                        )}
                        {typeof decision.uncertainty === "string" && (
                          <p>
                            <strong>Uncertainty:</strong> {decision.uncertainty}
                          </p>
                        )}
                        {decision.selectedOption && (
                          <p>
                            <b>Selected:</b> {decision.selectedOption}
                          </p>
                        )}
                        {decision.reasoning && (
                          <p>
                            <b>Reasoning:</b> {decision.reasoning}
                          </p>
                        )}
                      </Panel>
                    ))}
                  </div>
                </>
              )}

              {view === "patterns" && (
                <>
                  <Heading
                    eyebrow="PATTERN LAB"
                    title="Understand your behavior."
                    description="Observe what actually happens, not what you remember happening."
                  />
                  <PatternExplorer goals={goals} />
                  <div className="record-stack">
                    {patterns.map((pattern) => (
                      <Panel key={pattern.id} className="record">
                        <span className="eyebrow">
                          {String(
                            pattern.evidenceLevel || "unknown",
                          ).toUpperCase()}{" "}
                          · {pattern.status || "PATTERN"}
                        </span>
                        <h3>{pattern.title || pattern.name}</h3>
                        <p>{pattern.description || pattern.content}</p>
                      </Panel>
                    ))}
                  </div>
                  {!patterns.length && (
                    <Empty
                      title="No patterns recorded."
                      description="This area will reflect patterns identified by your backend."
                    />
                  )}
                </>
              )}

              {view === "memory" && (
                <>
                  <Heading
                    eyebrow="SYSTEM MEMORY"
                    title="What Heisenberg remembers."
                  />
                  <label className="archive-search">
                    Search memory
                    <input
                      aria-label="Search memory"
                      value={memorySearch}
                      onChange={(e) => setMemorySearch(e.target.value)}
                      placeholder="Search your saved knowledge…"
                    />
                  </label>
                  <div className="record-stack">
                    {memories
                      .filter((m) =>
                        `${m.title || m.name} ${m.content || ""}`
                          .toLowerCase()
                          .includes(memorySearch.toLowerCase()),
                      )
                      .map((memory) => (
                        <Panel key={memory.id} className="record">
                          <h3>{memory.title || memory.name}</h3>
                          <KnowledgeControls
                            id={memory.id}
                            kind="memory"
                            title={memory.title || "Memory"}
                            content={memory.content}
                            onChanged={load}
                          />
                          <p>{memory.content || memory.description}</p>
                          <small>{displayDate(memory.createdAt)}</small>
                        </Panel>
                      ))}
                  </div>
                </>
              )}

              {(view === "reports" ||
                view === "reality" ||
                view === "notifications" ||
                view === "tasks" ||
                view === "activity") &&
                (visited.has(view) ? (
                  <IntelligenceWorkspace view={view} />
                ) : (
                  <p>Scroll into this section to load its records.</p>
                ))}

              {view === "settings" && (
                <>
                  <MotionSettings />
                  <PreferencesPanel />
                  <Heading
                    eyebrow="SYSTEM CONTROL"
                    title="Heisenberg settings."
                  />
                  <Panel>
                    <h3>System status</h3>
                    <p>
                      AI provider: <b>{aiState.toUpperCase()}</b>
                    </p>
                    <p>Data: existing Heisenberg backend APIs</p>
                    <p>Frontend theme: Slate / Champagne / Steel</p>
                    <button
                      className="button outline"
                      onClick={() => void load()}
                    >
                      Refresh system data
                    </button>
                  </Panel>
                </>
              )}
            </section>
          );
        })}
      </main>

      <ProfessorWorkspace
        icon={<Atom state={aiState} />}
        goalId={selectedGoal || undefined}
        onChanged={load}
        onState={setAIState}
      />

      {modal && (
        <Composer
          title={
            modal === "goal"
              ? "Create a goal"
              : modal === "mini"
                ? "Add a milestone"
                : modal === "task"
                  ? "Create a task"
                  : modal === "research"
                    ? "Start research"
                    : "Record a decision"
          }
          onClose={() => setModal(null)}
          onSubmit={createEntry}
          busy={busy}
        >
          <label>
            {modal === "goal" || modal === "mini" || modal === "task"
              ? "Name"
              : "Title"}
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              autoFocus
              placeholder="Be specific."
            />
          </label>

          {["goal", "research", "decision"].includes(modal) && (
            <label>
              Description
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Why does this matter?"
              />
            </label>
          )}

          {modal === "goal" && (
            <label>
              Priority
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
          )}

          {["goal", "task"].includes(modal) && (
            <label>
              Deadline
              <input
                type="date"
                value={deadline}
                onChange={(event) => setDeadline(event.target.value)}
              />
            </label>
          )}

          {modal === "task" && (
            <label>
              Task weight
              <input
                type="number"
                min="1"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
              />
            </label>
          )}
        </Composer>
      )}
    </div>
  );
}

export default function Workspace() {
  return (
    <SpatialProvider>
      <Home />
    </SpatialProvider>
  );
}
