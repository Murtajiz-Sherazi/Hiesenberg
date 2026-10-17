
"use client";

import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

type View =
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
  miniGoals: Array<
    RecordData & { tasks: RecordData[] }
  >;
  progress: number;
  pressure: number;
};

type Message = {
  role: "user" | "assistant";
  content: string;
};

type AIState =
  | "standby"
  | "online"
  | "thinking"
  | "quota"
  | "unavailable";

const NAV: Array<{ id: View; label: string }> = [
  { id: "command", label: "Command Center" },
  { id: "goals", label: "Goals" },
  { id: "inbox", label: "Inbox" },
  { id: "ideas", label: "Ideas" },
  { id: "research", label: "R&D" },
  { id: "decisions", label: "Decisions" },
  { id: "patterns", label: "Patterns" },
  { id: "memory", label: "Memory" },
  { id: "reports", label: "Reports" },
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
  return typeof value === "number" &&
    Number.isFinite(value)
    ? value
    : 0;
}

function extractProgress(value: unknown): number {
  if (typeof value === "number") {
    return Math.min(100, Math.max(0, value));
  }

  if (!value || typeof value !== "object") return 0;

  const object = value as Record<string, unknown>;
  const direct =
    object.percentage ??
    object.progressPercentage ??
    object.progress;

  if (typeof direct === "number") {
    return Math.min(100, Math.max(0, direct));
  }

  if (direct && typeof direct === "object") {
    return extractProgress(direct);
  }

  const completed = numeric(object.completedWeight);
  const total = numeric(object.totalWeight);

  return total > 0
    ? Math.min(100, (completed / total) * 100)
    : 0;
}

