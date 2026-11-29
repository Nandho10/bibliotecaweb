import { CheckCircle2, AlertTriangle, Info, X, XCircle } from "lucide-react";
import type { ToastMessage } from "../../types/book";

interface ToastContainerProps {
  toasts: Array<ToastMessage & { open: boolean }>;
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
          ) : toast.type === "error" ? (
            <XCircle className="h-4 w-4 shrink-0 text-[var(--accent-terracotta)]" />
          ) : toast.type === "warning" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[var(--accent-slate)]" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className={`t-toast ${toast.open ? "is-open" : ""} pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-xl`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--ink-primary)]">{toast.title}</div>
              {toast.description && (
                <div className="mt-0.5 text-xs text-[var(--ink-muted)] leading-relaxed">
                  {toast.description}
                </div>
              )}
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    onDismiss(toast.id);
                  }}
                  className="mt-2 inline-flex items-center rounded-lg border border-[var(--accent-gold)]/60 bg-[var(--accent-gold-soft)] px-2.5 py-1 text-xs font-bold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dispensar aviso"
              className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
