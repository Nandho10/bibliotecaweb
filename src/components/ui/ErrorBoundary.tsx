import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : "Erro inesperado na interface.";
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("AppErrorBoundary caught error:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6 text-[var(--ink-primary)]">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xl space-y-4">
          <h1 className="font-serif-editorial text-xl font-bold">Algo saiu do esperado</h1>
          <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
            Ocorreu um erro inesperado na tela. Seus dados no Firestore continuam seguros.
          </p>
          {this.state.errorMessage && (
            <pre className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--accent-terracotta)]">
              {this.state.errorMessage}
            </pre>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: "" })}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Tentar continuar
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-press rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      </div>
    );
  }
}
