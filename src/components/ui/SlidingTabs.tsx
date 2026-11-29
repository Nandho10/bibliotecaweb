import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

export interface SlidingTabItem<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
  ariaLabel?: string;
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

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (index + 1) % items.length;
    else if (e.key === "ArrowLeft") nextIdx = (index - 1 + items.length) % items.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = items.length - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    const nextItem = items[nextIdx];
    if (!nextItem) return;
    onChange(nextItem.value);
    tabRefs.current[nextItem.value]?.focus();
  };

  const padClass = size === "sm" ? "px-2.5 py-1 text-xs min-h-[28px]" : "px-3.5 py-1.5 text-xs sm:text-sm min-h-[34px]";

  return (
    <div
      ref={barRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`t-tabs ${className}`}
    >
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {items.map((item, idx) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              tabRefs.current[item.value] = el;
            }}
            type="button"
            role="tab"
            tabIndex={active ? 0 : -1}
            title={item.title}
            aria-label={item.ariaLabel || (typeof item.label !== "string" ? item.title : undefined)}
            aria-selected={active}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`t-tab inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] ${padClass}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
