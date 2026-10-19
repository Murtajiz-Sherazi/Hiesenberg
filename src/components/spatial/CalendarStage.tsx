"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildCalendarEntries,
  calendarDate,
  localDateKey,
  type WorkspaceGoal,
  type WorkspaceRecord,
  type CalendarEntry,
} from "@/lib/calendar";
type Mode = "month" | "week" | "day" | "timeline";
export function ActivityCalendar({
  goals,
  research,
  decisions = [],
  onOpen,
}: {
  goals: WorkspaceGoal[];
  research: WorkspaceRecord[];
  decisions?: WorkspaceRecord[];
  onOpen: (
    goalId: string | undefined,
    id: string,
    section: CalendarEntry["section"],
  ) => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selected, setSelected] = useState(() => localDateKey(new Date()));
  const [mode, setMode] = useState<Mode>("month");
  const [category, setCategory] = useState("All");
  const [direction, setDirection] = useState(1);
  const [reports, setReports] = useState<WorkspaceRecord[]>([]);
  const [error, setError] = useState("");
  const root = useRef<HTMLElement>(null);
  const touch = useRef({ x: 0, y: 0 });
  useEffect(() => {
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      void fetch("/api/reports", { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw Error("Saved reports are unavailable.");
          const data = (await r.json()) as Array<{
            period: string;
            savedAt: string;
          }>;
          if (active) {
            setError("");
            setReports(
              data.map((report) => ({
                id: report.period,
                title: `Report ${report.period}`,
                savedAt: report.savedAt,
              })),
            );
          }
        })
        .catch(() => {
          if (active)
            setError(
              "Saved reports could not be loaded. Other recorded events are still shown.",
            );
        });
    });
    if (root.current) observer.observe(root.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [goals, research, decisions, mounted]);
  const entries = useMemo(
    () => buildCalendarEntries(goals, research, decisions, reports),
    [goals, research, decisions, reports],
  );
  const filtered = entries.filter(
    (e) => category === "All" || e.category === category,
  );
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (start.getDay() + 6) % 7;
  const count = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const chosen = calendarDate(selected);
  const monday = new Date(chosen);
  monday.setDate(chosen.getDate() - ((chosen.getDay() + 6) % 7));
  const dates =
    mode === "week"
      ? Array.from(
          { length: 7 },
          (_, i) =>
            new Date(
              monday.getFullYear(),
              monday.getMonth(),
              monday.getDate() + i,
            ),
        )
      : mode === "day"
        ? [chosen]
        : Array.from(
            { length: count },
            (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1),
          );
  const selectedEntries = filtered.filter((e) => e.date === selected);
  const timeline = filtered.filter((e) =>
    e.date.startsWith(localDateKey(month).slice(0, 7)),
  );
  function shift(amount: number) {
    setDirection(amount);
    if (mode === "week" || mode === "day") {
      const next = new Date(chosen);
      next.setDate(chosen.getDate() + amount * (mode === "week" ? 7 : 1));
      setSelected(localDateKey(next));
      setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    } else {
      const next = new Date(month.getFullYear(), month.getMonth() + amount, 1);
      setMonth(next);
      setSelected(localDateKey(next));
    }
  }
  function open(entry: CalendarEntry) {
    onOpen(entry.goalId, entry.anchor, entry.section);
  }
  if (!mounted)
    return (
      <article className="calendar-stage" aria-busy="true">
        Preparing your calendar in your local timezone…
      </article>
    );
  return (
    <article
      ref={root}
      className={`activity-calendar calendar-stage mode-${mode}`}
    >
      <div className="calendar-heading">
        <div>
          <span className="eyebrow">04 / The architecture of time</span>
          <h2>
            Days with
            <br />
            <em>direction.</em>
          </h2>
          <p>Your work, in time. Every mark belongs to a real record.</p>
        </div>
        <div className="calendar-side">
          <strong className="calendar-year">{month.getFullYear()}</strong>
          <div
            className="calendar-mode"
            role="group"
            aria-label="Calendar view"
          >
            {(["month", "week", "day", "timeline"] as Mode[]).map((view) => (
              <button
                key={view}
                aria-pressed={mode === view}
                onClick={() => setMode(view)}
              >
                {view[0].toUpperCase() + view.slice(1)}
              </button>
            ))}
          </div>
          <label>
            Show events
            <select
              aria-label="Calendar category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {[
                "All",
                "Goal",
                "Milestone",
                "Task",
                "Research",
                "Decision",
                "Report",
              ].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="calendar-controls">
        <button
          aria-label={
            mode === "week"
              ? "Previous week"
              : mode === "day"
                ? "Previous day"
                : "Previous month"
          }
          onClick={() => shift(-1)}
        >
          ←
        </button>
        <h3 aria-live="polite">
          {mode === "day"
            ? chosen.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })
            : mode === "week"
              ? `Week of ${monday.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
              : month.toLocaleDateString("en-GB", {
                  month: "long",
                  year: "numeric",
                })}
        </h3>
        <button
          aria-label={
            mode === "week"
              ? "Next week"
              : mode === "day"
                ? "Next day"
                : "Next month"
          }
          onClick={() => shift(1)}
        >
          →
        </button>
        <button
          onClick={() => {
            setMonth(
              new Date(new Date().getFullYear(), new Date().getMonth(), 1),
            );
            setSelected(localDateKey(new Date()));
          }}
        >
          Today
        </button>
        <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
      </div>
      {error && <p role="status">{error}</p>}
      <div
        className="calendar-surface"
        data-direction={direction}
        onTouchStart={(e) => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current.x;
          const dy = e.changedTouches[0].clientY - touch.current.y;
          if (Math.abs(dx) > 70 && Math.abs(dy) < 35) shift(dx > 0 ? -1 : 1);
        }}
      >
        {mode === "timeline" ? (
          <div className="event-timeline">
            {!timeline.length ? (
              <p>No recorded events in this month.</p>
            ) : (
              timeline.map((e) => (
                <button
                  className="timeline-entry"
                  key={e.id}
                  onClick={() => open(e)}
                >
                  <time>
                    {calendarDate(e.date).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </time>
                  <i />
                  <span>
                    <small>
                      {e.category} / {e.kind}
                    </small>
                    <strong>{e.label.split(" · ")[1]}</strong>
                  </span>
                  <b>↗</b>
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="calendar-grid">
            {mode !== "day" &&
              ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <strong key={d}>{d}</strong>
              ))}
            {mode === "month" &&
              Array.from({ length: offset }, (_, i) => (
                <span className="calendar-blank" key={`blank-${i}`} />
              ))}
            {dates.map((date) => {
              const key = localDateKey(date);
              const events = filtered.filter((e) => e.date === key);
              return (
                <button
                  key={key}
                  className={`calendar-day ${selected === key ? "selected" : ""} ${key === localDateKey(new Date()) ? "today" : ""}`}
                  aria-pressed={selected === key}
                  aria-label={`${key}, ${events.length} recorded events`}
                  onClick={() => setSelected(key)}
                >
                  <b>{date.getDate()}</b>
                  {events.slice(0, mode === "day" ? 20 : 3).map((e) => (
                    <span
                      className={`calendar-sticker category-${e.category.toLowerCase()}`}
                      key={e.id}
                    >
                      {e.label}
                    </span>
                  ))}
                  {events.length > (mode === "day" ? 20 : 3) && (
                    <small>
                      +{events.length - (mode === "day" ? 20 : 3)} more
                    </small>
                  )}
                </button>
              );
            })}
            {mode === "month" &&
              Array.from(
                { length: (7 - ((offset + count) % 7)) % 7 },
                (_, i) => <span className="calendar-blank" key={`end-${i}`} />,
              )}
          </div>
        )}
      </div>
      <div className="calendar-agenda" aria-live="polite">
        <div>
          <span className="eyebrow">The day's record</span>
          <h3>
            {chosen.toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h3>
        </div>
        <div>
          {!selectedEntries.length ? (
            <p>No recorded events on this date. Room for possibility.</p>
          ) : (
            selectedEntries.map((e) => (
              <button
                className="calendar-event"
                key={e.id}
                onClick={() => open(e)}
              >
                <span>{e.label}</span>
                <small>Open record ↗</small>
              </button>
            ))
          )}
        </div>
      </div>
      <p className="calendar-footnote">
        Dates follow the timezone shown above. Deadlines are planned; creation,
        start and completion are saved facts. Missing history is never inferred.
      </p>
    </article>
  );
}
