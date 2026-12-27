import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Check,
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
  cleanDisplaySynopsis,
  formatDisplayGenre,
  formatDisplayPublisher,
  getAmazonUrl,
  getTierMeta,
  normalizeHerancaAno,
  PAPEL_PRIORITY,
  parsePageNumber,
} from "../../lib/bookUtils";
import type { Book, GroupOption } from "../../types/book";

interface CardsViewProps {
  books: Book[];
  currentlyReadingBooks?: Book[];
  groupBy: GroupOption;
  collapsedGroups: Set<string>;
  sidebarOpen: boolean;
  isSignedIn: boolean;
  hasActiveFilters: boolean;
  isSearching?: boolean;
  onClearFilters: () => void;
  onFilterReading?: () => void;
  onToggleGroup: (key: string) => void;
  onShowDetails: (book: Book) => void;
  onEditBook: (book: Book) => void;
  onDeleteBook: (book: Book) => void;
  onOpenJournal: (book: Book) => void;
  onOpenHerancaDica: (book: Book) => void;
}

const PAGE_STEP = 48;
// Tight non-uniform first-fold stagger delays (ms), capped at 12 items for snappy perceived speed
const STAGGER_DELAYS_MS = [0, 16, 30, 44, 56, 68, 78, 88, 96, 104, 112, 120];

