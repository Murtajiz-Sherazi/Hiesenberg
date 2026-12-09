"use client";
import { useAccount } from "@/components/AccountIdentity";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";

export type MotionMode = "full" | "reduced" | "minimal";
const MotionContext = createContext({
  mode: "minimal" as MotionMode,
  trail: true,
  setMode: (_value: MotionMode) => {},
  setTrail: (_value: boolean) => {},
});
export function useSpatialMotion() {
  return useContext(MotionContext);
}
export function SpatialProvider({ children }: { children: ReactNode }) {
  const account=useAccount();
  const storageKey=(name:string)=>`heisenberg.${account?.id}.${name}`;
  const [mode, setMode] = useState<MotionMode>("minimal");
  const [trail, setTrail] = useState(false);
  const manual = useRef(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    try {
      const storage=account?.account_type==="DEMO"?sessionStorage:localStorage;
      const saved = account ? storage.getItem(storageKey("motion")) ?? (account.id==="owner"?storage.getItem("heisenberg.motion"):null) : null;
      manual.current=false;
      if (saved === "full" || saved === "reduced" || saved === "minimal") {
        manual.current = true;
        setMode(saved);
      } else setMode(media.matches ? "minimal" : "full");
      setTrail(Boolean(account && storage.getItem(storageKey("trail")) === "on"));
    } catch {
      setMode(media.matches ? "minimal" : "full");
    }
    const sync = () => {
      if (!manual.current) setMode(media.matches ? "minimal" : "full");
    };
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [account?.id]);
  useEffect(() => {
    document.documentElement.dataset.motion = mode;
    return () => {
      delete document.documentElement.dataset.motion;
    };
  }, [mode]);
  function saveMode(value: MotionMode) {
    manual.current = true;
    setMode(value);
    try {
      if(account)(account.account_type==="DEMO"?sessionStorage:localStorage).setItem(storageKey("motion"), value);
    } catch {}
  }
  function saveTrail(value: boolean) {
    setTrail(value);
    try {
      if(account)(account.account_type==="DEMO"?sessionStorage:localStorage).setItem(storageKey("trail"), value ? "on" : "off");
    } catch {}
  }
  return (
    <MotionContext.Provider
      value={{ mode, trail, setMode: saveMode, setTrail: saveTrail }}
    >
      {children}
      <FocusCalm />
      <CursorParticleField />
    </MotionContext.Provider>
  );
}
function FocusCalm() {
  useEffect(() => {
    const update = () => {
      document.documentElement.dataset.focus = String(
        Boolean(
          document.querySelector(".professor-panel") ||
            document.activeElement?.closest(
              "input,textarea,select,[contenteditable],.modal-card",
            ),
        ),
      );
    };
    const blur = () => requestAnimationFrame(update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", blur);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", blur);
    };
  }, []);
  return null;
}
export function MotionSettings() {
  const { mode, trail, setMode, setTrail } = useSpatialMotion();
  return (
    <section className="panel motion-settings">
      <span className="eyebrow">Your environment</span>
      <h3>Find your pace.</h3>
      <p>
        Motion follows your system preference until you choose a mode. Full
        motion enables 3D; minimal motion keeps the lightweight view. Your choice
        is saved on this device.
      </p>
      <label>
        Animation intensity
        <select
          aria-label="Animation intensity"
          value={mode}
          onChange={(e) => setMode(e.target.value as MotionMode)}
        >
          <option value="full">Full motion</option>
          <option value="reduced">Reduced motion</option>
          <option value="minimal">Minimal motion</option>
        </select>
      </label>
      <label className="switch-label">
        <input
          type="checkbox"
          checked={trail}
          onChange={(e) => setTrail(e.target.checked)}
        />{" "}
        Cursor particle trail
      </label>
      <small>
        Trail is available with full motion and a mouse. It pauses during
        editing and conversations.
      </small>
    </section>
  );
}
function CursorParticleField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { mode, trail } = useSpatialMotion();
  useEffect(() => {
    if (mode !== "full" || !trail || !matchMedia("(pointer:fine)").matches)
      return;
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (!surface || !ctx) return;
    let frame = 0;
    let lastX = 0,
      lastY = 0;
    let active = false;
    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      size: number;
    }> = [];
    const resize = () => {
      surface.width = innerWidth;
      surface.height = innerHeight;
    };
    resize();
    const draw = () => {
      ctx.clearRect(0, 0, surface.width, surface.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.93;
        p.vy *= 0.93;
        p.life -= 0.035;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life * 0.45;
        ctx.fillStyle = i % 3 ? "#8fabb8" : "#b69a70";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      if (particles.length) frame = requestAnimationFrame(draw);
      else {
        frame = 0;
        active = false;
      }
    };
    const stop = () => {
      particles.length = 0;
      cancelAnimationFrame(frame);
      frame = 0;
      active = false;
      ctx.clearRect(0, 0, surface.width, surface.height);
    };
    const move = (event: PointerEvent) => {
      const element = event.target instanceof Element ? event.target : null;
      if (
        event.pointerType !== "mouse" ||
        document.hidden ||
        document.documentElement.dataset.focus === "true" ||
        element?.closest(
          "input,textarea,select,[contenteditable],.modal-card,.professor-panel",
        ) ||
        window.getSelection()?.toString()
      ) {
        stop();
        lastX = event.clientX;
        lastY = event.clientY;
        return;
      }
      const dx = event.clientX - lastX,
        dy = event.clientY - lastY;
      const speed = Math.min(30, Math.hypot(dx, dy));
      for (let i = 0; i < Math.min(4, 1 + Math.floor(speed / 8)); i++) {
        particles.push({
          x: event.clientX - (dx * i) / 5,
          y: event.clientY - (dy * i) / 5,
          vx: -dx * 0.025,
          vy: -dy * 0.025,
          life: 1,
          size: 1 + speed / 16,
        });
      }
      if (particles.length > 64) particles.splice(0, particles.length - 64);
      lastX = event.clientX;
      lastY = event.clientY;
      if (!active) {
        active = true;
        frame = requestAnimationFrame(draw);
      }
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", stop);
    document.addEventListener("pointerleave", stop);
    return () => {
      stop();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", stop);
      document.removeEventListener("pointerleave", stop);
    };
  }, [mode, trail]);
  return (
    <canvas ref={canvas} className="cursor-particles" aria-hidden="true" />
  );
}

