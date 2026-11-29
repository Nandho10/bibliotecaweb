import { useEffect, useMemo, useState } from "react";
import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  NotebookPen,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { CountryBadge } from "../ui/CountryBadge";
import { getTierMeta, parsePageNumber } from "../../lib/bookUtils";
import type { Book } from "../../types/book";

export interface TableColumnDef {
  id: string;
  label: string;
  defaultVisible: boolean;
}

export const TABLE_COLUMNS: TableColumnDef[] = [
  { id: "isbn", label: "ISBN-13", defaultVisible: false },
  { id: "title", label: "Título", defaultVisible: true },
  { id: "authors", label: "Autor(es)", defaultVisible: true },
  { id: "tradutor", label: "Tradutor(es)", defaultVisible: false },
  { id: "pais", label: "País", defaultVisible: true },
  { id: "ano_pub", label: "Ano Pub.", defaultVisible: true },
  { id: "selo", label: "Selo", defaultVisible: true },
  { id: "grupo", label: "Grupo", defaultVisible: false },
  { id: "colecao", label: "Coleção", defaultVisible: false },
  { id: "genre", label: "Classificação", defaultVisible: true },
  { id: "formato", label: "Formato", defaultVisible: true },
  { id: "status", label: "Status", defaultVisible: true },
  { id: "pages", label: "Páginas", defaultVisible: true },
  { id: "genero_autor", label: "Gênero Autor", defaultVisible: false },
  { id: "ano_compra", label: "Ano Compra", defaultVisible: true },
  { id: "ano_leitura", label: "Ano Leitura", defaultVisible: false },
  { id: "nota", label: "Nota", defaultVisible: true },
];

interface TableViewProps {
  books: Book[];
  visibleCols: Record<string, boolean>;
  isSignedIn: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onShowDetails: (book: Book) => void;
  onEditBook: (book: Book) => void;
  onDeleteBook: (book: Book) => void;
  onOpenJournal: (book: Book) => void;
  onOpenHerancaDica: (book: Book) => void;
}

const ROWS_PER_PAGE = 25;

export function TableView({
  books,
  visibleCols,
  isSignedIn,
  hasActiveFilters,
  onClearFilters,
  onShowDetails,
  onEditBook,
  onDeleteBook,
  onOpenJournal,
  onOpenHerancaDica,
}: TableViewProps) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [books]);

  const activeCols = useMemo(
    () => TABLE_COLUMNS.filter((c) => visibleCols[c.id] ?? c.defaultVisible),
    [visibleCols]
  );

  if (books.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-16 text-center">
        <BookOpenCheck className="mx-auto mb-3 h-10 w-10 text-[var(--ink-faint)]" />
        <h2 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)]">
          Nenhuma obra encontrada na tabela
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Ajuste a busca ou redefina os filtros ativos para voltar a listar o acervo.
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

  const totalPages = Math.max(1, Math.ceil(books.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const slice = books.slice((safePage - 1) * ROWS_PER_PAGE, safePage * ROWS_PER_PAGE);

  const renderCell = (book: Book, colId: string) => {
    switch (colId) {
      case "title": {
        const prio = book.heranca_dica_info?.prioridade;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onShowDetails(book)}
              className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-gold)] text-left cursor-pointer"
            >
              {book.title}
            </button>
            {prio && (
              <button
                type="button"
                onClick={() => onOpenHerancaDica(book)}
                title={`Fase I — Prioridade #${prio} de compra`}
                aria-label={`Ver dica de prioridade #${prio} para ${book.title}`}
                className="tabular-nums rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-gold)] cursor-pointer"
              >
                #{prio}
              </button>
            )}
          </div>
        );
      }
      case "pais":
        return book.pais ? <CountryBadge country={book.pais} compact noTruncate /> : null;
      case "status":
        if (!book.status) return null;
        return (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              book.status === "Lido"
                ? "bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                : book.status === "Lendo"
                  ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
            }`}
          >
            {book.status}
          </span>
        );
      case "pages": {
        const n = parsePageNumber(book.pages);
        return n > 0 ? <span className="tabular-nums font-medium">{n}</span> : null;
      }
      case "nota": {
        const tier = getTierMeta(book.nota);
        if (!tier) return book.nota || null;
        return (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
              tier.tone === "gold"
                ? "bg-[var(--accent-gold)] text-[#181C20]"
                : tier.tone === "pine"
                  ? "bg-[var(--accent-pine)] text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
            }`}
          >
            {tier.label}
          </span>
        );
      }
      default:
        return String((book as unknown as Record<string, unknown>)[colId] || "");
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm">
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              <th className="sticky left-0 z-10 bg-[var(--bg-subtle)] px-2.5 py-2.5">Ações</th>
              {activeCols.map((col) => (
                <th key={col.id} className="whitespace-nowrap px-2.5 py-2.5">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {slice.map((book) => (
              <tr key={book.id} className="hover:bg-[var(--bg-subtle)]/45 transition-colors">
                <td className="sticky left-0 z-10 bg-[var(--bg-surface)] px-2.5 py-2 whitespace-nowrap">
                  <div className="flex items-center gap-1">
                    {isSignedIn && (
                      <button
                        type="button"
                        onClick={() => onOpenJournal(book)}
                        title="Diário de leitura"
                        aria-label={`Diário de leitura de ${book.title}`}
                        className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--accent-pine)] hover:border-[var(--accent-pine)] cursor-pointer"
                      >
                        <NotebookPen className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onShowDetails(book)}
                      title="Ver detalhes"
                      aria-label={`Ver ficha de ${book.title}`}
                      className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {isSignedIn && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditBook(book)}
                          title="Editar"
                          aria-label={`Editar ${book.title}`}
                          className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBook(book)}
                          title="Excluir"
                          aria-label={`Excluir ${book.title}`}
                          className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-muted)] hover:border-[var(--accent-terracotta)] hover:text-[var(--accent-terracotta)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
                {activeCols.map((col) => (
                  <td
                    key={col.id}
                    className={`${
                      col.id === "pais" ? "whitespace-nowrap" : "max-w-[230px] truncate"
                    } px-2.5 py-2 text-[var(--ink-secondary)]`}
                  >
                    {renderCell(book, col.id)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-4 py-3 text-xs text-[var(--ink-muted)]">
        <span className="tabular-nums">
          Mostrando {(safePage - 1) * ROWS_PER_PAGE + 1}–
          {Math.min(safePage * ROWS_PER_PAGE, books.length)} de {books.length} obras
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            aria-label="Página anterior"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="tabular-nums px-2 font-semibold text-[var(--ink-primary)]">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            aria-label="Próxima página"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
