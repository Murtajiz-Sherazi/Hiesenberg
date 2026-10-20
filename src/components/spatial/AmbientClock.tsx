"use client";
import { type CSSProperties, useEffect, useState } from "react";
import { useSpatialMotion } from "./SpatialShell";

export function AmbientClock() {
  const { mode } = useSpatialMotion();
  const [now, setNow] = useState<Date>();
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const sync = () => {
      setVisible(!document.hidden);
      if (!document.hidden) setNow(new Date());
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    // CSS animates the full-motion hands; restrained modes only refresh time.
    const timer = mode === "full" ? undefined : window.setInterval(sync, 60000);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [mode]);
  const seconds = now ? now.getSeconds() + now.getMilliseconds() / 1000 : 0;
  const minutes = (now?.getMinutes() ?? 0) + seconds / 60;
  const hours = ((now?.getHours() ?? 0) % 12) + minutes / 60;
  const angle = (value: number) => ({ "--clock-angle": `${value}deg` }) as CSSProperties;
  return (
    <div className="ambient-timepiece" aria-hidden="true" data-running={mode === "full" && visible} style={{ visibility: now ? "visible" : "hidden" }}>
      <svg viewBox="0 0 600 600" focusable="false">
        <circle className="timepiece-rim" cx="300" cy="300" r="282" />
        {Array.from({ length: 60 }, (_, index) => (
          <line key={index} className={index % 5 === 0 ? "timepiece-mark major" : "timepiece-mark"}
            x1="300" y1={index % 5 === 0 ? 35 : 40} x2="300" y2="49" transform={`rotate(${index * 6} 300 300)`} />
        ))}
        <line className="timepiece-hand timepiece-hour" x1="300" y1="310" x2="300" y2="155" style={angle(hours * 30)} />
        <line className="timepiece-hand timepiece-minute" x1="300" y1="320" x2="300" y2="82" style={angle(minutes * 6)} />
        <line className="timepiece-hand timepiece-second" x1="300" y1="345" x2="300" y2="65" style={angle(seconds * 6)} />
        <circle className="timepiece-pin" cx="300" cy="300" r="5" />
      </svg>
    </div>
  );
}
