import { useEffect, useMemo, useState } from "react";
import { Filter, RotateCcw, Search, X } from "lucide-react";
import { AccordionSection } from "../ui/AccordionSection";
import { CountryBadge } from "../ui/CountryBadge";
import { PAPEL_PRIORITY } from "../../lib/bookUtils";
import type { Book, SidebarFilterState } from "../../types/book";

interface SidebarFiltersProps {
  allBooks: Book[];
  filters: SidebarFilterState;
  totalActiveCount: number;
  desktopOpen: boolean;
  onCloseDesktop: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleFilter: (key: keyof SidebarFilterState, value: string) => void;
  onClearAll: () => void;
}

interface FilterOption {
  value: string;
  count: number;
}

export function SidebarFilters({
  allBooks,
  filters,
  totalActiveCount,
  desktopOpen,
  onCloseDesktop,
  mobileOpen,
  onCloseMobile,
  onToggleFilter,
  onClearAll,
}: SidebarFiltersProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    aquisicao: true,
    status: true,
    formatos: false,
    heranca_fases: false,
    heranca_papeis: false,
    paises: false,
    generos: false,
    anos_compra: false,
    selos: false,
    autores: false,
  });
  const [authorSearch, setAuthorSearch] = useState("");
  const [seloSearch, setSeloSearch] = useState("");

  useEffect(() => {
    if (!mobileOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [mobileOpen, onCloseMobile]);

  const toggleGroup = (k: string) =>
    setOpenGroups((prev) => ({ ...prev, [k]: !prev[k] }));

  const groups = useMemo(() => {
    const countMap = (extractor: (b: Book) => string[], addEmptyLabel?: string): FilterOption[] => {
      const counts = new Map<string, number>();
      allBooks.forEach((b) => {
        const vals = extractor(b).filter(Boolean);
        if (vals.length === 0 && addEmptyLabel) {
          counts.set(addEmptyLabel, (counts.get(addEmptyLabel) || 0) + 1);
        } else {
          vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
        }
      });
      return [...counts.entries()].map(([value, count]) => ({ value, count }));
    };

    const aquisicao = countMap((b) => [b.aquisicao], "Não informado").sort((a, b) =>
      a.value.localeCompare(b.value, "pt-BR")
    );
    const status = countMap((b) => [b.status]).sort((a, b) =>
      a.value.localeCompare(b.value, "pt-BR")
    );
    const formatos = countMap((b) => [b.formato.trim()], "Não informado").sort((a, b) =>
      a.value === "Não informado"
        ? 1
        : b.value === "Não informado"
          ? -1
          : a.value.localeCompare(b.value, "pt-BR")
    );
    const anos_compra = countMap((b) => (b.ano_compra ? [String(b.ano_compra)] : [])).sort(
      (a, b) => Number(b.value) - Number(a.value)
    );
    const heranca_fases = countMap((b) => [b.heranca_fase]).sort((a, b) =>
      a.value.localeCompare(b.value, "pt-BR")
    );
    const heranca_papeis = countMap((b) => [b.heranca_papel]).sort((a, b) => {
      const pA = PAPEL_PRIORITY[a.value] || 99;
      const pB = PAPEL_PRIORITY[b.value] || 99;
      return pA !== pB ? pA - pB : a.value.localeCompare(b.value, "pt-BR");
    });
    const paises = countMap((b) => [b.pais.trim()], "Não informado").sort((a, b) =>
      a.value === "Não informado"
        ? 1
        : b.value === "Não informado"
          ? -1
          : a.value.localeCompare(b.value, "pt-BR")
    );
    const generos = countMap((b) => [b.genre.trim()], "Não classificado").sort((a, b) =>
      a.value === "Não classificado"
        ? 1
        : b.value === "Não classificado"
          ? -1
          : a.value.localeCompare(b.value, "pt-BR")
    );
    const selos = countMap((b) => [b.selo.trim()]).sort((a, b) =>
      a.value.localeCompare(b.value, "pt-BR")
    );
    const autores = countMap((b) =>
      b.authors
        ? b.authors
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : []
    ).sort((a, b) => a.value.localeCompare(b.value, "pt-BR"));

    return {
      aquisicao,
      status,
      formatos,
      anos_compra,
      heranca_fases,
      heranca_papeis,
      paises,
      generos,
      selos,
      autores,
    };
  }, [allBooks]);

  const renderGroup = (
    key: keyof SidebarFilterState,
    title: string,
    items: FilterOption[],
    searchTerm?: string,
    onSearchChange?: (s: string) => void
  ) => {
    if (items.length === 0) return null;
    const selected = filters[key];
    const filteredItems = searchTerm
      ? items.filter((i) => i.value.toLowerCase().includes(searchTerm.toLowerCase()))
      : items;

    return (
      <AccordionSection
        key={key}
        open={Boolean(openGroups[key])}
        onToggle={() => toggleGroup(key)}
        className="border-b border-[var(--border-hairline)] last:border-b-0"
        headerClassName="px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        bodyClassName="px-3.5 pb-3"
        title={<span className="truncate">{title}</span>}
        badge={
          selected.length > 0 ? (
            <span className="tabular-nums rounded-full bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-gold)]">
              {selected.length}
            </span>
          ) : null
        }
      >
        {onSearchChange && items.length > 10 && (
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-faint)]" />
            <input
              type="text"
              value={searchTerm || ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={`Filtrar ${title.toLowerCase()}...`}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1 pl-7 pr-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]/40"
            />
          </div>
        )}
        <div className="thin-scroll max-h-48 space-y-1 overflow-y-auto pr-1">
          {filteredItems.map((item) => {
            const checked = selected.includes(item.value);
            return (
              <label
                key={item.value}
                className={`flex min-h-[30px] items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs cursor-pointer transition-colors ${
                  checked
                    ? "bg-[var(--accent-pine-soft)] font-semibold text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleFilter(key, item.value)}
                    className="h-3.5 w-3.5 shrink-0 accent-[var(--accent-pine)] cursor-pointer"
                  />
                  {key === "paises" && item.value !== "Não informado" ? (
                    <CountryBadge country={item.value} compact />
                  ) : (
                    <span className="truncate" title={item.value}>
                      {item.value}
                    </span>
                  )}
                </span>
                <span className="tabular-nums shrink-0 text-[11px] font-medium text-[var(--ink-faint)]">
                  {item.count}
                </span>
              </label>
            );
          })}
        </div>
      </AccordionSection>
    );
  };

  const facetList = (
    <>
      {renderGroup("aquisicao", "Situação no Acervo", groups.aquisicao)}
      {renderGroup("status", "Status de Leitura", groups.status)}
      {renderGroup("formatos", "Formato", groups.formatos)}
      {renderGroup("generos", "Classificação Literária", groups.generos)}
      {renderGroup("paises", "País de Origem", groups.paises)}
      {renderGroup("heranca_fases", "Herança · Fases", groups.heranca_fases)}
      {renderGroup("heranca_papeis", "Herança · Papel", groups.heranca_papeis)}
      {renderGroup("anos_compra", "Ano de Compra", groups.anos_compra)}
      {renderGroup("selos", "Selos / Editoras", groups.selos, seloSearch, setSeloSearch)}
      {renderGroup("autores", "Autores", groups.autores, authorSearch, setAuthorSearch)}
    </>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar (collapsible, collapsed by default) */}
      {desktopOpen && (
        <aside className="hidden w-56 shrink-0 lg:block" aria-label="Filtros do acervo">
          <div className="sticky top-[70px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm">
            <div className="flex items-center justify-between gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                <Filter className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
                <span>Filtros</span>
                {totalActiveCount > 0 && (
                  <span className="tabular-nums rounded-full bg-[var(--accent-pine)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {totalActiveCount}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {totalActiveCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    title="Limpar todos os filtros"
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-soft)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Limpar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseDesktop}
                  aria-label="Recolher painel de filtros"
                  title="Recolher filtros"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="thin-scroll max-h-[calc(100vh-132px)] overflow-y-auto">
              {facetList}
            </div>
          </div>
        </aside>
      )}

      {/* Mobile / Tablet Slide-over Filter Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros do acervo"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="flex h-full w-full max-w-sm flex-col bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
                <Filter className="h-4 w-4 text-[var(--accent-gold)]" />
                <span>Filtros</span>
                {totalActiveCount > 0 && (
                  <span className="tabular-nums rounded-full bg-[var(--accent-pine)] px-2 py-0.5 text-[11px] font-bold text-white">
                    {totalActiveCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {totalActiveCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-soft)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpar tudo
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Fechar filtros"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="thin-scroll flex-1 overflow-y-auto">{facetList}</div>

            <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <button
                type="button"
                onClick={onCloseMobile}
                className="btn-press w-full rounded-xl bg-[var(--accent-pine)] py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] cursor-pointer"
              >
                Ver resultados
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