export function CardsView({
  books,
  currentlyReadingBooks = [],
  groupBy,
  collapsedGroups,
  sidebarOpen,
  isSignedIn,
  hasActiveFilters,
  isSearching = false,
  onClearFilters,
  onFilterReading,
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
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-16 text-center shadow-[var(--shadow-card)]">
        <BookOpenCheck className="mx-auto mb-3 h-10 w-10 text-[var(--ink-faint)]" />
        <h2 className="font-serif-editorial text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          Nenhuma obra encontrada com esses filtros
        </h2>
        <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
          Ajuste a busca ou redefina os filtros ativos para voltar a ver todo o acervo.
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="btn-press mt-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Limpar todos os filtros</span>
          </button>
        )}
      </div>
    );
  }

  const showReadingSpotlight =
    !hasActiveFilters && !isSearching && groupBy === "none" && currentlyReadingBooks.length > 0;
  const spotlightBooks = showReadingSpotlight ? currentlyReadingBooks.slice(0, 3) : [];

  const renderReadingSpotlight = () => {
    if (!showReadingSpotlight) return null;

    const spotlightGrid =
      spotlightBooks.length === 1
        ? "grid-cols-1 max-w-2xl"
        : spotlightBooks.length === 2
          ? "grid-cols-1 lg:grid-cols-2"
          : "grid-cols-1 lg:grid-cols-3";

    return (
      <section aria-label="Lendo agora" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:animate-none rounded-full bg-[var(--accent-gold)] opacity-55" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent-gold)]" />
            </span>
            <h2 className="font-serif-editorial text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Lendo agora
            </h2>
            <span className="font-mono-tech rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-muted)]">
              {currentlyReadingBooks.length}
            </span>
          </div>

          {currentlyReadingBooks.length > 3 && onFilterReading && (
            <button
              type="button"
              onClick={onFilterReading}
              className="btn-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine-soft)] cursor-pointer"
            >
              <span>Ver todas ({currentlyReadingBooks.length})</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className={`grid gap-3 ${spotlightGrid}`}>
          {spotlightBooks.map((book) => {
            const totalPages = parsePageNumber(book.pages);
            const readPages = book.paginas_lidas || 0;
            const progressPct =
              totalPages > 0 ? Math.min(100, Math.round((readPages / totalPages) * 100)) : 0;
            const displayGenre = formatDisplayGenre(book.genre);

            return (
              <article
                key={`spot_${book.id}`}
                className="book-card-surface flex items-stretch overflow-hidden rounded-2xl"
              >
                <button
                  type="button"
                  onClick={() => onShowDetails(book)}
                  aria-label={`Abrir ficha de ${book.title}`}
                  className="relative flex w-[84px] sm:w-[92px] shrink-0 items-center justify-center overflow-hidden bg-[var(--bg-cover-stage)] p-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] focus-visible:ring-inset"
                >
                  {book.cover_url && (
                    <img
                      src={book.cover_url}
                      alt=""
                      aria-hidden="true"
                      className="book-stage-aura pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-xl"
                    />
                  )}
                  <div className="book-stage-cover relative z-[1] aspect-[2/3] w-full overflow-hidden rounded-[5px]">
                    <BookCover book={book} className="h-full w-full" compact />
                  </div>
                </button>

                <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onShowDetails(book)}
                      className="group block max-w-full text-left cursor-pointer rounded-sm"
                    >
                      <h3 className="font-serif-editorial truncate text-[16px] sm:text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[var(--ink-primary)] group-hover:text-[var(--accent-pine)] transition-colors">
                        {book.title}
                      </h3>
                    </button>
                    <p className="mt-0.5 truncate text-xs font-medium text-[var(--ink-secondary)]">
                      {book.authors || "Autor não informado"}
                      {displayGenre ? (
                        <span className="text-[var(--ink-muted)]"> · {displayGenre}</span>
                      ) : null}
                    </p>
                  </div>

                  <div className="mt-2.5 flex items-end justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[var(--ink-muted)]">
                        <span>Progresso</span>
                        <span className="font-mono-tech font-semibold text-[var(--ink-primary)]">
                          {totalPages > 0 ? `${readPages}/${totalPages} · ${progressPct}%` : `${readPages} pág.`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="progress-fill-gpu h-full w-full rounded-full bg-[var(--accent-pine)]"
                          style={{ transform: `scaleX(${totalPages > 0 ? progressPct / 100 : 0.12})` }}
                        />
                      </div>
                    </div>

                    {isSignedIn ? (
                      <button
                        type="button"
                        onClick={() => onOpenJournal(book)}
                        className="btn-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent-pine-soft)] px-2.5 text-xs font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine)] hover:text-white cursor-pointer"
                      >
                        <NotebookPen className="h-3.5 w-3.5" />
                        <span>Registrar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onShowDetails(book)}
                        className="btn-press inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <span>Ver ficha</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  };

  const renderCard = (book: Book, index: number) => {
    const tier = getTierMeta(book.nota);
    const totalPages = parsePageNumber(book.pages);
    const readPages = book.paginas_lidas || 0;
    const progressPct =
      totalPages > 0 ? Math.min(100, Math.round((readPages / totalPages) * 100)) : 0;

    const dica = book.heranca_dica_info;
    const validPriority =
      typeof dica?.prioridade === "number" && dica.prioridade > 0 ? dica.prioridade : null;
    const hasEditorialTipOnly = !validPriority && Boolean(dica?.dica);

    const displayGenre = formatDisplayGenre(book.genre);
    const displayPublisher = formatDisplayPublisher(book.selo || book.grupo || book.publisher);
    const displaySynopsis = cleanDisplaySynopsis(book.synopsis);
    const fallbackNote = cleanDisplaySynopsis(book.heranca_motivo || dica?.dica || "");

    const showProgress = readPages > 0 && totalPages > 0;
    const excerptText = !showProgress ? displaySynopsis || fallbackNote : "";
    const extraLine =
      !showProgress && !excerptText
        ? book.colecao
          ? `Coleção ${book.colecao}`
          : book.tradutor
            ? `Trad. ${book.tradutor}`
            : ""
        : "";

    const specTokens: Array<{ text: string; mono?: boolean }> = [];
    if (totalPages > 0) specTokens.push({ text: `${totalPages}p`, mono: true });
    if (book.formato) specTokens.push({ text: book.formato });

    const shouldAnimateEntry = !isSearching && index < STAGGER_DELAYS_MS.length;

    return (
      <article
        key={book.id}
        style={
          shouldAnimateEntry
            ? { animationDelay: `${STAGGER_DELAYS_MS[index]}ms` }
            : undefined
        }
        className={`book-card-surface group/card relative flex h-full rounded-2xl ${
          shouldAnimateEntry ? "card-enter" : ""
        }`}
      >
        {/* Physical Book Cover Stage */}
        <button
          type="button"
          onClick={() => onShowDetails(book)}
          title={`Abrir ficha de ${book.title}`}
          aria-label={`Abrir ficha de ${book.title}`}
          className="relative flex w-[98px] sm:w-[108px] shrink-0 items-center justify-center overflow-hidden rounded-l-2xl bg-[var(--bg-cover-stage)] p-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] focus-visible:ring-inset"
        >
          {book.cover_url && (
            <img
              src={book.cover_url}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="book-stage-aura pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-xl"
            />
          )}
          <div className="book-stage-cover relative z-[1] aspect-[2/3] w-full overflow-hidden rounded-[6px]">
            <BookCover book={book} className="h-full w-full" compact />
          </div>
        </button>

        {/* Bento Card Body (Title leads — zero eyebrow above heading, zero white void) */}
        <div className="flex min-w-0 flex-1 flex-col justify-between p-3 sm:p-3.5">
          {/* Top: Title + High-Signal Indicators + Author + Genre */}
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onShowDetails(book)}
                className="group/title min-w-0 flex-1 text-left cursor-pointer rounded-sm"
              >
                <h2 className="font-serif-editorial line-clamp-2 text-[15.5px] sm:text-[16.5px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--ink-primary)] group-hover/title:text-[var(--accent-pine)] transition-colors">
                  {book.title}
                </h2>
              </button>

              {/* Signal-only badges (no repetitive "Aguardando", no broken "#-") */}
              {(validPriority !== null ||
                hasEditorialTipOnly ||
                tier ||
                book.status === "Lendo" ||
                book.status === "Lido") && (
                <div className="flex shrink-0 items-center gap-1 pt-0.5">
                  {validPriority !== null && (
                    <button
                      type="button"
                      onClick={() => onOpenHerancaDica(book)}
                      title={`Prioridade #${validPriority} de compra (clique para ver dica editorial)`}
                      className="btn-press font-mono-tech rounded-md border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[var(--accent-gold)] hover:bg-[var(--accent-gold)] hover:text-[#14171A] cursor-pointer"
                    >
                      #{validPriority}
                    </button>
                  )}

                  {hasEditorialTipOnly && (
                    <button
                      type="button"
                      onClick={() => onOpenHerancaDica(book)}
                      title="Ver dica editorial da Biblioteca Herança"
                      aria-label={`Ver dica editorial de ${book.title}`}
                      className="btn-press inline-flex h-[19px] w-[19px] items-center justify-center rounded-md border border-[var(--accent-gold)]/35 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] hover:bg-[var(--accent-gold)] hover:text-[#14171A] cursor-pointer"
                    >
                      <Bookmark className="h-2.5 w-2.5 fill-current" />
                    </button>
                  )}

                  {tier && (
                    <span
                      title={tier.label}
                      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold leading-none ${
                        tier.tone === "gold"
                          ? "bg-[var(--accent-gold)] text-[#14171A]"
                          : tier.tone === "pine"
                            ? "bg-[var(--accent-pine)] text-white"
                            : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      <Star className="h-2.5 w-2.5 fill-current" />
                      {tier.letter}
                    </span>
                  )}

                  {book.status === "Lendo" && (
                    <span
                      title="Em leitura"
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[var(--accent-gold)]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-gold)]" />
                      Lendo
                    </span>
                  )}

                  {book.status === "Lido" && (
                    <span
                      title="Obra lida"
                      className="inline-flex items-center gap-0.5 rounded-md bg-[var(--accent-pine-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[var(--accent-pine)]"
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={2.6} />
                      Lido
                    </span>
                  )}
                </div>
              )}
            </div>

            <p className="mt-0.5 truncate text-[12px] font-medium text-[var(--ink-secondary)]">
              {book.authors || "Autor não informado"}
            </p>

            {(displayGenre || book.ano_pub) && (
              <div className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-[var(--ink-muted)]">
                {displayGenre && (
                  <span title={book.genre} className="truncate font-medium">
                    {displayGenre}
                  </span>
                )}
                {displayGenre && book.ano_pub && (
                  <span aria-hidden="true" className="text-[var(--ink-faint)]">
                    ·
                  </span>
                )}
                {book.ano_pub && (
                  <span className="font-mono-tech shrink-0 text-[10.5px] text-[var(--ink-faint)]">
                    {book.ano_pub}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Middle: Reading Progress OR Editorial Excerpt (eliminates the dead white space) */}
          {showProgress ? (
            <div className="mt-2.5">
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-medium text-[var(--ink-muted)]">
                <span>Leitura</span>
                <span className="font-mono-tech font-semibold text-[var(--ink-secondary)]">
                  {readPages}/{totalPages} · {progressPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="progress-fill-gpu h-full w-full rounded-full bg-[var(--accent-pine)]"
                  style={{ transform: `scaleX(${progressPct / 100})` }}
                />
              </div>
            </div>
          ) : excerptText ? (
            <p className="mt-2 line-clamp-2 text-[11.5px] leading-[1.45] text-[var(--ink-muted)]">
              {excerptText}
            </p>
          ) : extraLine ? (
            <p className="mt-2 truncate text-[11.5px] italic text-[var(--ink-muted)]">
              {extraLine}
            </p>
          ) : null}

          {/* Bottom: Clean 2-Line Metadata (zero orphan middot) + Silent Progressive-Disclosure Action Dock */}
          <div className="mt-2.5 flex items-end justify-between gap-2 pt-1">
            <div className="min-w-0 flex-1 space-y-0.5 text-[11px] text-[var(--ink-muted)]">
              {(book.pais || displayPublisher) && (
                <div className="flex min-w-0 items-center gap-1.5">
                  {book.pais && (
                    <span className="shrink-0">
                      <CountryBadge country={book.pais} variant="inline" />
                    </span>
                  )}
                  {book.pais && displayPublisher && (
                    <span aria-hidden="true" className="shrink-0 text-[var(--ink-faint)]">
                      ·
                    </span>
                  )}
                  {displayPublisher && (
                    <span title={book.selo || book.grupo || book.publisher} className="min-w-0 truncate">
                      {displayPublisher}
                    </span>
                  )}
                </div>
              )}

              {specTokens.length > 0 && (
                <div className="flex items-center gap-1.5 truncate">
                  {specTokens.map((tok, idx) => (
                    <span key={`${tok.text}_${idx}`} className="inline-flex items-center gap-1.5">
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-[var(--ink-faint)]">
                          ·
                        </span>
                      )}
                      <span
                        className={
                          tok.mono
                            ? "font-mono-tech text-[10.5px] text-[var(--ink-faint)]"
                            : "truncate"
                        }
                      >
                        {tok.text}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="card-actions-dock flex shrink-0 items-center gap-1">
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={() => onOpenJournal(book)}
                  aria-label={`Diário de leitura de ${book.title}`}
                  title="Diário de leitura"
                  className="btn-press inline-flex h-8 sm:h-7 items-center gap-1 rounded-lg bg-[var(--bg-subtle)]/90 px-2 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--accent-pine-soft)] hover:text-[var(--accent-pine)] cursor-pointer"
                >
                  <NotebookPen className="h-3 w-3" />
                  <span>Diário</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onShowDetails(book)}
                  className="btn-press inline-flex h-8 sm:h-7 items-center gap-1 rounded-lg bg-[var(--bg-subtle)]/90 px-2 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>Ficha</span>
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
                    className="btn-press inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)]/90 text-[var(--ink-secondary)] hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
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
        </div>
      </article>
    );
  };

  const gridClass = sidebarOpen
    ? "grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-3"
    : "grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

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
                <span className="font-serif-editorial text-base font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
                  {groupName}
                </span>
              }
              badge={
                <span className="font-mono-tech rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                  {groupBooks.length}
                </span>
              }
            >
              <div className={gridClass}>
                {groupBooks.map((book, idx) => renderCard(book, idx))}
              </div>
            </AccordionSection>
          );
        })}
      </div>
    );
  }

  const visibleBooks = books.slice(0, visibleLimit);

  return (
    <div className="space-y-5">
      {renderReadingSpotlight()}

      <div className="space-y-4">
        {showReadingSpotlight && (
          <div className="flex items-center justify-between pt-1">
            <h2 className="font-serif-editorial text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Catálogo
            </h2>
          </div>
        )}

        <div className={gridClass}>
          {visibleBooks.map((book, idx) => renderCard(book, idx))}
        </div>

        {visibleBooks.length < books.length && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
              className="btn-press rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-2.5 text-xs font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-card)] hover:border-[var(--accent-pine)] hover:text-[var(--accent-pine)] cursor-pointer"
            >
              Carregar mais{" "}
              <span className="font-mono-tech text-[var(--ink-muted)]">
                ({books.length - visibleBooks.length} restantes)
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