export function ChapterMenu({
  items,
  active,
  onNavigate,
}: {
  items: Array<{ id: string; label: string }>;
  active: string;
  onNavigate: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else dialog.current?.showModal();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  return (
    <>
      <button
        className="chapter-trigger"
        onClick={() => {
          setQuery("");
          dialog.current?.showModal();
        }}
        aria-label="Open chapter menu"
      >
        Explore <span>Ctrl K</span>
      </button>
      <dialog className="chapter-menu" ref={dialog}>
        <div className="modal-heading">
          <h2>Your workspace.</h2>
          <button
            className="icon-button"
            aria-label="Close chapter menu"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <input
          autoFocus
          aria-label="Find a chapter"
          placeholder="Where would you like to go?"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chapter-results">
          {items
            .filter((item) =>
              item.label.toLowerCase().includes(query.toLowerCase()),
            )
            .map((item, index) => (
              <button
                key={item.id}
                aria-current={active === item.id ? "location" : undefined}
                onClick={() => {
                  onNavigate(item.id);
                  dialog.current?.close();
                }}
              >
                <small>{String(index + 1).padStart(2, "0")}</small>
                {item.label}
                <span>↗</span>
              </button>
            ))}
        </div>
      </dialog>
    </>
  );
}
function PointerDepth() {
  const { mode } = useSpatialMotion();
  useEffect(() => {
    if (mode !== "full" || !matchMedia("(pointer:fine)").matches) return;
    let frame = 0;
    let last: HTMLElement | null = null;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (last) {
        last.style.removeProperty("--pointer-x");
        last.style.removeProperty("--pointer-y");
        last = null;
      }
    };
    const move = (event: PointerEvent) => {
      if (event.buttons || document.documentElement.dataset.focus === "true") {
        reset();
        return;
      }
      const element =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(
              ".goal-card,.calendar-day,.arrival-actions .button",
            )
          : null;
      if (element !== last) reset();
      if (!element) return;
      last = element;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = element.getBoundingClientRect();
        element.style.setProperty(
          "--pointer-x",
          String((event.clientX - box.left) / box.width - 0.5),
        );
        element.style.setProperty(
          "--pointer-y",
          String((event.clientY - box.top) / box.height - 0.5),
        );
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", reset);
    return () => {
      cancelAnimationFrame(frame);
      reset();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", reset);
    };
  }, [mode]);
  return null;
}
export function SpatialChoreography() {
  const { mode } = useSpatialMotion();
  useEffect(() => {
    const sections =
      document.querySelectorAll<HTMLElement>(".workspace-section");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle(
            "chapter-visible",
            entry.isIntersecting,
          );
          if (
            entry.isIntersecting &&
            mode === "full" &&
            document.documentElement.dataset.focus !== "true"
          )
            entry.target.animate(
              [
                { opacity: 0.65, transform: "translateY(32px)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              { duration: 650, easing: "cubic-bezier(.22,1,.36,1)" },
            );
        }
      },
      { threshold: 0, rootMargin: "0px 0px -8% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [mode]);
  return <PointerDepth />;
}
