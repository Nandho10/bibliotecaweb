import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, RotateCcw, Star } from "lucide-react";
import { BookCover } from "../ui/BookCover";
import { AccordionSection } from "../ui/AccordionSection";
import { getTierMeta, normalizeHerancaAno, PAPEL_PRIORITY } from "../../lib/bookUtils";
import type { Book, GroupOption } from "../../types/book";

interface CoversViewProps {
  books: Book[];
  groupBy: GroupOption;
  collapsedGroups: Set<string>;
  sidebarOpen: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onToggleGroup: (key: string) => void;
  onShowDetails: (book: Book) => void;
}

const COVER_STEP = 60;

export function CoversView({
  books,
  groupBy,
  collapsedGroups,
  sidebarOpen,
  hasActiveFilters,
  onClearFilters,
  onToggleGroup,
  onShowDetails,
}: CoversViewProps) {
  const [limit, setLimit] = useState(COVER_STEP);

  useEffect(() => {
    setLimit(COVER_STEP);
  }, [books]);

  const grouped = useMemo(() => {
    if (groupBy === "none") return null;
    const map = new Map<string, Book[]>();
    for (const b of books) {
      let key =
        String((b as unknown as Record<string, unknown>)[groupBy] || "").trim() ||
        "Não Classificado";
      if (groupBy === "heranca_ano") key = normalizeHerancaAno(key) || "Sem Ano Definido";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(b);
    }
    return [...map.entries()].sort(([a], [b]) => {
      if (groupBy === "heranca_papel") {
        const pA = PAPEL_PRIORITY[a] || 99;
        const pB = PAPEL_PRIORITY[b] || 99;
        if (pA !== pB) return pA - pB;
      }
      return a.localeCompare(b, "pt-BR", { numeric: true });
    });
  }, [books, groupBy]);

  if (books.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-16 text-center">
        <BookOpenCheck className="mx-auto mb-3 h-10 w-10 text-[var(--ink-faint)]" />
        <h2 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)]">
          Nenhuma capa encontrada com esses filtros
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Ajuste a busca ou redefina os filtros ativos para voltar a ver todo o acervo.
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="btn-press mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Limpar todos os filtros</span>
          </button>
        )}
      </div>
    );
  }

  const renderTile = (book: Book) => {
    const tier = getTierMeta(book.nota);
    const prio = book.heranca_dica_info?.prioridade;
    return (
      <button
        key={book.id}
        type="button"
        onClick={() => onShowDetails(book)}
        title={`${book.title} — ${book.authors || ""}`}
        aria-label={`Abrir ficha de ${book.title}`}
        className="book-cover-tile group relative aspect-[2/3] w-full overflow-hidden rounded-r-xl rounded-l-[4px] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]"
      >
        <BookCover book={book} className="h-full w-full" />
        <div className="pointer-events-none absolute right-1.5 top-1.5 z-10 flex flex-col items-end gap-1">
          {tier && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#181C20]/88 px-1.5 py-0.5 text-[10px] font-bold text-[#F5D68B] shadow">
              <Star className="h-2.5 w-2.5 fill-current" />
              {tier.letter}
            </span>
          )}
          {prio && (
            <span className="tabular-nums rounded-full bg-[var(--accent-gold)] px-1.5 py-0.5 text-[10px] font-bold text-[#181C20] shadow">
              #{prio}
            </span>
          )}
        </div>
        {book.status === "Lido" && (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-10 rounded-full bg-[var(--accent-pine)]/92 px-2 py-0.5 text-[10px] font-bold text-white shadow">
            Lido
          </span>
        )}
      </button>
    );
  };

  const gridClass = sidebarOpen
    ? "grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7"
    : "grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8";

  if (grouped) {
    return (
      <div className="space-y-3.5">
        {grouped.map(([groupName, groupBooks]) => (
          <AccordionSection
            key={groupName}
            open={!collapsedGroups.has(groupName)}
            onToggle={() => onToggleGroup(groupName)}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/70"
            headerClassName="px-4 py-3 hover:bg-[var(--bg-subtle)]/60 rounded-2xl"
            bodyClassName="px-3.5 pb-4 pt-2"
            title={
              <span className="font-serif-editorial text-base font-bold text-[var(--ink-primary)]">
                {groupName}
              </span>
            }
            badge={
              <span className="tabular-nums rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                {groupBooks.length}
              </span>
            }
          >
            <div className={gridClass}>{groupBooks.map(renderTile)}</div>
          </AccordionSection>
        ))}
      </div>
    );
  }

  const visible = books.slice(0, limit);

  return (
    <div className="space-y-4">
      <div className={gridClass}>{visible.map(renderTile)}</div>
      {visible.length < books.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setLimit((n) => n + COVER_STEP)}
            className="btn-press rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-2.5 text-xs font-bold text-[var(--ink-primary)] shadow-sm hover:border-[var(--accent-gold)] cursor-pointer"
          >
            Carregar mais capas ({books.length - visible.length} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
