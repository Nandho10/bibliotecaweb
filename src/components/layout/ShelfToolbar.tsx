import { useRef, type RefObject } from "react";
import {
  ArrowUpDown,
  BookMarked,
  CheckCircle2,
  CloudDownload,
  Columns3,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderKanban,
  GitMerge,
  Grid2x2,
  HelpCircle,
  Hourglass,
  Layers,
  LayoutList,
  ListOrdered,
  LogIn,
  MoreVertical,
  Plus,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Star,
  Table2,
  Upload,
  X,
} from "lucide-react";
import { SlidingTabs } from "../ui/SlidingTabs";
import { DropdownMenu } from "../ui/DropdownMenu";
import type {
  FormatFilter,
  GroupOption,
  QuickStatusFilter,
  SortOption,
  ViewMode,
} from "../../types/book";

interface ShelfToolbarProps {
  quickStatus: QuickStatusFilter;
  onQuickStatusChange: (v: QuickStatusFilter) => void;
  formatFilter: FormatFilter;
  onFormatFilterChange: (v: FormatFilter) => void;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  sortBy: SortOption;
  onSortChange: (v: SortOption) => void;
  groupBy: GroupOption;
  onGroupChange: (v: GroupOption) => void;
  allGroupsCollapsed: boolean;
  onToggleAllGroups: () => void;
  shelfMode: "cards" | "covers" | "table";
  onShelfModeChange: (v: ViewMode) => void;
  isSignedIn: boolean;
  onLogin: () => void;
  filtersOpen: boolean;
  activeFilterCount: number;
  filteredCount: number;
  totalCount: number;
  loading: boolean;
  onToggleFilters: () => void;
  onNewBook: () => void;
  onOpenAiBatch: () => void;
  onOpenLists: () => void;
  onOpenColumns: () => void;
  onExportCSV: () => void;
  onExportPDF: () => void;
  onExportLivroTombo: () => void;
  onShareLibrary: () => void;
  onSyncDefaultCSV: () => void;
  onUploadCSVFile: (file: File) => void;
  onOpenHerancaImport: () => void;
  onOpenPrioritySync: () => void;
  onOpenDuplicateMerge: () => void;
  safeDuplicateCount: number;
}

