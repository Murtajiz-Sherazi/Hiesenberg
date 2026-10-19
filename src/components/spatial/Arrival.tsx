"use client";
import dynamic from "next/dynamic";
import { DigitalClock } from "../WorkspaceOverview";
import type { ProfessorState } from "./ProfessorScene";
const Scene = dynamic(
  () => import("./ProfessorScene").then((module) => module.ProfessorScene),
  {
    ssr: false,
    loading: () => (
      <div className="scene-loading" role="status">
        Preparing your environment…
      </div>
    ),
  },
);
export function Arrival({
  state,
  taskCount,
  goalCount,
  priority,
  onGoals,
}: {
  state: ProfessorState;
  taskCount: number;
  goalCount: number;
  priority?: string;
  onGoals: () => void;
}) {
  return (
    <section className="arrival" aria-label="Arrival">
      <div className="arrival-meta">
        <span className="eyebrow">A private space for a deliberate life.</span>
        <DigitalClock />
      </div>
      <div className="arrival-stage">
        <div className="arrival-copy">
          <span className="arrival-greeting">Welcome back.</span>
          <h1>
            Intention,
            <br />
            <em>into reality.</em>
          </h1>
          <p>
            A clear mind. A meaningful direction.
            <br />A little more progress, every day.
          </p>
          <div className="arrival-actions">
            <button
              className="button primary"
              onClick={() =>
                window.dispatchEvent(new Event("heisenberg:professor"))
              }
            >
              Begin with Professor <span>↗</span>
            </button>
            <button className="text-action" onClick={onGoals}>
              Enter your workspace <span>↓</span>
            </button>
          </div>
          <div className="arrival-priority">
            <span className="priority-marker" />
            <div>
              <small>Your next move</small>
              <strong>{priority || "Choose one meaningful commitment."}</strong>
            </div>
          </div>
        </div>
        <Scene state={state} />
      </div>
      <div className="arrival-footer">
        <span>01 — The present moment</span>
        <p>
          <b>{goalCount}</b> goals in your orbit <span>/</span>{" "}
          <b>{taskCount}</b> tasks awaiting action
        </p>
        <button onClick={onGoals} aria-label="Scroll to your goals">
          Scroll to explore <span>↓</span>
        </button>
      </div>
    </section>
  );
}
