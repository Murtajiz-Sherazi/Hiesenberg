"use client";
import { useEffect, useMemo, useState } from "react";
type RecordItem = {
  id: string;
  name?: string;
  title?: string;
  status?: string;
  weight?: number;
  pressure?: number;
  createdAt?: string;
  [key: string]: unknown;
};
type Mini = RecordItem & { tasks: RecordItem[] };
type Goal = RecordItem & { miniGoals: Mini[] };
const closed = (item: RecordItem) =>
  ["completed", "done", "cancelled", "skipped", "dead"].includes(
    item.status || "",
  );
export function DigitalClock() {
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="page-date">
      <span>THE PRESENT MOMENT</span>
      <strong>
        {now?.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }) || "—"}
      </strong>
      <time className="digital-clock" suppressHydrationWarning>
        {now?.toLocaleTimeString("en-GB", { hour12: false }) || "--:--:--"}
      </time>
      <small>
        {now ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Local time"}
      </small>
    </div>
  );
}
function remaining(goal: Goal) {
  return closed(goal)
    ? 0
    : goal.miniGoals
        .flatMap((m) => m.tasks)
        .filter((t) => !closed(t))
        .reduce(
          (sum, t) =>
            sum +
            (typeof t.weight === "number" &&
            Number.isFinite(t.weight) &&
            t.weight > 0
              ? t.weight
              : 1),
          0,
        );
}
export function PressurePie({
  title,
  goals,
  onSelect,
}: {
  title: string;
  goals: Goal[];
  onSelect: (id: string) => void;
}) {
  const colors = [
    "#77364b",
    "#b48a48",
    "#557c79",
    "#9e6b7c",
    "#6a688d",
    "#a46b40",
  ];
  const slices = goals
    .map((g) => ({
      goal: g,
      weight: remaining(g),
      value: remaining(g) * (1 + Math.max(0, g.pressure || 0) / 100),
    }))
    .filter((s) => s.value > 0);
  const total = slices.reduce((n, s) => n + s.value, 0);
  let angle = -Math.PI / 2;
  return (
    <article className="panel pressure-overview">
      <span className="eyebrow">WEIGHT OF EXECUTION</span>
      <h2>{title}</h2>
      <p>
        Slice area = remaining task weight × (1 + pressure / 100). Completed,
        skipped and cancelled work contributes no load. Hover to lift; select to
        explore.
      </p>
      {!total ? (
        <p>No weighted work remaining. Create tasks to see the distribution.</p>
      ) : (
        <div className="pressure-layout">
          <svg
            viewBox="0 0 420 280"
            className="pressure-pie"
            role="group"
            aria-label={title}
          >
            {slices.map((s, i) => {
              const start = angle;
              const end = (angle += (s.value / total) * Math.PI * 2);
              const point = (a: number) =>
                `${210 + 170 * Math.cos(a)},${125 + 90 * Math.sin(a)}`;
              const path =
                slices.length === 1
                  ? "M40,125 a170,90 0 1,0 340,0 a170,90 0 1,0 -340,0"
                  : `M210,125 L${point(start)} A170,90 0 ${end - start > Math.PI ? 1 : 0},1 ${point(end)} Z`;
              const label = `${s.goal.name || s.goal.title}: ${Math.round((s.value / total) * 100)}% of load, pressure ${Math.round(s.goal.pressure || 0)}, remaining weight ${s.weight}`;
              return (
                <g
                  className="pie-slice"
                  key={s.goal.id}
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  onClick={() => onSelect(s.goal.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(s.goal.id);
                    }
                  }}
                >
                  <title>{label}</title>
                  <path
                    d={path}
                    fill={colors[i % colors.length]}
                    transform="translate(0 20)"
                    className="pie-depth"
                  />
                  <path
                    d={path}
                    fill={colors[i % colors.length]}
                    stroke="#fff5e5"
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>
          <div className="pie-legend">
            {slices.map((s, i) => (
              <button key={s.goal.id} onClick={() => onSelect(s.goal.id)}>
                <i style={{ background: colors[i % colors.length] }} />
                <span>
                  {s.goal.name || s.goal.title}
                  <small>
                    {Math.round((s.value / total) * 100)}% · pressure{" "}
                    {Math.round(s.goal.pressure || 0)} · weight {s.weight}
                  </small>
                </span>
                <b>↗</b>
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

export { ActivityCalendar } from "./spatial/CalendarStage";
