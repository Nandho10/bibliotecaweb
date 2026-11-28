import { useEffect, useMemo, useRef } from "react";

interface ThinkingStatusProps {
  states: string[];
  className?: string;
}

export function ThinkingStatus({ states, className = "" }: ThinkingStatusProps) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const longest = useMemo(
    () => states.reduce((a, b) => (b.length > a.length ? b : a), states[0] || ""),
    [states]
  );

  useEffect(() => {
    const box = boxRef.current;
    if (!box || states.length === 0) return;

    // Reset live spans except sizer
    box.querySelectorAll(".t-think-text").forEach((n) => n.remove());

    let live = document.createElement("span");
    live.className = "t-think-text";
    live.textContent = states[0];
    live.setAttribute("data-text", states[0]);
    box.appendChild(live);

    if (states.length === 1) return;

    const ms = (name: string, fb: number) => {
      const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
      return Number.isFinite(v) ? v : fb;
    };

    let idx = 0;
    let alive = true;
    const timers: number[] = [];

    const cycle = () => {
      const tHold = window.setTimeout(() => {
        if (!alive || !boxRef.current) return;
        const swap = ms("--think-swap", 150);
        const gap = ms("--think-gap", 50);
        const leaving = live;
        idx = (idx + 1) % states.length;

        leaving.classList.add("is-exit");

        const next = document.createElement("span");
        next.className = "t-think-text is-enter-start";
        next.textContent = states[idx];
        next.setAttribute("data-text", states[idx]);
        box.appendChild(next);
        live = next;

        const release = () => {
          if (!alive) return;
          void next.offsetWidth;
          next.classList.remove("is-enter-start");
        };

        if (gap > 0) {
          timers.push(window.setTimeout(release, gap));
        } else {
          release();
        }

        timers.push(
          window.setTimeout(() => {
            leaving.remove();
            if (alive) cycle();
          }, swap + gap)
        );
      }, ms("--think-hold", 2000));
      timers.push(tHold);
    };

    cycle();

    return () => {
      alive = false;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [states]);

  return (
    <span ref={boxRef} className={`t-think font-medium ${className}`} role="status" aria-live="polite">
      <span className="t-think-sizer" aria-hidden="true">
        {longest}
      </span>
    </span>
  );
}
