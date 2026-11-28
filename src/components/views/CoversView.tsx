import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { BookCover } from "../ui/BookCover";
import { AccordionSection } from "../ui/AccordionSection";
import { getTierMeta, normalizeHerancaAno, PAPEL_PRIORITY } from "../../lib/bookUtils";
import type { Book, GroupOption } from "../../types/book";

interface CoversViewProps {
  books: Book[];
  groupBy: GroupOption;
  collapsedGroups: Set<string>;
  onToggleGroup: (key: string) => void;
  onShowDetails: (book: Book) => void;
}

const COVER_STEP = 60;

export function CoversView({
  books,
  groupBy,
  collapsedGroups,
  onToggleGroup,
  onShowDetails,
}: CoversViewProps) {
  const [limit, setLimit] = useState(COVER_STEP);

  const grouped = useMemo(() => {
    if (groupBy === "none") return null;
    const map = new Map<string, Book[]>();
    for (const b of books) {
      let key = String((b as unknown as Record<string, unknown>)[groupBy] || "").trim() || "Não Classificado";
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
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-16 text-center text-sm text-[var(--ink-muted)]">
        Nenhuma capa encontrada para os filtros atuais.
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
        className="book-cover-tile group relative aspect-[2/3] w-full overflow-hidden rounded-r-xl rounded-l-[4px] text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]"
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

  if (grouped) {
    return (
      <div className="space-y-4">
        {grouped.map(([groupName, groupBooks]) => (
          <AccordionSection
            key={groupName}
            open={!collapsedGroups.has(groupName)}
            onToggle={() => onToggleGroup(groupName)}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/70"
            headerClassName="px-4 py-3 hover:bg-[var(--bg-subtle)]/60 rounded-2xl"
            bodyClassName="px-4 pb-5 pt-2"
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
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {groupBooks.map(renderTile)}
            </div>
          </AccordionSection>
        ))}
      </div>
    );
  }

  const visible = books.slice(0, limit);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {visible.map(renderTile)}
      </div>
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
