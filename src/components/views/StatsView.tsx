import { useMemo, useState } from "react";
import { BookOpen, Globe2, Layers, Pencil, Trophy, Users } from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { CountryBadge } from "../ui/CountryBadge";
import { parsePageNumber } from "../../lib/bookUtils";
import type { Book } from "../../types/book";

interface StatsViewProps {
  books: Book[];
}

export function StatsView({ books }: StatsViewProps) {
  const currentYear = new Date().getFullYear();
  const [readingGoal, setReadingGoal] = useState<number>(() =>
    parseInt(localStorage.getItem(`readingGoal_${currentYear}`) || "15", 10) || 15
  );
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(readingGoal));

  const stats = useMemo(() => {
    let totalPages = 0;
    let readPages = 0;
    let unreadPages = 0;
    let readBooks = 0;
    let readingBooks = 0;
    let unreadBooks = 0;
    let maleAuthors = 0;
    let femaleAuthors = 0;
    let otherAuthors = 0;
    let booksReadThisYear = 0;
    let pagesReadThisYear = 0;

    const genreCounts = new Map<string, number>();
    const countryCounts = new Map<string, number>();
    const formatCounts = new Map<string, number>();

    for (const b of books) {
      const p = parsePageNumber(b.pages);
      totalPages += p;
      if (b.status === "Lido") {
        readPages += p;
        readBooks++;
        const readYear = String(b.ano_leitura || "");
        if (readYear.includes(String(currentYear))) {
          booksReadThisYear++;
          pagesReadThisYear += p;
        }
      } else if (b.status === "Lendo") {
        unreadPages += p;
        readingBooks++;
      } else {
        unreadPages += p;
        unreadBooks++;
      }

      const g = (b.genero_autor || "").toLowerCase();
      if (g.includes("masculino") || g.includes("homem")) maleAuthors++;
      else if (g.includes("feminino") || g.includes("mulher")) femaleAuthors++;
      else otherAuthors++;

      const lit = b.genre || "Não Classificado";
      genreCounts.set(lit, (genreCounts.get(lit) || 0) + 1);

      if (b.pais) {
        countryCounts.set(b.pais, (countryCounts.get(b.pais) || 0) + 1);
      }

      const fmt = b.formato || "Não informado";
      formatCounts.set(fmt, (formatCounts.get(fmt) || 0) + 1);
    }

    if (booksReadThisYear === 0 && readBooks > 0) {
      booksReadThisYear = readBooks;
      pagesReadThisYear = readPages;
    }

    const topGenres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topCountries = [...countryCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topFormats = [...formatCounts.entries()].sort((a, b) => b[1] - a[1]);

    return {
      totalPages,
      readPages,
      unreadPages,
      readBooks,
      readingBooks,
      unreadBooks,
      maleAuthors,
      femaleAuthors,
      otherAuthors,
      booksReadThisYear,
      pagesReadThisYear,
      topGenres,
      topCountries,
      topFormats,
    };
  }, [books, currentYear]);

  const pctGoal = Math.min(100, Math.round((stats.booksReadThisYear / Math.max(1, readingGoal)) * 100));

  const saveGoal = () => {
    const parsed = parseInt(goalDraft, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      setReadingGoal(parsed);
      localStorage.setItem(`readingGoal_${currentYear}`, String(parsed));
    }
    setEditingGoal(false);
  };

  return (
    <div className="space-y-6">
      {/* Annual Reading Challenge Banner */}
      <section className="rounded-2xl border border-[var(--accent-gold)]/35 bg-[#181C20] p-6 text-[#F6F3EC] shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <AppIcon name="estatisticas" size="2xl" className="mt-0.5 ring-white/20" />
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--accent-gold)]">
                <Trophy className="h-4 w-4" />
                Desafio de Leitura {currentYear}
              </div>
              <h2 className="font-serif-editorial mt-1 text-2xl font-bold text-white">
                {stats.booksReadThisYear} de {readingGoal} livros concluídos
              </h2>
              <p className="mt-1 text-xs text-white/70 tabular-nums">
                {stats.pagesReadThisYear.toLocaleString("pt-BR")} páginas lidas neste ciclo
              </p>
            </div>
          </div>

          {editingGoal ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={365}
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                className="w-20 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-bold text-white focus:border-[var(--accent-gold)] focus:outline-none"
              />
              <button
                type="button"
                onClick={saveGoal}
                className="rounded-xl bg-[var(--accent-gold)] px-3.5 py-1.5 text-xs font-bold text-[#181C20] cursor-pointer"
              >
                Salvar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setGoalDraft(String(readingGoal));
                setEditingGoal(true);
              }}
              className="btn-press inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              Ajustar meta
            </button>
          )}
        </div>

        <div className="mt-5 h-3.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-[var(--accent-gold)] transition-[width] duration-500"
            style={{ width: `${pctGoal}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-white/70 tabular-nums">
          <span>{pctGoal}% da meta anual</span>
          <span>Faltam {Math.max(0, readingGoal - stats.booksReadThisYear)} livro(s)</span>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <span>Paginômetro</span>
            <BookOpen className="h-4 w-4 text-[var(--accent-pine)]" />
          </div>
          <div className="font-serif-editorial tabular-nums mt-2 text-3xl font-bold text-[var(--ink-primary)]">
            {stats.totalPages.toLocaleString("pt-BR")}
          </div>
          <div className="mt-3 space-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
            <div>Lidas: <strong className="text-[var(--accent-pine)]">{stats.readPages.toLocaleString("pt-BR")}</strong></div>
            <div>Na fila: <strong>{stats.unreadPages.toLocaleString("pt-BR")}</strong></div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <span>Obras no Recorte</span>
            <Layers className="h-4 w-4 text-[var(--accent-gold)]" />
          </div>
          <div className="font-serif-editorial tabular-nums mt-2 text-3xl font-bold text-[var(--ink-primary)]">
            {books.length.toLocaleString("pt-BR")}
          </div>
          <div className="mt-3 space-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
            <div>Lidos: <strong className="text-[var(--accent-pine)]">{stats.readBooks}</strong> · Lendo: <strong className="text-[var(--accent-gold)]">{stats.readingBooks}</strong></div>
            <div>Aguardando / Desejos: <strong>{stats.unreadBooks}</strong></div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <span>Autoria</span>
            <Users className="h-4 w-4 text-[var(--accent-slate)]" />
          </div>
          <div className="font-serif-editorial tabular-nums mt-2 text-3xl font-bold text-[var(--ink-primary)]">
            {stats.maleAuthors + stats.femaleAuthors}
          </div>
          <div className="mt-3 space-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
            <div>Masculino: <strong>{stats.maleAuthors}</strong> · Feminino: <strong>{stats.femaleAuthors}</strong></div>
            {stats.otherAuthors > 0 && <div>Não especificado / Misto: <strong>{stats.otherAuthors}</strong></div>}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            <span>Países &amp; Gêneros</span>
            <Globe2 className="h-4 w-4 text-[var(--accent-pine)]" />
          </div>
          <div className="font-serif-editorial tabular-nums mt-2 text-3xl font-bold text-[var(--ink-primary)]">
            {stats.topCountries.length} <span className="text-sm font-sans font-normal text-[var(--ink-muted)]">países</span>
          </div>
          <div className="mt-3 text-xs text-[var(--ink-muted)] tabular-nums">
            {stats.topGenres.length} classificações literárias registradas
          </div>
        </div>
      </section>

      {/* Distribution Bars */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <h3 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)] mb-4">
            Classificações Literárias
          </h3>
          <div className="space-y-3">
            {stats.topGenres.slice(0, 12).map(([genre, count]) => {
              const max = stats.topGenres[0]?.[1] || 1;
              const pct = Math.round((count / max) * 100);
              return (
                <div key={genre}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--ink-secondary)] truncate pr-2">{genre}</span>
                    <span className="tabular-nums font-bold text-[var(--ink-primary)]">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-pine)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
            <h3 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)] mb-4">
              Literatura por País de Origem
            </h3>
            <div className="flex flex-wrap gap-2">
              {stats.topCountries.slice(0, 18).map(([country, count]) => (
                <div key={country} className="inline-flex items-center gap-1.5">
                  <CountryBadge country={country} />
                  <span className="tabular-nums text-xs font-bold text-[var(--ink-muted)]">{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
            <h3 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)] mb-4">
              Formatos do Acervo
            </h3>
            <div className="space-y-2.5">
              {stats.topFormats.map(([fmt, count]) => {
                const pct = Math.round((count / Math.max(1, books.length)) * 100);
                return (
                  <div key={fmt}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-[var(--ink-secondary)]">{fmt}</span>
                      <span className="tabular-nums font-semibold text-[var(--ink-muted)]">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-gold)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
