import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  BookOpenCheck,
  ExternalLink,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import { BookCover } from "../ui/BookCover";
import { CountryBadge } from "../ui/CountryBadge";
import { AccordionSection } from "../ui/AccordionSection";
import { DropdownMenu } from "../ui/DropdownMenu";
import {
  getAmazonUrl,
  getTierMeta,
  normalizeHerancaAno,
  PAPEL_PRIORITY,
  parsePageNumber,
} from "../../lib/bookUtils";
import type { Book, GroupOption } from "../../types/book";

interface CardsViewProps {
  books: Book[];
  groupBy: GroupOption;
  collapsedGroups: Set<string>;
  sidebarOpen: boolean;
  isSignedIn: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onToggleGroup: (key: string) => void;
  onShowDetails: (book: Book) => void;
  onEditBook: (book: Book) => void;
  onDeleteBook: (book: Book) => void;
  onOpenJournal: (book: Book) => void;
  onOpenHerancaDica: (book: Book) => void;
}

const PAGE_STEP = 48;

export function CardsView({
  books,
  groupBy,
  collapsedGroups,
  sidebarOpen,
  isSignedIn,
  hasActiveFilters,
  onClearFilters,
  onToggleGroup,
  onShowDetails,
  onEditBook,
  onDeleteBook,
  onOpenJournal,
  onOpenHerancaDica,
}: CardsViewProps) {
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  useEffect(() => {
    setVisibleLimit(PAGE_STEP);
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
    const entries = [...map.entries()];
    entries.sort(([a], [b]) => {
      if (groupBy === "heranca_papel") {
        const pA = PAPEL_PRIORITY[a] || 99;
        const pB = PAPEL_PRIORITY[b] || 99;
        if (pA !== pB) return pA - pB;
      }
      return a.localeCompare(b, "pt-BR", { numeric: true });
    });
    return entries;
  }, [books, groupBy]);

  if (books.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-16 text-center">
        <BookOpenCheck className="mx-auto mb-3 h-10 w-10 text-[var(--ink-faint)]" />
        <h2 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)]">
          Nenhuma obra encontrada com esses filtros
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

  const renderCard = (book: Book) => {
    const tier = getTierMeta(book.nota);
    const totalPages = parsePageNumber(book.pages);
    const readPages = book.paginas_lidas || 0;
    const progressPct =
      totalPages > 0 ? Math.min(100, Math.round((readPages / totalPages) * 100)) : 0;
    const dica = book.heranca_dica_info;

    const metaParts: string[] = [];
    if (book.selo || book.grupo) metaParts.push(book.selo || book.grupo);
    if (totalPages > 0) metaParts.push(`${totalPages} pág.`);
    if (book.formato) metaParts.push(book.formato);

    return (
      <article
        key={book.id}
        className="book-card-surface flex h-full rounded-2xl"
      >
        {/* Cover */}
        <button
          type="button"
          onClick={() => onShowDetails(book)}
          title={`Abrir ficha de ${book.title}`}
          aria-label={`Abrir ficha de ${book.title}`}
          className="relative w-[96px] sm:w-[106px] shrink-0 aspect-[2/3] self-stretch overflow-hidden rounded-l-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] focus-visible:ring-inset"
        >
          <BookCover book={book} className="h-full w-full" compact />
        </button>

        {/* Body */}
        <div className="flex min-w-0 flex-1 flex-col p-3">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {book.genre && (
              <span className="max-w-[175px] truncate rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                {book.genre}
              </span>
            )}
            {book.status && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  book.status === "Lido"
                    ? "bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                    : book.status === "Lendo"
                      ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                      : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                }`}
              >
                {book.status}
              </span>
            )}
            {tier && (
              <span
                title={tier.label}
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  tier.tone === "gold"
                    ? "bg-[var(--accent-gold)] text-[#181C20]"
                    : tier.tone === "pine"
                      ? "bg-[var(--accent-pine)] text-white"
                      : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]"
                }`}
              >
                <Star className="h-2.5 w-2.5 fill-current" />
                {tier.letter}
              </span>
            )}
            {dica && (dica.prioridade || dica.is_custom) && (
              <button
                type="button"
                onClick={() => onOpenHerancaDica(book)}
                title={`Fase I — Prioridade #${dica.prioridade || "-"} de compra (ver dica editorial)`}
                className="tabular-nums rounded-full border border-[var(--accent-gold)]/55 bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)] hover:text-[#181C20] transition-colors cursor-pointer"
              >
                #{dica.prioridade || "-"}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onShowDetails(book)}
            className="text-left cursor-pointer group rounded-sm"
          >
            <h2 className="font-serif-editorial line-clamp-2 text-[15px] sm:text-base font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent-gold)] transition-colors">
              {book.title}
            </h2>
          </button>

          <p className="mt-0.5 truncate text-xs font-medium text-[var(--ink-muted)]">
            {book.authors || "Autor não informado"}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
            {book.pais && <CountryBadge country={book.pais} compact />}
            {metaParts.length > 0 && (
              <span className="tabular-nums truncate">{metaParts.join(" · ")}</span>
            )}
          </div>

          {readPages > 0 && totalPages > 0 && (
            <div className="mt-2.5">
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold text-[var(--ink-muted)]">
                <span>Leitura</span>
                <span className="tabular-nums">
                  {readPages}/{totalPages} ({progressPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-pine)] transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Distilled 2-control Action Footer (personal reading action + overflow menu) */}
          <div className="mt-auto flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]/70">
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onOpenJournal(book)}
                aria-label={`Diário de leitura de ${book.title}`}
                className="btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--accent-pine)]/35 bg-[var(--accent-pine-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-pine)] hover:border-[var(--accent-pine)] cursor-pointer"
              >
                <NotebookPen className="h-3.5 w-3.5" />
                <span>Diário</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onShowDetails(book)}
                className="btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Ver ficha</span>
              </button>
            )}

            <DropdownMenu
              align="right"
              direction="up"
              widthClass="w-48"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-haspopup="menu"
                  aria-label={`Mais opções para ${book.title}`}
                  title="Mais opções"
                  onClick={toggle}
                  className="btn-press inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              )}
            >
              {(close) => (
                <div className="space-y-0.5 text-xs">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      onShowDetails(book);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <span>Abrir ficha completa</span>
                  </button>
                  <a
                    role="menuitem"
                    href={getAmazonUrl(book)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => close()}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <span>Buscar na Amazon</span>
                  </a>
                  {isSignedIn && (
                    <>
                      <div className="my-1 border-t border-[var(--border-hairline)]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          onEditBook(book);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        <span>Editar obra</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          onDeleteBook(book);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-semibold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-soft)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Excluir obra</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </DropdownMenu>
          </div>
        </div>
      </article>
    );
  };

  const gridClass = sidebarOpen
    ? "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
    : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

  if (grouped) {
    return (
      <div className="space-y-3.5">
        {grouped.map(([groupName, groupBooks]) => {
          const isOpen = !collapsedGroups.has(groupName);
          return (
            <AccordionSection
              key={groupName}
              open={isOpen}
              onToggle={() => onToggleGroup(groupName)}
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/70"
              headerClassName="px-4 py-3 hover:bg-[var(--bg-subtle)]/60 rounded-2xl"
              bodyClassName="px-3.5 pb-3.5 pt-1"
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
              <div className={gridClass}>{groupBooks.map(renderCard)}</div>
            </AccordionSection>
          );
        })}
      </div>
    );
  }

  const visibleBooks = books.slice(0, visibleLimit);

  return (
    <div className="space-y-4">
      <div className={gridClass}>{visibleBooks.map(renderCard)}</div>

      {visibleBooks.length < books.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
            className="btn-press rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-2.5 text-xs font-bold text-[var(--ink-primary)] shadow-sm hover:border-[var(--accent-gold)] cursor-pointer"
          >
            Carregar mais ({books.length - visibleBooks.length} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
