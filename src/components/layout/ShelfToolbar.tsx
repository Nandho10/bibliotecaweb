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
  MoreHorizontal,
  ScanLine,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Star,
  Table2,
  Upload,
  X,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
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
  onOpenCoverScanner: () => void;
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
  onOpenCoverScanner,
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
        <span className="font-mono-tech shrink-0 rounded-md border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-gold)]">
          #4
        </span>
        <span>
          <strong>Prioridade de compra</strong> na sua lista Top 100 (#1–#100). Clique no selo
          para ver detalhes e dica editorial.
        </span>
      </div>
      <div className="flex items-start gap-2">
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--accent-gold)] px-1.5 py-0.5 text-[10px] font-bold text-[#14171A]">
          <Star className="h-2.5 w-2.5 fill-current" />S
        </span>
        <span>
          <strong>Avaliação (Tier):</strong> S (Obra-prima), A (Excelente), B (Muito bom), C (Bom).
        </span>
      </div>
      <div className="border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--ink-muted)]">
        Atalhos:{" "}
        <kbd className="font-mono-tech rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-primary)]">
          /
        </kbd>{" "}
        buscar
        {isSignedIn && (
          <>
            {" · "}
            <kbd className="font-mono-tech rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-primary)]">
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
              onOpenCoverScanner();
            }}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--accent-pine-soft)] cursor-pointer"
          >
            <ScanLine className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
            <div>
              <div className="font-semibold text-[var(--accent-pine)]">
                Escanear Capa / Prateleira (IA)
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Cadastre 1 capa ou uma pilha inteira por foto
              </div>
            </div>
          </button>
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
                  <span className="font-mono-tech rounded-full bg-[var(--accent-terracotta)] px-1.5 py-0.5 text-[10px] font-bold text-white">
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

  const surfaceControlClass =
    "border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:border-[var(--border-strong)]";

  return (
    <section aria-label="Controles da estante" className="space-y-2.5">
      {/* Row 1: Unified Borderless Command Bar (Search + Filters + Sort/Group + View Mode + Primary CTA) */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-[260px] flex-1 items-center gap-2">
          {/* Primary Search */}
          <div className="relative min-w-[160px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Buscar obras na estante"
              placeholder="Buscar título, autor, editora ou ISBN..."
              className={`h-10 w-full rounded-xl pl-9 pr-9 text-xs sm:text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)]/35 ${surfaceControlClass}`}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="font-mono-tech pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-faint)] sm:inline-flex"
              >
                /
              </kbd>
            )}
          </div>

          {/* Filter Panel Toggle */}
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={onToggleFilters}
            title={filtersOpen ? "Recolher painel de filtros" : "Abrir painel de filtros"}
            className={`btn-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
              filtersOpen
                ? "border border-[var(--accent-pine)] bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                : `${surfaceControlClass} text-[var(--ink-primary)]`
            }`}
          >
            <Filter className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span className="font-mono-tech rounded-full bg-[var(--accent-pine)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Compact Mobile Actions Trigger */}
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
                  className={`btn-press relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
                >
                  <MoreHorizontal className="h-4 w-4 text-[var(--ink-muted)]" />
                  {isSignedIn && safeDuplicateCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent-terracotta)]" />
                  )}
                </button>
              )}
            >
              {renderActionsMenu}
            </DropdownMenu>
          </div>
        </div>

        {/* Sort + Group + View Switcher + Desktop CTA Cluster */}
        <div className="flex w-full sm:w-auto flex-wrap items-center justify-between sm:justify-start gap-2">
          <label
            className={`inline-flex h-10 min-w-0 flex-1 sm:flex-none items-center gap-1.5 rounded-xl px-3 text-xs text-[var(--ink-muted)] focus-within:border-[var(--accent-gold)] focus-within:ring-2 focus-within:ring-[var(--accent-gold)]/35 ${surfaceControlClass}`}
          >
            <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" />
            <select
              aria-label="Ordenar obras"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="w-full min-w-0 truncate sm:w-auto bg-transparent text-xs font-semibold text-[var(--ink-primary)] focus:outline-none cursor-pointer"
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
              <label
                className={`hidden md:inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs text-[var(--ink-muted)] focus-within:border-[var(--accent-gold)] focus-within:ring-2 focus-within:ring-[var(--accent-gold)]/35 ${surfaceControlClass}`}
              >
                <FolderKanban className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" />
                <select
                  aria-label="Agrupar obras"
                  value={groupBy}
                  onChange={(e) => onGroupChange(e.target.value as GroupOption)}
                  className="bg-transparent text-xs font-semibold text-[var(--ink-primary)] focus:outline-none cursor-pointer"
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
                  className={`btn-press hidden md:inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{allGroupsCollapsed ? "Expandir todos" : "Recolher todos"}</span>
                </button>
              )}
            </>
          )}

          {/* Shelf Sub-View Mode */}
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
                className={`btn-press inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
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
                    className={`btn-press inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                )}
              >
                {() => legendContent}
              </DropdownMenu>
            </div>
          </div>

          {/* Desktop Primary Action Cluster (anchored right on Row 1 — zero dead void!) */}
          <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
            <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-[var(--border-hairline)] lg:block" />

            {isSignedIn ? (
              <>
                <button
                  type="button"
                  onClick={onOpenCoverScanner}
                  title="Cadastrar escaneando 1 capa ou pilha/prateleira com IA"
                  className={`btn-press inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
                >
                  <ScanLine className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                  <span className="hidden xl:inline">Escanear Capa</span>
                  <span className="xl:hidden">Capa</span>
                </button>
                <button
                  type="button"
                  onClick={onNewBook}
                  title="Cadastrar nova obra (atalho: N)"
                  className="btn-press inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent-pine)] pl-2.5 pr-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_10px_rgba(25,93,76,0.22)] hover:bg-[var(--accent-pine-hover)] cursor-pointer"
                >
                  <AppIcon name="cadastro" size="sm" className="ring-white/25" />
                  <span>Novo Livro</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onLogin}
                className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--accent-pine)]/40 bg-[var(--accent-pine-soft)] px-3 text-xs font-semibold text-[var(--accent-pine)] hover:border-[var(--accent-pine)] cursor-pointer"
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
                  className={`btn-press inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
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
                  className={`btn-press relative inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
                >
                  <MoreHorizontal className="h-4 w-4 text-[var(--ink-muted)]" />
                  <span>Ações</span>
                  {isSignedIn && safeDuplicateCount > 0 && (
                    <span className="font-mono-tech rounded-full bg-[var(--accent-terracotta)] px-1.5 py-0.2 text-[10px] font-bold text-white">
                      {safeDuplicateCount}
                    </span>
                  )}
                </button>
              )}
            >
              {renderActionsMenu}
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Row 2: Quick Filter Rail + Live Status Readout (balanced left-to-right, no boxed container) */}
      <div className="flex items-center justify-between gap-3">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto py-0.5">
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

          <span
            aria-hidden="true"
            className="hidden h-4 w-px shrink-0 bg-[var(--border-hairline)] lg:block"
          />

          <div className="hidden shrink-0 lg:block">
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

        {/* Right-aligned catalog readout on desktop */}
        <div className="hidden shrink-0 items-center gap-1.5 text-xs text-[var(--ink-muted)] sm:flex">
          {loading ? (
            <span>Carregando acervo...</span>
          ) : filteredCount === totalCount ? (
            <span>
              Exibindo{" "}
              <strong className="font-mono-tech font-semibold text-[var(--ink-primary)]">
                {totalCount}
              </strong>{" "}
              obras
            </span>
          ) : (
            <span>
              <strong className="font-mono-tech font-semibold text-[var(--ink-primary)]">
                {filteredCount}
              </strong>{" "}
              de{" "}
              <span className="font-mono-tech">{totalCount}</span> obras
            </span>
          )}
        </div>
      </div>

      {/* Compact inline mobile count + primary action */}
      <div className="flex items-center justify-between pt-0.5 text-[11px] font-semibold text-[var(--ink-muted)] sm:hidden">
        <span className="font-mono-tech">
          {loading
            ? "Carregando acervo..."
            : filteredCount === totalCount
              ? `${totalCount} obras no acervo`
              : `${filteredCount} de ${totalCount} obras`}
        </span>
        {isSignedIn ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenCoverScanner}
              className={`btn-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] cursor-pointer ${surfaceControlClass}`}
            >
              <ScanLine className="h-3 w-3 text-[var(--accent-pine)]" />
              <span>Ler Capa</span>
            </button>
            <button
              type="button"
              onClick={onNewBook}
              className="btn-press inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-pine)] pl-1.5 pr-3 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              <AppIcon name="cadastro" size="xs" className="ring-white/25" />
              <span>Novo Livro</span>
            </button>
          </div>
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
