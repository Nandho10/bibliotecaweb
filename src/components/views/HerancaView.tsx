import { useMemo, useState } from "react";
import {
  BookMarked,
  CheckCircle2,
  Filter,
  Hourglass,
  Lightbulb,
  ListOrdered,
  Sparkles,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import {
  formatCurrencyBRL,
  getBookHerancaYearNum,
  HERANCA_ANO_CANONICAL,
  HERANCA_PHASES_META,
  isBookAcquiredInHeranca,
} from "../../lib/bookUtils";
import type { Book } from "../../types/book";

interface HerancaViewProps {
  allBooks: Book[];
  onShowDetails: (book: Book) => void;
  onFilterByPhase: (faseId: string) => void;
  onOpenHerancaDica: (book: Book) => void;
  onMarkAcquired: (book: Book) => void;
  onExportLivroTombo: () => void;
  onOpenHerancaImport: () => void;
  onOpenPrioritySync: () => void;
}

export function HerancaView({
  allBooks,
  onShowDetails,
  onFilterByPhase,
  onOpenHerancaDica,
  onMarkAcquired,
  onExportLivroTombo,
  onOpenHerancaImport,
  onOpenPrioritySync,
}: HerancaViewProps) {
  const [selectedYear, setSelectedYear] = useState(1);

  const summary = useMemo(() => {
    const herancaBooks = allBooks.filter(
      (b) => b.heranca_fase || b.heranca_ano || b.heranca_motivo
    );
    const acquired = herancaBooks.filter(isBookAcquiredInHeranca);
    const totalInvested = acquired.reduce((acc, b) => {
      const n =
        typeof b.preco === "number"
          ? b.preco
          : parseFloat(String(b.preco || "").replace("R$", "").replace(/\s/g, "").replace(",", "."));
      return acc + (Number.isNaN(n) ? 0 : n);
    }, 0);

    const byPhase = HERANCA_PHASES_META.map((meta) => {
      const inPhase = herancaBooks.filter((b) => b.heranca_fase === meta.id);
      const acqInPhase = inPhase.filter(isBookAcquiredInHeranca).length;
      const pct = Math.min(100, Math.round((acqInPhase / meta.target) * 100));
      return { ...meta, total: inPhase.length, acquired: acqInPhase, pct };
    });

    const yearBooks = herancaBooks
      .filter((b) => getBookHerancaYearNum(b) === selectedYear)
      .sort(
        (a, b) =>
          (parseInt(String(a.heranca_ordem), 10) || 99) -
          (parseInt(String(b.heranca_ordem), 10) || 99)
      );

    return {
      herancaBooks,
      acquiredCount: acquired.length,
      totalTarget: 840,
      overallPct: Math.min(100, Math.round((acquired.length / 840) * 100)),
      totalInvested,
      byPhase,
      yearBooks,
    };
  }, [allBooks, selectedYear]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-[var(--accent-gold)]/45 bg-[#181C20] p-6 text-[#F6F3EC] shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex max-w-2xl items-start gap-3.5">
            <AppIcon name="progresso" size="2xl" className="mt-0.5 ring-white/20" />
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                <Hourglass className="h-4 w-4" />
                Jornada 35 Anos · 2026–2061
              </div>
              <h2 className="font-serif-editorial mt-1 text-2xl sm:text-3xl font-bold text-white">
                Biblioteca de Herança Familiar
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-white/75 leading-relaxed">
                840 obras curadas em 7 fases para atravessar gerações — acompanhando aquisições, selos de qualidade física e o Livro-Tombo da família.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportLivroTombo}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#181C20] hover:bg-[var(--accent-gold-hover)] cursor-pointer"
            >
              <BookMarked className="h-4 w-4" />
              Livro-Tombo (PDF)
            </button>
            <button
              type="button"
              onClick={onOpenPrioritySync}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-gold)]/55 bg-[var(--accent-gold)]/15 px-4 py-2 text-xs font-bold text-[#F5D68B] hover:bg-[var(--accent-gold)]/25 cursor-pointer"
            >
              <ListOrdered className="h-4 w-4 text-[var(--accent-gold)]" />
              Prioridades (Top 100)
            </button>
            <button
              type="button"
              onClick={onOpenHerancaImport}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
              Importar Plano
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-white/60">Adquiridos no Plano</div>
            <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-[var(--accent-gold)]">
              {summary.acquiredCount} <span className="text-sm font-sans font-normal text-white/60">/ {summary.totalTarget}</span>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-white/60">Vinculados no Acervo</div>
            <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-white">
              {summary.herancaBooks.length}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-white/60">Investimento Registrado</div>
            <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-[#88D8C0]">
              {summary.totalInvested > 0 ? formatCurrencyBRL(summary.totalInvested) : "R$ 0,00"}
            </div>
          </div>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-[var(--accent-gold)] transition-[width] duration-500"
            style={{ width: `${summary.overallPct}%` }}
          />
        </div>
      </section>

      {/* 7 Phase Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {summary.byPhase.map((phase) => (
          <div
            key={phase.id}
            className="flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                  {phase.id} · {phase.years}
                </div>
                <h3 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                  {phase.shortTitle}
                </h3>
              </div>
              <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-bold text-[var(--ink-primary)]">
                {phase.acquired}/{phase.target}
              </span>
            </div>
            <p className="mt-2 flex-1 text-xs text-[var(--ink-muted)] leading-relaxed">
              {phase.desc}
            </p>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent-pine)]"
                style={{ width: `${phase.pct}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="tabular-nums text-[var(--ink-muted)]">{phase.pct}% concluído</span>
              <button
                type="button"
                onClick={() => onFilterByPhase(phase.id)}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-pine)] hover:underline cursor-pointer"
              >
                <Filter className="h-3 w-3" />
                Ver na estante
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* Year-by-Year Curated Checklist */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h3 className="font-serif-editorial text-xl font-bold text-[var(--ink-primary)]">
              Cronograma Anual da Herança
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              {HERANCA_ANO_CANONICAL[selectedYear]}
            </p>
          </div>
          <select
            aria-label="Selecionar ano do plano"
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            className="h-9 max-w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
          >
            {Object.entries(HERANCA_ANO_CANONICAL).map(([num, label]) => (
              <option key={num} value={num}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {summary.yearBooks.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
            Nenhum livro vinculado a este ano ainda. Use <strong>Importar Plano</strong> acima para carregar as obras no Firestore.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border-hairline)]">
            {summary.yearBooks.map((book, idx) => {
              const acquired = isBookAcquiredInHeranca(book);
              const dica = book.heranca_dica_info;
              return (
                <div
                  key={book.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="tabular-nums mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] font-bold text-[var(--ink-muted)]">
                      {book.heranca_ordem || idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onShowDetails(book)}
                          className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)] hover:text-[var(--accent-gold)] text-left cursor-pointer"
                        >
                          {book.title}
                        </button>
                        {book.heranca_papel && (
                          <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-muted)]">
                            {book.heranca_papel}
                          </span>
                        )}
                        {dica?.prioridade && (
                          <button
                            type="button"
                            onClick={() => onOpenHerancaDica(book)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-gold)] cursor-pointer"
                          >
                            <Lightbulb className="h-3 w-3" />
                            Prioridade #{dica.prioridade}
                          </button>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {book.authors}
                        {book.heranca_motivo && (
                          <span className="ml-2 italic text-[var(--ink-secondary)]">
                            — “{book.heranca_motivo}”
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {acquired ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-pine-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-pine)]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        No Acervo
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMarkAcquired(book)}
                        className="btn-press rounded-full border border-[var(--accent-pine)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-bold text-[var(--accent-pine)] hover:bg-[var(--accent-pine)] hover:text-white cursor-pointer"
                      >
                        Marcar adquirido
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
