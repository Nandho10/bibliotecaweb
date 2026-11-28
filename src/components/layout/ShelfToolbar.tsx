import { useRef } from "react";
import {
  ArrowUpDown,
  BookMarked,
  CheckCircle2,
  CloudDownload,
  Columns3,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Grid2x2,
  Hourglass,
  Layers,
  LayoutList,
  MoreVertical,
  Plus,
  Search,
  Settings2,
  Share2,
  Sparkles,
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
  sortBy: SortOption;
  onSortChange: (v: SortOption) => void;
  groupBy: GroupOption;
  onGroupChange: (v: GroupOption) => void;
  allGroupsCollapsed: boolean;
  onToggleAllGroups: () => void;
  shelfMode: "cards" | "covers" | "table";
  onShelfModeChange: (v: ViewMode) => void;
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
}

export function ShelfToolbar({
  quickStatus,
  onQuickStatusChange,
  formatFilter,
  onFormatFilterChange,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  groupBy,
  onGroupChange,
  allGroupsCollapsed,
  onToggleAllGroups,
  shelfMode,
  onShelfModeChange,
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
}: ShelfToolbarProps) {
  const csvInputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-sm">
      {/* Row 1: Quick Status Tabs + Format Filter + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <div className="max-w-full overflow-x-auto pb-0.5">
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
                      <span>No Acervo</span>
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
              ariaLabel="Filtro de formato"
              size="sm"
              value={formatFilter}
              onChange={onFormatFilterChange}
              items={[
                { value: "all", label: "Todos formatos" },
                { value: "Brochura", label: "Brochura" },
                { value: "Capa Dura", label: "Capa Dura" },
                { value: "E-book", label: "E-book" },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNewBook}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Livro</span>
          </button>

          <button
            type="button"
            onClick={onOpenAiBatch}
            title="Preencher metadados faltantes em lote com IA Gemini"
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--accent-gold)]/50 bg-[#181C20] px-3.5 text-xs font-bold text-[#F5D68B] shadow-sm hover:bg-[#232930] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span>IA em Lote</span>
          </button>

          <DropdownMenu
            align="right"
            widthClass="w-72"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <MoreVertical className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>Ações</span>
              </button>
            )}
          >
            {(close) => (
              <div className="space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onOpenAiBatch();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  Enriquecer Acervo em Lote (IA)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onOpenLists();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <Settings2 className="h-4 w-4 text-[var(--ink-muted)]" />
                  Gerenciar Listas de Opções
                </button>
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onExportCSV();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[var(--accent-pine)]" />
                  Exportar Catálogo (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onExportPDF();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <FileText className="h-4 w-4 text-[var(--accent-terracotta)]" />
                  Exportar Catálogo Filtrado (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onExportLivroTombo();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] cursor-pointer"
                >
                  <BookMarked className="h-4 w-4" />
                  Exportar Livro-Tombo de Família (PDF)
                </button>
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onShareLibrary();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <Share2 className="h-4 w-4 text-[var(--accent-slate)]" />
                  Compartilhar Link da Estante
                </button>
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onSyncDefaultCSV();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <CloudDownload className="h-4 w-4 text-[var(--accent-pine)]" />
                  Sincronizar Base CSV Atualizada
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    csvInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <Upload className="h-4 w-4 text-[var(--accent-gold)]" />
                  Atualizar via Arquivo CSV...
                </button>
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onOpenHerancaImport();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)] cursor-pointer"
                >
                  <Hourglass className="h-4 w-4" />
                  Importar Plano Herança (35 Anos)
                </button>
              </div>
            )}
          </DropdownMenu>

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
        </div>
      </div>

      {/* Row 2: Search + Sort + Group + View Switcher */}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--border-hairline)] pt-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--ink-faint)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por título, autor, ISBN, país ou classificação..."
            className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-9 pr-8 text-xs sm:text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent-gold)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Limpar busca"
              className="absolute right-2 top-2 rounded-md p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink-muted)]">
            <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
            <select
              aria-label="Ordenar obras"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="bg-transparent text-xs font-medium text-[var(--ink-primary)] focus:outline-none cursor-pointer"
            >
              <option value="recentes">Mais recentes (Adição)</option>
              <option value="antigos">Mais antigos (Adição)</option>
              <option value="prioridade_compra">Prioridade de Compra (Fase I: 1–120)</option>
              <option value="heranca_ordem">Ordem do Plano Herança (1º–35º Ano)</option>
              <option value="melhor_nota">Melhor avaliados</option>
              <option value="ano_compra">Ano de Compra (Recentes)</option>
              <option value="ano_leitura">Ano de Leitura (Recentes)</option>
              <option value="pub_nova">Publicação mais nova</option>
              <option value="pub_antiga">Publicação mais antiga</option>
              <option value="az">Título (A–Z)</option>
              <option value="za">Título (Z–A)</option>
              <option value="pais">País de Origem (A–Z)</option>
              <option value="mais_paginas">Mais páginas</option>
              <option value="menos_paginas">Menos páginas</option>
            </select>
          </label>

          <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink-muted)]">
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
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{allGroupsCollapsed ? "Expandir todos" : "Recolher todos"}</span>
            </button>
          )}

          {/* Shelf Sub-View Mode: Cards / Covers / Table */}
          <div className="flex items-center gap-1.5">
            <SlidingTabs<"cards" | "covers" | "table">
              ariaLabel="Modo de visualização da estante"
              size="sm"
              value={shelfMode}
              onChange={(m) => onShelfModeChange(m)}
              items={[
                {
                  value: "cards",
                  title: "Visualização em Cards",
                  label: <LayoutList className="h-3.5 w-3.5" />,
                },
                {
                  value: "covers",
                  title: "Visualização em Capas",
                  label: <Grid2x2 className="h-3.5 w-3.5" />,
                },
                {
                  value: "table",
                  title: "Visualização em Tabela",
                  label: <Table2 className="h-3.5 w-3.5" />,
                },
              ]}
            />
            {shelfMode === "table" && (
              <button
                type="button"
                onClick={onOpenColumns}
                title="Configurar colunas da tabela"
                className="btn-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <Columns3 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