async function getJSON<T>(
  path: string,
  fallback: T
): Promise<T> {
  try {
    const response = await fetch(path, {
      cache: "no-store",
    });
    if (!response.ok) return fallback;
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

async function postJSON(
  path: string,
  payload?: unknown
) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    ...(payload !== undefined
      ? { body: JSON.stringify(payload) }
      : {}),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Request failed (${response.status}): ${detail.slice(0, 150)}`
    );
  }

  return response;
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const interval = window.setInterval(
      () => setNow(new Date()),
      1000
    );
    return () => window.clearInterval(interval);
  }, []);

  const seconds = now
    ? now.getSeconds() + now.getMilliseconds() / 1000
    : 0;
  const minutes = now
    ? now.getMinutes() + seconds / 60
    : 0;
  const hours = now
    ? (now.getHours() % 12) + minutes / 60
    : 0;

  return (
    <div className="ambient-clock" aria-hidden="true">
      <div className="clock-inner">
        {Array.from({ length: 60 }, (_, index) => (
          <span
            key={index}
            className={
              index % 5 === 0
                ? "clock-mark major"
                : "clock-mark"
            }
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

function Atom({
  state = "online",
}: {
  state?: AIState;
}) {
  return (
    <span
      className={`heisenberg-atom atom-${state}`}
      aria-hidden="true"
    >
      <span className="orbit orbit-one" />
      <span className="orbit orbit-two" />
      <span className="orbit orbit-three" />
      <span className="atom-core" />
    </span>
  );
}

function ProgressRing({
  value,
  size = 120,
}: {
  value: number;
  size?: number;
}) {
  const safe = Math.min(
    100,
    Math.max(0, Math.round(value))
  );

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
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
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

function Empty({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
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
  return (
    <div className="modal-backdrop">
      <div className="modal-card">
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
            <button
              type="submit"
              className="button primary"
              disabled={busy}
            >
              {busy ? "Saving..." : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Home() {
  const [view, setView] = useState<View>("command");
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
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [aiState, setAIState] = useState<AIState>("standby");
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Professor Heisenberg reporting. Your goals, unfinished tasks, and decisions are what matter here. What are we working on?",
    },
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const rawGoals = await getJSON<RecordData[]>(
        "/api/goals",
        []
      );

      const enriched = await Promise.all(
        rawGoals.map(async (goal) => {
          const id = encodeURIComponent(goal.id);
          const [miniGoals, progress, accountability] =
            await Promise.all([
              getJSON<RecordData[]>(
                `/api/goals/${id}/mini-goals`,
                []
              ),
              getJSON<unknown>(
                `/api/goals/${id}/progress`,
                {}
              ),
              getJSON<RecordData>(
                `/api/goals/${id}/accountability`,
                { id: goal.id }
              ),
            ]);

          const withTasks = await Promise.all(
            miniGoals.map(async (mini) => ({
              ...mini,
              tasks: await getJSON<RecordData[]>(
                `/api/goals/${id}/mini-goals/${encodeURIComponent(
                  mini.id
                )}/tasks`,
                []
              ),
            }))
          );

          return {
            ...goal,
            miniGoals: withTasks,
            progress: extractProgress(progress),
            pressure: numeric(accountability.pressure),
          };
        })
      );

      setGoals(enriched);

      const [
        nextInbox,
        nextIdeas,
        nextResearch,
        nextDecisions,
        nextPatterns,
        nextMemories,
      ] = await Promise.all([
        getJSON<RecordData[]>("/api/inbox", []),
        getJSON<RecordData[]>("/api/ideas", []),
        getJSON<RecordData[]>("/api/research", []),
        getJSON<RecordData[]>("/api/decisions", []),
        getJSON<RecordData[]>("/api/patterns", []),
        getJSON<RecordData[]>("/api/memory", []),
      ]);

      setInbox(nextInbox);
      setIdeas(nextIdeas);
      setResearch(nextResearch);
      setDecisions(nextDecisions);
      setPatterns(nextPatterns);
      setMemories(nextMemories);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load Heisenberg."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeGoal = goals.find(
    (goal) => goal.id === selectedGoal
  );

  const allTasks = useMemo(
    () =>
      goals.flatMap((goal) =>
        goal.miniGoals.flatMap((mini) =>
          mini.tasks.map((task) => ({
            ...task,
            goalName: goal.name,
            goalId: goal.id,
          }))
        )
      ),
    [goals]
  );

  const openTasks = allTasks.filter(
    (task) =>
      !["completed", "done", "cancelled"].includes(
        String(task.status || "").toLowerCase()
      )
  );

  const averageProgress = goals.length
    ? goals.reduce(
        (total, goal) => total + goal.progress,
        0
      ) / goals.length
    : 0;

  const averagePressure = goals.length
    ? goals.reduce(
        (total, goal) => total + goal.pressure,
        0
      ) / goals.length
    : 0;

  const currentTitle =
    NAV.find((item) => item.id === view)?.label ||
    "Command Center";

  function navigate(next: View) {
    setView(next);
    setSelectedGoal(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openModal(
    next: typeof modal,
    parent = ""
  ) {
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
      path = `/api/goals/${encodeURIComponent(
        selectedGoal
      )}/mini-goals`;
    }

    if (modal === "task" && selectedGoal && taskParent) {
      path = `/api/goals/${encodeURIComponent(
        selectedGoal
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
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save."
      );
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
      setError(
        cause instanceof Error
          ? cause.message
          : "Capture failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateTask(
    id: string,
    action: "start" | "complete"
  ) {
    setBusy(true);
    setError("");

    try {
      await postJSON(
        `/api/tasks/${encodeURIComponent(id)}/${action}`
      );
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Task update failed."
      );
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
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error(
          `Report unavailable (HTTP ${response.status}).`
        );
      }

      const data = (await response.json()) as Record<
        string,
        unknown
      >;

      setReport(data);
    } catch (cause) {
      setReportError(
        cause instanceof Error
          ? cause.message
          : "Could not load report."
      );
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text || chatSending) return;

    const history = messages.map((message) => ({
      role: message.role,
      content: message.content,
    }));

    setMessages((current) => [
      ...current,
      { role: "user", content: text },
    ]);
    setChatInput("");
    setChatSending(true);
    setAIState("thinking");

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          history,
          goalId: selectedGoal || undefined,
        }),
      });

      if (!response.ok) {
        setAIState(
          response.status === 429
            ? "quota"
            : "unavailable"
        );
        throw new Error(
          response.status === 429
            ? "The AI provider's quota has been reached."
            : `Professor is unavailable (HTTP ${response.status}).`
        );
      }

      const data = (await response.json()) as {
        message?: string;
      };

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            data.message ||
            "I received the request but no reply was returned.",
        },
      ]);

      setAIState("online");
      void load();
    } catch (cause) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            cause instanceof Error
              ? cause.message
              : "The AI request failed.",
        },
      ]);
    } finally {
      setChatSending(false);
    }
  }

  return (
    <div className="app">
      <Clock />

      <header className="topbar">
        <div className="topbar-inner">
          <button
            className="brand"
            onClick={() => navigate("command")}
          >
            <span className="brand-diamond">H</span>
            <span className="brand-text">
              <small>PROFESSOR</small>
              <strong>Heisenberg</strong>
            </span>
          </button>

          <div className="topbar-right">
            <span className="topbar-motto">
              Reality over intention.
            </span>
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
              className={
                view === item.id ? "nav active" : "nav"
              }
              onClick={() => navigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main">
        <div className="page-heading">
          <div>
            <span className="eyebrow">
              HEISENBERG / {currentTitle.toUpperCase()}
            </span>
            <h1>
              {activeGoal
                ? activeGoal.name
                : view === "command"
                  ? "The Art of Execution."
                  : currentTitle}
            </h1>
            <p>
              {view === "command"
                ? "A beautiful plan is worthless without the work."
                : "Clarity. Ownership. Measurable progress."}
            </p>
          </div>
          <div className="page-date">
            <span>THE PRESENT MOMENT</span>
            <strong>
              {displayDate(new Date().toISOString())}
            </strong>
          </div>
        </div>

        {error && (
          <div className="notice error" role="alert">
            {error}
            <button onClick={() => setError("")}>
              Dismiss
            </button>
          </div>
        )}

        {loading && (
          <div className="loading-line">
            Synchronizing Heisenberg...
          </div>
        )}

        {view === "command" && (
          <>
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
                <strong>
                  {Math.round(averageProgress)}%
                </strong>
                <small>Average goal completion</small>
              </Panel>
              <Panel className="metric-card">
                <span className="eyebrow">PRESSURE</span>
                <strong>
                  {Math.round(averagePressure)}
                </strong>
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
                          setSelectedGoal(goal.id);
                          setView("goals");
                        }}
                      >
                        <span className="item-number">
                          {String(index + 1).padStart(
                            2,
                            "0"
                          )}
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
                <span className="eyebrow gold">
                  02 / REALITY CHECK
                </span>
                <h2>Intention is not evidence.</h2>
                <div className="dark-figure">
                  {openTasks.length}
                </div>
                <p>
                  unfinished tasks are waiting for action.
                  Plans do not complete themselves.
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
                      <div
                        className="task-item"
                        key={task.id}
                      >
                        <div>
                          <small>
                            {String(task.goalName || "")}
                          </small>
                          <strong>{task.name}</strong>
                          <span>
                            {displayDate(task.deadline)}
                          </span>
                        </div>
                        <button
                          className="button outline small"
                          disabled={busy}
                          onClick={() =>
                            updateTask(task.id, "complete")
                          }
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
                <form
                  className="capture-form"
                  onSubmit={captureThought}
                >
                  <textarea
                    placeholder="What's on your mind?"
                    value={capture}
                    onChange={(event) =>
                      setCapture(event.target.value)
                    }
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
                    <button
                      className="button primary"
                      disabled={busy}
                    >
                      Capture ↗
                    </button>
                  </div>
                </form>
              </Panel>
            </div>
          </>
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
            <div className="cards-grid">
              {goals.map((goal) => (
                <button
                  className="goal-card"
                  key={goal.id}
                  onClick={() => setSelectedGoal(goal.id)}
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
                        Due{" "}
                        <b>
                          {displayDate(goal.targetDate)}
                        </b>
                      </span>
                      <span>
                        Stages{" "}
                        <b>{goal.miniGoals.length}</b>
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
            <Panel className="goal-detail-top">
              <div>
                <span className="eyebrow">
                  {activeGoal.priority || "ACTIVE"} GOAL
                </span>
                <h2>{activeGoal.name}</h2>
                <p>
                  {activeGoal.description ||
                    activeGoal.why ||
                    "Define the outcome. Then do the work."}
                </p>
                <div className="goal-facts">
                  <span>
                    Due:{" "}
                    {displayDate(activeGoal.targetDate)}
                  </span>
                  <span>
                    Pressure: {activeGoal.pressure}
                  </span>
                </div>
              </div>
              <ProgressRing
                value={activeGoal.progress}
                size={160}
              />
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
                <Panel key={mini.id} className="milestone">
                  <div className="milestone-heading">
                    <div>
                      <span className="eyebrow">
                        MILESTONE{" "}
                        {String(index + 1).padStart(
                          2,
                          "0"
                        )}
                      </span>
                      <h3>{mini.name}</h3>
                    </div>
                    <button
                      className="button outline"
                      onClick={() =>
                        openModal("task", mini.id)
                      }
                    >
                      + Task
                    </button>
                  </div>
                  {mini.tasks.length ? (
                    <div className="task-list">
                      {mini.tasks.map((task) => {
                        const status = String(
                          task.status || ""
                        ).toLowerCase();
                        const done = [
                          "completed",
                          "done",
                        ].includes(status);

                        return (
                          <div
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
                              <span>
                                Weight:{" "}
                                {numeric(task.weight)} ·{" "}
                                {displayDate(task.deadline)}
                              </span>
                            </div>
                            {!done && (
                              <div className="task-actions">
                                {status !== "in_progress" &&
                                  status !== "started" && (
                                    <button
                                      className="button outline small"
                                      disabled={busy}
                                      onClick={() =>
                                        updateTask(
                                          task.id,
                                          "start"
                                        )
                                      }
                                    >
                                      Start
                                    </button>
                                  )}
                                <button
                                  className="button primary small"
                                  disabled={busy}
                                  onClick={() =>
                                    updateTask(
                                      task.id,
                                      "complete"
                                    )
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
              <form
                className="capture-form"
                onSubmit={captureThought}
              >
                <textarea
                  value={capture}
                  onChange={(event) =>
                    setCapture(event.target.value)
                  }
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
                  <button
                    className="button primary"
                    disabled={busy}
                  >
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
                  <small>
                    {displayDate(item.createdAt)}
                  </small>
                </Panel>
              ))}
            </div>
          </>
        )}

        {view === "ideas" && (
          <>
            <Heading
              eyebrow="THE POSSIBILITY VAULT"
              title="Ideas without pressure."
              description="An idea becomes valuable when it becomes something real."
            />
            <div className="record-stack">
              {ideas.map((idea) => (
                <Panel key={idea.id} className="record">
                  <span className="eyebrow">
                    {idea.status || "IDEA"}
                  </span>
                  <h3>{idea.name || idea.title}</h3>
                  <p>{idea.description}</p>
                  <small>
                    {displayDate(idea.createdAt)}
                  </small>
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
                  className="record research-record"
                >
                  <div className="record-header">
                    <div>
                      <span className="eyebrow">
                        {project.status || "RESEARCH"}
                      </span>
                      <h3>
                        {project.title || project.name}
                      </h3>
                    </div>
                    <button
                      className="button outline"
                      onClick={() =>
                        void openReport(project.id)
                      }
                    >
                      {reportId === project.id
                        ? "Close report"
                        : "Open report ↗"}
                    </button>
                  </div>
                  <p>{project.description}</p>
                  <small>
                    Started{" "}
                    {displayDate(project.createdAt)}
                  </small>

                  {reportId === project.id && (
                    <div className="research-report">
                      {reportError && (
                        <div className="notice error">
                          {reportError}
                        </div>
                      )}
                      {!report && !reportError && (
                        <p>Loading research report...</p>
                      )}
                      {report && (
                        <>
                          <h4>Research findings</h4>
                          {Array.isArray(report.findings) &&
                          report.findings.length ? (
                            (
                              report.findings as RecordData[]
                            ).map((finding, index) => (
                              <div
                                className="finding"
                                key={finding.id || index}
                              >
                                <strong>
                                  {finding.title ||
                                    `Finding ${index + 1}`}
                                </strong>
                                <p>{finding.content}</p>
                              </div>
                            ))
                          ) : (
                            <p>
                              No findings have been recorded.
                            </p>
                          )}

                          <h4>Sources</h4>
                          {Array.isArray(report.sources) &&
                          report.sources.length ? (
                            (
                              report.sources as RecordData[]
                            ).map((source, index) => (
                              <div
                                className="finding"
                                key={source.id || index}
                              >
                                <strong>
                                  {source.title ||
                                    `Source ${index + 1}`}
                                </strong>
                                {typeof source.url ===
                                  "string" && (
                                  <p>
                                    <a
                                      href={source.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {source.url}
                                    </a>
                                  </p>
                                )}
                              </div>
                            ))
                          ) : (
                            <p>
                              No sources are attached yet.
                            </p>
                          )}

                          <h4>Conclusion</h4>
                          <p>
                            {typeof report.project ===
                              "object" &&
                            report.project !== null
                              ? String(
                                  (
                                    report.project as RecordData
                                  ).conclusion ||
                                    "No conclusion recorded."
                                )
                              : String(
                                  project.conclusion ||
                                    "No conclusion recorded."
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
                  className="record"
                >
                  <span className="eyebrow">
                    {decision.status || "DECISION"}
                  </span>
                  <h3>{decision.title}</h3>
                  <p>{decision.description}</p>
                  {decision.selectedOption && (
                    <p>
                      <b>Selected:</b>{" "}
                      {decision.selectedOption}
                    </p>
                  )}
                  {decision.reasoning && (
                    <p>
                      <b>Reasoning:</b>{" "}
                      {decision.reasoning}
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
            <div className="record-stack">
              {patterns.map((pattern) => (
                <Panel key={pattern.id} className="record">
                  <span className="eyebrow">
                    {pattern.status || "PATTERN"}
                  </span>
                  <h3>
                    {pattern.title || pattern.name}
                  </h3>
                  <p>
                    {pattern.description ||
                      pattern.content}
                  </p>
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
            <div className="record-stack">
              {memories.map((memory) => (
                <Panel key={memory.id} className="record">
                  <h3>
                    {memory.title || memory.name}
                  </h3>
                  <p>
                    {memory.content ||
                      memory.description}
                  </p>
                  <small>
                    {displayDate(memory.createdAt)}
                  </small>
                </Panel>
              ))}
            </div>
          </>
        )}

        {view === "reports" && (
          <>
            <Heading
              eyebrow="PERFORMANCE INTELLIGENCE"
              title="The evidence of progress."
            />
            <div className="metric-grid">
              <Panel className="metric-card">
                <span className="eyebrow">GOALS</span>
                <strong>{goals.length}</strong>
              </Panel>
              <Panel className="metric-card">
                <span className="eyebrow">
                  TASKS COMPLETED
                </span>
                <strong>
                  {allTasks.length - openTasks.length}
                </strong>
              </Panel>
              <Panel className="metric-card">
                <span className="eyebrow">OPEN TASKS</span>
                <strong>{openTasks.length}</strong>
              </Panel>
              <Panel className="metric-card">
                <span className="eyebrow">
                  AVERAGE PROGRESS
                </span>
                <strong>
                  {Math.round(averageProgress)}%
                </strong>
              </Panel>
            </div>
            <Panel>
              <h3>Live performance overview</h3>
              <p className="muted">
                These figures are calculated from the
                currently loaded goals and tasks. They
                are not a historical monthly report.
              </p>
            </Panel>
          </>
        )}

        {view === "settings" && (
          <>
            <Heading
              eyebrow="SYSTEM CONTROL"
              title="Heisenberg settings."
            />
            <Panel>
              <h3>System status</h3>
              <p>
                AI provider:{" "}
                <b>{aiState.toUpperCase()}</b>
              </p>
              <p>
                Data: existing Heisenberg backend APIs
              </p>
              <p>
                Frontend theme: Marble / Oxblood /
                Gold
              </p>
              <button
                className="button outline"
                onClick={() => void load()}
              >
                Refresh system data
              </button>
            </Panel>
          </>
        )}
      </main>

      <div className="professor-dock">
        {chatOpen && (
          <section className="professor-panel">
            <div className="professor-header">
              <div className="professor-identity">
                <Atom state={aiState} />
                <div>
                  <strong>
                    Professor Heisenberg
                  </strong>
                  <small>
                    {aiState === "thinking"
                      ? "Processing your request..."
                      : aiState === "online"
                        ? "AI connected"
                        : aiState === "quota"
                          ? "AI quota reached"
                          : aiState === "unavailable"
                            ? "AI unavailable"
                            : "Ready for your command"}
                  </small>
                </div>
              </div>
              <button
                className="icon-button light"
                onClick={() => setChatOpen(false)}
                aria-label="Close chat"
              >
                ×
              </button>
            </div>

            <div className="chat-context">
              <span>
                {goals.length} goals
              </span>
              <span>
                {openTasks.length} open tasks
              </span>
              <span>
                {Math.round(averageProgress)}% progress
              </span>
            </div>

            <div className="chat-messages">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`chat-bubble ${message.role}`}
                >
                  <span className="chat-role">
                    {message.role === "assistant"
                      ? "PROFESSOR"
                      : "YOU"}
                  </span>
                  <p>{message.content}</p>
                </div>
              ))}
              {chatSending && (
                <div className="chat-bubble assistant">
                  <span className="chat-role">
                    PROFESSOR
                  </span>
                  <p className="thinking-text">
                    Analyzing...
                  </p>
                </div>
              )}
            </div>

            <form
              className="chat-form"
              onSubmit={sendMessage}
            >
              <input
                value={chatInput}
                onChange={(event) =>
                  setChatInput(event.target.value)
                }
                placeholder="Ask the Professor..."
                disabled={chatSending}
                aria-label="Message Professor Heisenberg"
              />
              <button
                type="submit"
                disabled={
                  chatSending || !chatInput.trim()
                }
              >
                ↑
              </button>
            </form>
          </section>
        )}

        <button
          className="professor-launcher"
          onClick={() =>
            setChatOpen((current) => !current)
          }
        >
          <Atom state={aiState} />
          <span>
            <small>YOUR AI PARTNER</small>
            <strong>
              {chatOpen
                ? "Close Professor"
                : "Ask the Professor"}
            </strong>
          </span>
        </button>
      </div>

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
            {modal === "goal" ||
            modal === "mini" ||
            modal === "task"
              ? "Name"
              : "Title"}
            <input
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              required
              autoFocus
              placeholder="Be specific."
            />
          </label>

          {["goal", "research", "decision"].includes(
            modal
          ) && (
            <label>
              Description
              <textarea
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                placeholder="Why does this matter?"
              />
            </label>
          )}

          {modal === "goal" && (
            <label>
              Priority
              <select
                value={priority}
                onChange={(event) =>
                  setPriority(event.target.value)
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">
                  Critical
                </option>
              </select>
            </label>
          )}

          {["goal", "task"].includes(modal) && (
            <label>
              Deadline
              <input
                type="date"
                value={deadline}
                onChange={(event) =>
                  setDeadline(event.target.value)
                }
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
                onChange={(event) =>
                  setWeight(event.target.value)
                }
              />
            </label>
          )}
        </Composer>
      )}
    </div>
  );
}
