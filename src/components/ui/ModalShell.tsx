import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { parseCssDurationMs } from "../../lib/cssDuration";

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  maxWidthClass?: string;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  disableClose?: boolean;
}

function getModalCloseDuration(): number {
  return parseCssDurationMs("--modal-close-dur", 150);
}

export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = "max-w-3xl",
  headerExtra,
  footer,
  children,
  disableClose = false,
}: ModalShellProps) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">(open ? "open" : "closed");

  useEffect(() => {
    let rafId = 0;
    let timerId = 0;
    if (open) {
      setMounted(true);
      rafId = requestAnimationFrame(() => {
        rafId = requestAnimationFrame(() => setPhase("open"));
      });
    } else if (mounted) {
      setPhase("closing");
      timerId = window.setTimeout(() => {
        setPhase("closed");
        setMounted(false);
      }, getModalCloseDuration());
    }
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !disableClose) onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, disableClose]);

  if (!mounted) return null;

  const stateClass = phase === "open" ? "is-open" : phase === "closing" ? "is-closing" : "";

  return (
    <div
      className={`t-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5 backdrop-blur-[2px] ${stateClass}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !disableClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`t-modal ${stateClass} relative flex max-h-[92vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2 className="font-serif-editorial text-lg sm:text-xl font-bold leading-tight text-[var(--ink-primary)]">
                {title}
              </h2>
              {subtitle && (
                <div className="mt-0.5 text-xs sm:text-sm text-[var(--ink-muted)]">{subtitle}</div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              disabled={disableClose}
              aria-label="Fechar janela"
              className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-40 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
