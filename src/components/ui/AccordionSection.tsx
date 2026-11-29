import type { ReactNode } from "react";

interface AccordionSectionProps {
  open: boolean;
  onToggle: () => void;
  title: ReactNode;
  badge?: ReactNode;
  headerClassName?: string;
  bodyClassName?: string;
  className?: string;
  children: ReactNode;
}

export function AccordionSection({
  open,
  onToggle,
  title,
  badge,
  headerClassName = "",
  bodyClassName = "",
  className = "",
  children,
}: AccordionSectionProps) {
  return (
    <div className={`t-acc ${className}`} data-open={open ? "true" : "false"}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`t-acc-head flex w-full items-center justify-between gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] focus-visible:ring-inset ${headerClassName}`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {title}
          {badge}
        </div>
        <span className="t-acc-chevron shrink-0 text-[var(--ink-muted)]" aria-hidden="true">
          <svg
            viewBox="0 0 16 16"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 6.5L8 10.5L12 6.5" />
          </svg>
        </span>
      </button>
      <div className="t-acc-panel" inert={!open} aria-hidden={!open}>
        <div className={`t-acc-panel-inner ${bodyClassName}`}>{children}</div>
      </div>
    </div>
  );
}
