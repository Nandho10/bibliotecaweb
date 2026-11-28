import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

export interface SlidingTabItem<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

interface SlidingTabsProps<T extends string> {
  items: SlidingTabItem<T>[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  size?: "sm" | "md";
  ariaLabel?: string;
}

export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  className = "",
  size = "md",
  ariaLabel = "Alternar opções",
}: SlidingTabsProps<T>) {
  const barRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasPainted = useRef(false);

  const movePill = useCallback(
    (animate: boolean) => {
      const pill = pillRef.current;
      const tab = tabRefs.current[value];
      if (!pill || !tab) return;

      if (!animate) {
        const prev = pill.style.transition;
        pill.style.transition = "none";
        pill.style.transform = `translateX(${tab.offsetLeft}px)`;
        pill.style.width = `${tab.offsetWidth}px`;
        void pill.offsetWidth;
        pill.style.transition = prev;
      } else {
        pill.style.transform = `translateX(${tab.offsetLeft}px)`;
        pill.style.width = `${tab.offsetWidth}px`;
      }
    },
    [value]
  );

  useLayoutEffect(() => {
    movePill(hasPainted.current);
    hasPainted.current = true;
  }, [movePill, items.length]);

  useEffect(() => {
    const onResize = () => movePill(false);
    window.addEventListener("resize", onResize);
    const raf = requestAnimationFrame(() => movePill(false));
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [movePill]);

  const padClass = size === "sm" ? "px-2.5 py-1 text-xs min-h-[28px]" : "px-3.5 py-1.5 text-xs sm:text-sm min-h-[34px]";

  return (
    <div
      ref={barRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`t-tabs ${className}`}
    >
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              tabRefs.current[item.value] = el;
            }}
            type="button"
            role="tab"
            title={item.title}
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={`t-tab inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold ${padClass}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
