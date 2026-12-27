import { useState, type FormEvent } from "react";
import confetti from "canvas-confetti";
import { Award, Flame, PlusCircle, Trash2 } from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { ModalShell } from "../ui/ModalShell";
import {
  calculateReadingStreak,
  getGamificationBadges,
  parsePageNumber,
} from "../../lib/bookUtils";
import type { Book, ReadingSession } from "../../types/book";

interface ReadingJournalModalProps {
  book: Book | null;
  onClose: () => void;
  onUpdateBook: (bookId: string, patch: Record<string, unknown>) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

export function ReadingJournalModal({
  book,
  onClose,
  onUpdateBook,
  onNotify,
}: ReadingJournalModalProps) {
  const [dateVal, setDateVal] = useState(() => new Date().toISOString().split("T")[0]);
  const [pageVal, setPageVal] = useState("");
  const [notesVal, setNotesVal] = useState("");
  const [saving, setSaving] = useState(false);

  if (!book) {
    return <ModalShell open={false} onClose={onClose} title="" children={null} />;
  }

  const totalPages = parsePageNumber(book.pages);
  const currentPages = book.paginas_lidas || 0;
  const pct = totalPages > 0 ? Math.min(100, Math.round((currentPages / totalPages) * 100)) : currentPages > 0 ? 100 : 0;
  const sessions = [...(book.reading_sessions || [])].sort((a, b) =>
    (b.date || "").localeCompare(a.date || "")
  );
  const streak = calculateReadingStreak(sessions);
  const badges = getGamificationBadges(book, sessions, currentPages, totalPages);

  const avgPages =
    sessions.length > 0
      ? Math.max(
          1,
          Math.round(
            sessions.reduce((s, item) => s + (parseInt(String(item.pages_read), 10) || 0), 0) /
              sessions.length
          )
        )
      : 0;
  const estDays =
    avgPages > 0 && totalPages > currentPages
      ? Math.ceil((totalPages - currentPages) / avgPages)
      : 0;

  const handleAddSession = async (e: FormEvent) => {
    e.preventDefault();
    const parsedPage = parseInt(pageVal, 10);
    if (!dateVal || Number.isNaN(parsedPage) || parsedPage < 1) {
      onNotify("warning", "Dados incompletos", "Informe a data e a página em que você parou.");
      return;
    }

    const finalPage = totalPages > 0 && parsedPage > totalPages ? totalPages : parsedPage;
    const pagesReadInSession = Math.max(1, finalPage - currentPages);
    const newSession: ReadingSession = {
      date: dateVal,
      page_reached: finalPage,
      pages_read: pagesReadInSession,
      notes: notesVal.trim(),
      timestamp: new Date().toISOString(),
    };
    const nextSessions = [...(book.reading_sessions || []), newSession];
    const isFinished = totalPages > 0 && finalPage >= totalPages;

    const patch: Record<string, unknown> = {
      paginas_lidas: finalPage,
      reading_sessions: nextSessions,
      "raw_data.Páginas Lidas": finalPage,
      "raw_data.reading_sessions": nextSessions,
    };
    if (isFinished && book.status !== "Lido") {
      patch.status = "Lido";
      patch["raw_data.Status"] = "Lido";
    } else if (!isFinished && (!book.status || book.status === "Aguardando" || book.status === "Wishlist")) {
      patch.status = "Lendo";
      patch["raw_data.Status"] = "Lendo";
    }

    setSaving(true);
    try {
      await onUpdateBook(book.id, patch);
      setNotesVal("");
      setPageVal(String(finalPage));
      if (isFinished) {
        confetti({ particleCount: 110, spread: 70, origin: { y: 0.6 } });
        onNotify("success", "Obra concluída!", "O livro foi marcado automaticamente como Lido.");
      } else {
        onNotify("success", `Avanço salvo (+${pagesReadInSession} págs)`);
      }
    } catch (err) {
      onNotify("error", "Erro ao salvar avanço", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSession = async (sortedIdx: number) => {
    const next = [...sessions];
    next.splice(sortedIdx, 1);
    const maxPage = next.reduce((m, s) => Math.max(m, parseInt(String(s.page_reached), 10) || 0), 0);
    try {
      await onUpdateBook(book.id, {
        paginas_lidas: maxPage,
        reading_sessions: next,
        "raw_data.Páginas Lidas": maxPage,
        "raw_data.reading_sessions": next,
      });
      onNotify("info", "Sessão removida do histórico");
    } catch (err) {
      onNotify("error", "Erro ao excluir sessão", (err as Error).message);
    }
  };

  return (
    <ModalShell
      open={Boolean(book)}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      icon={<AppIcon name="progresso" size="lg" />}
      title="Diário de Leitura & Conquistas"
      subtitle={`${book.title} · ${book.authors || "Autor não informado"}`}
    >
      <div className="space-y-5">
        {/* Progress Overview */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-serif-editorial tabular-nums text-2xl font-bold text-[var(--ink-primary)]">
                {currentPages}{" "}
                <span className="font-sans text-sm font-normal text-[var(--ink-muted)]">
                  / {totalPages > 0 ? `${totalPages} págs` : "?"} ({pct}%)
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)]">
                {estDays > 0
                  ? `Média de ~${avgPages} pág/sessão · faltam cerca de ${estDays} sessão(ões)`
                  : pct >= 100
                    ? "Obra concluída!"
                    : "Registre sua leitura de hoje para acompanhar seu ritmo."}
              </div>
            </div>
            {streak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-gold)]">
                <Flame className="h-3.5 w-3.5" />
                {streak} dia(s) seguidos
              </span>
            )}
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="progress-fill h-full rounded-full bg-[var(--accent-pine)]"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Log Session Form */}
        <form onSubmit={handleAddSession} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Registrar Avanço de Hoje
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Data</label>
              <input
                type="date"
                value={dateVal}
                onChange={(e) => setDateVal(e.target.value)}
                className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--ink-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Página atual {totalPages > 0 ? `(máx. ${totalPages})` : ""}
              </label>
              <input
                type="number"
                min={1}
                max={totalPages > 0 ? totalPages : undefined}
                value={pageVal}
                onChange={(e) => setPageVal(e.target.value)}
                placeholder={currentPages > 0 ? `Última: ${currentPages}` : "Ex: 42"}
                className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--ink-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Nota ou trecho marcante (opcional)
            </label>
            <input
              type="text"
              value={notesVal}
              onChange={(e) => setNotesVal(e.target.value)}
              placeholder="Impressões rápidas da leitura de hoje..."
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--ink-primary)]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            {saving ? "Salvando..." : "Salvar Avanço"}
          </button>
        </form>

        {/* Badges */}
        <div>
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <Award className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Conquistas ({badges.filter((b) => b.unlocked).length}/{badges.length})
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {badges.map((b) => (
              <div
                key={b.id}
                className={`rounded-xl border p-3 text-center ${
                  b.unlocked
                    ? "border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 opacity-55"
                }`}
              >
                <div className="text-xs font-bold text-[var(--ink-primary)]">{b.title}</div>
                <div className="mt-1 text-[10.5px] leading-snug text-[var(--ink-muted)]">{b.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* History Timeline */}
        <div>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Histórico de Sessões ({sessions.length})
          </h3>
          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-5 text-center text-xs text-[var(--ink-muted)]">
              Nenhuma sessão registrada ainda.
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((s, idx) => (
                <div
                  key={`${s.date}_${s.page_reached}_${idx}`}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="tabular-nums text-[var(--ink-primary)]">
                        {s.date ? s.date.split("-").reverse().join("/") : "-"}
                      </strong>
                      <span className="tabular-nums rounded-full bg-[var(--accent-pine-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-pine)]">
                        +{s.pages_read || 0} págs
                      </span>
                      <span className="tabular-nums text-[var(--ink-muted)]">
                        (até pág. {s.page_reached})
                      </span>
                    </div>
                    {s.notes && (
                      <p className="mt-1 italic text-[var(--ink-secondary)]">“{s.notes}”</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSession(idx)}
                    aria-label="Excluir sessão"
                    className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--accent-terracotta)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
