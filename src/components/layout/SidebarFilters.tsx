import { useMemo, useState } from "react";
import { Filter, RotateCcw, Search } from "lucide-react";
import { AccordionSection } from "../ui/AccordionSection";
import { CountryBadge } from "../ui/CountryBadge";
import { PAPEL_PRIORITY } from "../../lib/bookUtils";
import type { Book, SidebarFilterState } from "../../types/book";

interface SidebarFiltersProps {
  allBooks: Book[];
  filters: SidebarFilterState;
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
  onToggleFilter,
  onClearAll,
}: SidebarFiltersProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    aquisicao: true,
    status: true,
    heranca_fases: false,
    heranca_papeis: false,
    paises: false,
    generos: true,
    anos_compra: false,
    selos: false,
    autores: false,
  });
  const [authorSearch, setAuthorSearch] = useState("");
  const [seloSearch, setSeloSearch] = useState("");

  const activeCount = useMemo(
    () => Object.values(filters).reduce((acc, arr) => acc + arr.length, 0),
    [filters]
  );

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
    const anos_compra = countMap((b) => (b.ano_compra ? [String(b.ano_compra)] : [])).sort(
      (a, b) => Number(b.value) - Number(a.value)
    );
    const status = countMap((b) => [b.status]).sort((a, b) =>
      a.value.localeCompare(b.value, "pt-BR")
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
      anos_compra,
      status,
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
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1 pl-7 pr-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>
        )}
        <div className="thin-scroll max-h-48 space-y-1 overflow-y-auto pr-1">
          {filteredItems.map((item) => {
            const checked = selected.includes(item.value);
            return (
              <label
                key={item.value}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs cursor-pointer transition-colors ${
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
                <span className="tabular-nums shrink-0 text-[11px] text-[var(--ink-faint)]">
                  {item.count}
                </span>
              </label>
            );
          })}
        </div>
      </AccordionSection>
    );
  };

  return (
    <aside className="w-full shrink-0 lg:w-64">
      <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm lg:sticky lg:top-[76px]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)] cursor-pointer lg:cursor-default"
          >
            <Filter className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span>Filtros</span>
            {activeCount > 0 && (
              <span className="tabular-nums rounded-full bg-[var(--accent-pine)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeCount}
              </span>
            )}
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-terracotta)] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Limpar
            </button>
          )}
        </div>

        <div className={`${mobileOpen ? "block" : "hidden"} thin-scroll max-h-[calc(100vh-140px)] overflow-y-auto lg:block`}>
          {renderGroup("aquisicao", "Situação no Acervo", groups.aquisicao)}
          {renderGroup("status", "Status de Leitura", groups.status)}
          {renderGroup("generos", "Classificação Literária", groups.generos)}
          {renderGroup("paises", "País de Origem", groups.paises)}
          {renderGroup("heranca_fases", "Herança · Fases", groups.heranca_fases)}
          {renderGroup("heranca_papeis", "Herança · Papel", groups.heranca_papeis)}
          {renderGroup("anos_compra", "Ano de Compra", groups.anos_compra)}
          {renderGroup("selos", "Selos / Editoras", groups.selos, seloSearch, setSeloSearch)}
          {renderGroup("autores", "Autores", groups.autores, authorSearch, setAuthorSearch)}
        </div>
      </div>
    </aside>
  );
}
