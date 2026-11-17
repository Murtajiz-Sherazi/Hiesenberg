"use client";
import { useEffect, useState, type ReactNode } from "react";
import { DEMO_QUESTIONS } from "@/application/demo";
export function DemoProfessor({ icon }: { icon: ReactNode }) {
  const [open, setOpen] = useState(false),
    [answer, setAnswer] = useState(DEMO_QUESTIONS[0].answer);
  useEffect(() => {
    const reveal = () => setOpen(true);
    window.addEventListener("heisenberg:professor", reveal);
    return () => window.removeEventListener("heisenberg:professor", reveal);
  }, []);
  return (
    <div className="professor-dock">
      {open && (
        <section
          className="professor-panel"
          id="demo-professor"
          aria-label="Scripted Professor demonstration"
        >
          <header className="professor-header">
            <strong>Professor / Scripted demonstration</strong>
            <button aria-label="Close chat" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          <div className="chat-messages">
            <p className="eyebrow">
              FICTIONAL DATA · NO LIVE AI OR EXECUTED ACTIONS
            </p>
            <p>
              This showcase is scripted and stays in your browser. No messages
              are shared with other visitors.
            </p>
            {DEMO_QUESTIONS.map((item) => (
              <button
                className="button outline"
                key={item.question}
                onClick={() => setAnswer(item.answer)}
              >
                {item.question}
              </button>
            ))}
            <article className="chat-bubble" aria-live="polite">
              {answer.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </article>
            <details>
              <summary>Illustrative action receipt and approval</summary>
              <p>
                SIMULATION ONLY: request deletion → inspect affected records →
                verify Golden Key → approve or reject. No real approval is
                created here.
              </p>
            </details>
          </div>
        </section>
      )}
      <button
        className="professor-launcher"
        aria-expanded={open}
        aria-controls="demo-professor"
        onClick={() => setOpen(!open)}
      >
        {icon}
        <strong>Explore Professor · Scripted demo</strong>
      </button>
    </div>
  );
}