export function ShelfToolbar({
  quickStatus,
  onQuickStatusChange,
  formatFilter,
  onFormatFilterChange,
  searchQuery,
  onSearchChange,
  searchInputRef,
  sortBy,
  onSortChange,
  groupBy,
  onGroupChange,
  allGroupsCollapsed,
  onToggleAllGroups,
  shelfMode,
  onShelfModeChange,
  isSignedIn,
  onLogin,
  filtersOpen,
  activeFilterCount,
  filteredCount,
  totalCount,
  loading,
  onToggleFilters,
  onNewBook,
  onOpenAiBatch,
  onOpenLists,
  onOpenColumns,
  onExportCSV,
  onExportPDF,
  onExportLivroTombo,
  onShareLibrary,
  onSyncDefaultCSV,
  onUploadCSVFile,
  onOpenHerancaImport,
  onOpenPrioritySync,
  onOpenDuplicateMerge,
  safeDuplicateCount,
}: ShelfToolbarProps) {
  const csvInputRef = useRef<HTMLInputElement>(null);

  const legendContent = (
    <div className="space-y-2.5 p-2 text-xs text-[var(--ink-secondary)]">
      <div className="font-bold text-[var(--ink-primary)]">Legenda da Estante</div>
      <div className="flex items-start gap-2">
        <span className="tabular-nums shrink-0 rounded-full border border-[var(--accent-gold)]/55 bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-gold)]">
          #4
        </span>
        <span>
          <strong>Prioridade de compra</strong> na sua lista Top 100 (#1–#100). Clique no selo
          para ver detalhes e dica editorial.
        </span>
      </div>
      <div className="flex items-start gap-2">
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--accent-gold)] px-2 py-0.5 text-[10px] font-bold text-[#181C20]">
          <Star className="h-2.5 w-2.5 fill-current" />S
        </span>
        <span>
          <strong>Avaliação (Tier):</strong> S (Obra-prima), A (Excelente), B (Muito bom), C (Bom).
        </span>
      </div>
      <div className="border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--ink-muted)]">
        Atalhos no teclado:{" "}
        <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 font-mono text-[10px]">
          /
        </kbd>{" "}
        busca
        {isSignedIn && (
          <>
            {" · "}
            <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1 font-mono text-[10px]">
              N
            </kbd>{" "}
            novo livro
          </>
        )}
      </div>
    </div>
  );

  const renderActionsMenu = (close: () => void) => (
    <div className="space-y-0.5 text-xs">
      {isSignedIn && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onOpenAiBatch();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--accent-gold-soft)] cursor-pointer"
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
            <div>
              <div className="font-semibold text-[var(--accent-gold)]">
                Enriquecer Acervo em Lote (IA)
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Preenche sinopses, editoras e metadados faltantes
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onOpenLists();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Settings2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
            <div>
              <div className="font-semibold">Gerenciar Listas de Opções</div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Edite autores, selos, coleções e classificações
              </div>
            </div>
          </button>
          <div className="my-1 border-t border-[var(--border-hairline)]" />
        </>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          close();
          onExportCSV();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
      >
        <FileSpreadsheet className="h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
        <span>Exportar Catálogo (CSV)</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          close();
          onExportPDF();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
      >
        <FileText className="h-4 w-4 shrink-0 text-[var(--accent-terracotta)]" />
        <span>Exportar Catálogo Filtrado (PDF)</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          close();
          onExportLivroTombo();
        }}
        className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--accent-gold-soft)] cursor-pointer"
      >
        <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
        <div>
          <div className="font-semibold text-[var(--accent-gold)]">
            Exportar Livro-Tombo de Família (PDF)
          </div>
          <div className="text-[11px] text-[var(--ink-muted)]">
            Registro editorial oficial das obras da Herança
          </div>
        </div>
      </button>

      <div className="my-1 border-t border-[var(--border-hairline)]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          close();
          onShareLibrary();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
      >
        <Share2 className="h-4 w-4 shrink-0 text-[var(--accent-slate)]" />
        <span>Compartilhar Link da Estante</span>
      </button>

      {isSignedIn && (
        <>
          <div className="my-1 border-t border-[var(--border-hairline)]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onSyncDefaultCSV();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <CloudDownload className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
            <div>
              <div className="font-semibold">Sincronizar Base CSV Padrão</div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Atualiza o acervo a partir do arquivo CSV hospedado no servidor
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              csvInputRef.current?.click();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Upload className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
            <div>
              <div className="font-semibold">Importar Arquivo CSV Local...</div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Envie um arquivo .csv do seu computador com prévia antes de gravar
              </div>
            </div>
          </button>
          <div className="my-1 border-t border-[var(--border-hairline)]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onOpenDuplicateMerge();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--accent-pine-soft)] cursor-pointer"
          >
            <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 font-semibold text-[var(--accent-pine)]">
                <span>Mesclar Livros Duplicados</span>
                {safeDuplicateCount > 0 && (
                  <span className="tabular-nums rounded-full bg-[var(--accent-terracotta)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {safeDuplicateCount}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Une compras novas aos desejos/Herança sem perder dados
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onOpenPrioritySync();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--accent-gold-soft)] cursor-pointer"
          >
            <ListOrdered className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
            <div>
              <div className="font-semibold text-[var(--accent-gold)]">
                Atualizar Prioridades (Top 100)
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Sincroniza em lote a lista #1–#100 sem duplicidades
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onOpenHerancaImport();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--accent-gold-soft)] cursor-pointer"
          >
            <Hourglass className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
            <div>
              <div className="font-semibold text-[var(--accent-gold)]">
                Importar Plano Herança (35 Anos)
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Vincula fases, prioridades e dicas editoriais ao acervo
              </div>
            </div>
          </button>
        </>
      )}
    </div>
  );

  return (
    <section className="space-y-2 sm:space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 sm:p-3 shadow-sm">
      {/* Row 1: Quick Status Tabs + Format Filter (xl+) + Desktop Primary CTA, Legend & Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="no-scrollbar max-w-full overflow-x-auto">
            <SlidingTabs<QuickStatusFilter>
              ariaLabel="Filtro rápido de situação"
              size="sm"
              value={quickStatus}
              onChange={onQuickStatusChange}
              items={[
                { value: "all", label: "Todos" },
                {
                  value: "adquirido",
                  label: (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                      <span>Acervo</span>
                    </>
                  ),
                },
                { value: "desejo", label: "Desejos" },
                { value: "lendo", label: "Lendo" },
                { value: "lido", label: "Lidos" },
              ]}
            />
          </div>

          <div className="hidden xl:block">
            <SlidingTabs<FormatFilter>
              ariaLabel="Filtro rápido de formato"
              size="sm"
              value={formatFilter}
              onChange={onFormatFilterChange}
              items={[
                { value: "all", label: "Formatos" },
                { value: "Brochura", label: "Brochura" },
                { value: "Capa Dura", label: "Capa Dura" },
                { value: "E-book", label: "E-book" },
              ]}
            />
          </div>
        </div>

        {/* Desktop-only right controls on Row 1 (avoids idle wrapped row on mobile) */}
        <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onNewBook}
              title="Cadastrar nova obra (atalho: N)"
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Livro</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--accent-pine)]/40 bg-[var(--accent-pine-soft)] px-3 text-xs font-bold text-[var(--accent-pine)] hover:border-[var(--accent-pine)] cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Entrar para editar</span>
            </button>
          )}

          <DropdownMenu
            align="right"
            widthClass="w-72"
            trigger={({ open, toggle }) => (
              <button
                type="button"
                aria-expanded={open}
                aria-haspopup="menu"
                aria-label="Legenda de selos e prioridades"
                title="Legenda de selos, notas e prioridades"
                onClick={toggle}
                className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            )}
          >
            {() => legendContent}
          </DropdownMenu>

          <DropdownMenu
            align="right"
            widthClass="w-80"
            trigger={({ open, toggle }) => (
              <button
                type="button"
                aria-expanded={open}
                aria-haspopup="menu"
                onClick={toggle}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <MoreVertical className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>Ações</span>
              </button>
            )}
          >
            {renderActionsMenu}
          </DropdownMenu>
        </div>
      </div>

      {/* Row 2: Search + Collapsible Filtros (all breakpoints) + Mobile Ações + Sort + Group + View Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-2 sm:pt-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div className="relative min-w-[140px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--ink-faint)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Buscar obras na estante"
              placeholder="Buscar título, autor ou ISBN..."
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-8 pr-7 text-xs sm:text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Limpar busca"
                className="absolute right-1.5 top-2 rounded-md p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filter Panel Toggle — Desktop collapsible sidebar + Mobile slide-over drawer */}
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={onToggleFilters}
            title={filtersOpen ? "Recolher painel de filtros" : "Abrir painel de filtros"}
            className={`btn-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
              filtersOpen
                ? "border-[var(--accent-pine)] bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
            }`}
          >
            <Filter className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="tabular-nums rounded-full bg-[var(--accent-pine)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Compact Mobile Actions Trigger inline with Search (eliminates extra row!) */}
          <div className="sm:hidden">
            <DropdownMenu
              align="right"
              widthClass="w-72"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-haspopup="menu"
                  aria-label="Mais ações"
                  title="Ações da estante"
                  onClick={toggle}
                  className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4 text-[var(--ink-muted)]" />
                </button>
              )}
            >
              {renderActionsMenu}
            </DropdownMenu>
          </div>
        </div>

        <div className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-1.5 sm:gap-2">
          <label className="inline-flex h-9 min-w-0 flex-1 sm:flex-none items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink-muted)] focus-within:border-[var(--accent-gold)] focus-within:ring-2 focus-within:ring-[var(--accent-gold)]/40">
            <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
            <select
              aria-label="Ordenar obras"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="w-full min-w-0 truncate sm:w-auto bg-transparent text-xs font-medium text-[var(--ink-primary)] focus:outline-none cursor-pointer"
            >
              <optgroup label="Acervo & Leitura">
                <option value="recentes">Mais recentes</option>
                <option value="antigos">Mais antigos</option>
                <option value="melhor_nota">Melhor avaliados</option>
                <option value="ano_compra">Ano de Compra (Recentes)</option>
                <option value="ano_leitura">Ano de Leitura (Recentes)</option>
              </optgroup>
              <optgroup label="Plano Herança">
                <option value="prioridade_compra">Prioridade de Compra (Top 100: 1–100)</option>
                <option value="heranca_ordem">Ordem do Plano Herança (1º–35º Ano)</option>
              </optgroup>
              <optgroup label="Catálogo">
                <option value="az">Título (A–Z)</option>
                <option value="za">Título (Z–A)</option>
                <option value="pais">País de Origem (A–Z)</option>
                <option value="pub_nova">Publicação mais nova</option>
                <option value="pub_antiga">Publicação mais antiga</option>
                <option value="mais_paginas">Mais páginas</option>
                <option value="menos_paginas">Menos páginas</option>
              </optgroup>
            </select>
          </label>

          {shelfMode !== "table" && (
            <>
              <label className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink-muted)] focus-within:border-[var(--accent-gold)] focus-within:ring-2 focus-within:ring-[var(--accent-gold)]/40">
                <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                <select
                  aria-label="Agrupar obras"
                  value={groupBy}
                  onChange={(e) => onGroupChange(e.target.value as GroupOption)}
                  className="bg-transparent text-xs font-medium text-[var(--ink-primary)] focus:outline-none cursor-pointer"
                >
                  <option value="none">Sem Agrupamento</option>
                  <option value="pais">País de Origem</option>
                  <option value="heranca_fase">Fase do Plano Herança</option>
                  <option value="heranca_ano">Ano do Plano Herança</option>
                  <option value="heranca_papel">Papel na Herança</option>
                  <option value="authors">Autor</option>
                  <option value="selo">Selo / Editora</option>
                  <option value="colecao">Coleção</option>
                  <option value="genre">Classificação Literária</option>
                  <option value="formato">Formato</option>
                </select>
              </label>

              {groupBy !== "none" && (
                <button
                  type="button"
                  onClick={onToggleAllGroups}
                  className="btn-press hidden md:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{allGroupsCollapsed ? "Expandir todos" : "Recolher todos"}</span>
                </button>
              )}
            </>
          )}

          {/* Shelf Sub-View Mode + Mobile Legend */}
          <div className="flex shrink-0 items-center gap-1.5">
            <SlidingTabs<"cards" | "covers" | "table">
              ariaLabel="Modo de visualização da estante"
              size="sm"
              value={shelfMode}
              onChange={(m) => onShelfModeChange(m)}
              items={[
                {
                  value: "cards",
                  title: "Visualização em Cards",
                  ariaLabel: "Visualização em Cards",
                  label: <LayoutList className="h-3.5 w-3.5" />,
                },
                {
                  value: "covers",
                  title: "Visualização em Capas",
                  ariaLabel: "Visualização em Capas",
                  label: <Grid2x2 className="h-3.5 w-3.5" />,
                },
                {
                  value: "table",
                  title: "Visualização em Tabela",
                  ariaLabel: "Visualização em Tabela",
                  label: <Table2 className="h-3.5 w-3.5" />,
                },
              ]}
            />
            {shelfMode === "table" && (
              <button
                type="button"
                onClick={onOpenColumns}
                title="Configurar colunas da tabela"
                aria-label="Configurar colunas da tabela"
                className="btn-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <Columns3 className="h-3.5 w-3.5" />
              </button>
            )}
            <div className="sm:hidden">
              <DropdownMenu
                align="right"
                widthClass="w-72"
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-haspopup="menu"
                    aria-label="Legenda de selos e prioridades"
                    onClick={toggle}
                    className="btn-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                )}
              >
                {() => legendContent}
              </DropdownMenu>
            </div>
          </div>
        </div>
      </div>

      {/* Compact inline mobile count + primary action */}
      <div className="flex items-center justify-between pt-0.5 text-[11px] font-semibold text-[var(--ink-muted)] sm:hidden">
        <span className="tabular-nums">
          {loading
            ? "Carregando acervo..."
            : filteredCount === totalCount
              ? `${totalCount} obras no acervo`
              : `${filteredCount} de ${totalCount} obras`}
        </span>
        {isSignedIn ? (
          <button
            type="button"
            onClick={onNewBook}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-pine)] px-2.5 py-0.5 text-[11px] font-bold text-white cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Novo Livro</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onLogin}
            className="text-[var(--accent-pine)] underline underline-offset-2 cursor-pointer"
          >
            Entrar para editar
          </button>
        )}
      </div>

      <input
        ref={csvInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadCSVFile(f);
          e.target.value = "";
        }}
      />
    </section>
  );
}
