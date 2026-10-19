"use client";
import { useEffect, useMemo, useState } from "react";
import { localDateKey, type WorkspaceGoal } from "@/lib/calendar";
export function PatternExplorer({ goals }: { goals: WorkspaceGoal[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [days, setDays] = useState("30");
  const [goalId, setGoalId] = useState("all");
  const [selected, setSelected] = useState<string>();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = useMemo(() => {
    const cutoff = to ? new Date(`${to}T12:00:00`) : new Date();
    cutoff.setDate(cutoff.getDate() - Number(days) + 1);
    const lower = from || localDateKey(cutoff);
    const upper = to || localDateKey(new Date());
    return goals
      .filter((g) => goalId === "all" || g.id === goalId)
      .map((goal) => ({
        goal,
        tasks: goal.miniGoals
          .flatMap((m) => m.tasks)
          .filter((task) => {
            if (typeof task.completedAt !== "string") return false;
            const date = new Date(task.completedAt);
            if (!Number.isFinite(date.getTime())) return false;
            const key = localDateKey(date);
            return key >= lower && key <= upper;
          }),
      }));
  }, [goals, days, goalId, from, to]);
  const trend = useMemo(() => {
    const end = to ? new Date(`${to}T12:00:00`) : new Date();
    const start = from
      ? new Date(`${from}T12:00:00`)
      : new Date(
          end.getFullYear(),
          end.getMonth(),
          end.getDate() - Number(days) + 1,
        );
    const span = Math.min(
      365,
      Math.max(
        1,
        Math.floor(
          (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
            Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) /
            86400000,
        ) + 1,
      ),
    );
    const counts = new Map<string, number>();
    for (const row of rows)
      for (const task of row.tasks) {
        const day = localDateKey(new Date(String(task.completedAt)));
        counts.set(day, (counts.get(day) || 0) + 1);
      }
    return Array.from({ length: span }, (_, index) => {
      const date = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + index,
      );
      const key = localDateKey(date);
      return { date: key, count: counts.get(key) || 0 };
    });
  }, [rows, days, from, to]);
  const peak = Math.max(1, ...trend.map((day) => day.count));
  const max = Math.max(1, ...rows.map((row) => row.tasks.length));
  const detail = rows.find((row) => row.goal.id === selected);
  if (!mounted)
    return (
      <section className="pattern-explorer" aria-busy="true">
        Preparing recorded evidence…
      </section>
    );
  return (
    <section className="pattern-explorer">
      <span className="eyebrow">Recorded evidence / Completion by goal</span>
      <h3>A clearer picture.</h3>
      <p>
        Explore completed tasks across your goals. Counts use saved completion
        dates; they are not a measure of effort, wellbeing or a behavioral
        diagnosis.
      </p>
      <div className="pattern-controls">
        <label>
          Window
          <select
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
              setFrom("");
              setTo("");
            }}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label>
          Compare goals
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="all">All goals</option>
            {goals.map((goal) => (
              <option value={goal.id} key={goal.id}>
                {goal.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {from && to && from > to ? (
        <p role="status">Choose an end date on or after the start date.</p>
      ) : (
        <div className="pattern-evidence">
          <div className="completion-trend">
            <span className="eyebrow">Saved completions / day</span>
            <svg
              viewBox="0 0 700 160"
              role="img"
              aria-label="Daily recorded task completions in the selected range"
            >
              <line
                x1="10"
                y1="135"
                x2="690"
                y2="135"
                stroke="currentColor"
                opacity=".15"
              />
              <polyline
                fill="none"
                stroke="#8fabb8"
                strokeWidth="2"
                points={trend
                  .map(
                    (day, index) =>
                      `${10 + (index / Math.max(1, trend.length - 1)) * 680},${135 - (day.count / peak) * 110}`,
                  )
                  .join(" ")}
              />
              {trend
                .filter((day) => day.count > 0)
                .map((day) => {
                  const index = trend.indexOf(day);
                  return (
                    <circle
                      key={day.date}
                      cx={10 + (index / Math.max(1, trend.length - 1)) * 680}
                      cy={135 - (day.count / peak) * 110}
                      r="4"
                      fill="#b69a70"
                    >
                      <title>
                        {day.date}: {day.count} saved completions
                      </title>
                    </circle>
                  );
                })}
            </svg>
            <div className="trend-axis">
              <span>{trend[0]?.date}</span>
              <span>
                Peak: {peak === 1 && !trend.some((day) => day.count) ? 0 : peak}
              </span>
              <span>{trend[trend.length - 1]?.date}</span>
            </div>
            <details>
              <summary>Daily values</summary>
              <ul>
                {trend.map((day) => (
                  <li key={day.date}>
                    {day.date}: {day.count}
                  </li>
                ))}
              </ul>
            </details>
            <p>
              Shows up to 365 days. Zero means no saved completion record;
              reopened work may have its completion date cleared.
            </p>
          </div>
          <div className="pattern-bars">
            {!rows.length && <p>No goals recorded yet.</p>}
            {rows.map((row) => (
              <button
                key={row.goal.id}
                title={`${row.goal.name}: ${row.tasks.length} completed tasks`}
                aria-pressed={selected === row.goal.id}
                onClick={() => setSelected(row.goal.id)}
              >
                <span>{row.goal.name}</span>
                <span className="pattern-track">
                  <i style={{ width: `${(row.tasks.length / max) * 100}%` }} />
                </span>
                <output>{row.tasks.length}</output>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="pattern-detail" aria-live="polite">
        {detail ? (
          <>
            <strong>
              {detail.goal.name} · {detail.tasks.length} completed tasks
            </strong>
            <ul>
              {detail.tasks.map((task) => (
                <li key={task.id}>
                  {task.name} ·{" "}
                  {new Date(String(task.completedAt)).toLocaleDateString()}
                </li>
              ))}
            </ul>
            {!detail.tasks.length && (
              <p>No saved completions in the selected range.</p>
            )}
          </>
        ) : (
          <p>Select a goal to inspect the records behind its count.</p>
        )}
      </div>
    </section>
  );
}
