import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { TopHeader } from "./components/layout/TopHeader";
import { ShelfToolbar } from "./components/layout/ShelfToolbar";
import { SidebarFilters } from "./components/layout/SidebarFilters";
import { CardsView } from "./components/views/CardsView";
import { CoversView } from "./components/views/CoversView";
import { TABLE_COLUMNS, TableView } from "./components/views/TableView";
import { StatsView } from "./components/views/StatsView";
import { InsightsView } from "./components/views/InsightsView";
import { HerancaView } from "./components/views/HerancaView";
import { BookDetailsModal } from "./components/modals/BookDetailsModal";
import { BookFormModal } from "./components/modals/BookFormModal";
import { AiBatchModal } from "./components/modals/AiBatchModal";
import { ReadingJournalModal } from "./components/modals/ReadingJournalModal";
import {
  BarcodeScannerModal,
  ColumnsModal,
  HerancaDicaModal,
  HerancaImportModal,
  ListsManagerModal,
  MarkAcquiredModal,
} from "./components/modals/UtilityModals";
import { ModalShell } from "./components/ui/ModalShell";
import { ToastContainer } from "./components/ui/ToastContainer";
import { useLibraryData, useToasts } from "./hooks/useLibraryData";
import { loginWithGoogle, logoutFromGoogle } from "./lib/firebase";
import {
  getBookHerancaYearNum,
  getNotaWeight,
  normalizeHerancaAno,
  PAPEL_PRIORITY,
  parsePageNumber,
} from "./lib/bookUtils";
import {
  exportBooksCSV,
  exportCatalogPDF,
  exportLivroTomboPDF,
  syncBooksFromCSVText,
} from "./lib/csvAndPdf";
import type {
  Book,
  FormatFilter,
  GroupOption,
  QuickStatusFilter,
  SidebarFilterState,
  SortOption,
  ViewMode,
} from "./types/book";

const EMPTY_SIDEBAR: SidebarFilterState = {
  status: [],
  aquisicao: [],
  anos_compra: [],
  heranca_fases: [],
  heranca_papeis: [],
  paises: [],
  generos: [],
  selos: [],
  autores: [],
};

export default function App() {
  const {
    user,
    books,
    loading,
    dropdownLists,
    saveDropdownOption,
    updateDropdownCategory,
    saveBookRecord,
    updateBookFields,
    mergeBookFields,
    deleteBookRecord,
  } = useLibraryData();

  const { toasts, pushToast, dismissToast } = useToasts();
  const notify = useCallback(
    (type: "success" | "error" | "info" | "warning", title: string, description?: string) => {
      pushToast({ type, title, description });
    },
    [pushToast]
  );

  // Theme
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem("theme") === "dark" ? "dark" : "light"
  );
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  // View & Filter State
  const [currentView, setCurrentView] = useState<ViewMode>("cards");
  const [lastShelfMode, setLastShelfMode] = useState<"cards" | "covers" | "table">("cards");
  const [quickStatus, setQuickStatus] = useState<QuickStatusFilter>("all");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("recentes");
  const [groupBy, setGroupBy] = useState<GroupOption>("none");
  const [sidebarFilters, setSidebarFilters] = useState<SidebarFilterState>(EMPTY_SIDEBAR);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());

  // Table visible columns persisted in localStorage
  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("tableColsVisible") || "{}");
      if (saved && typeof saved === "object") return saved;
    } catch {
      // ignore
    }
    return Object.fromEntries(TABLE_COLUMNS.map((c) => [c.id, c.defaultVisible]));
  });

  // Modals State
  const [detailBookId, setDetailBookId] = useState<string | null>(null);
  const [journalBookId, setJournalBookId] = useState<string | null>(null);
  const [dicaBookId, setDicaBookId] = useState<string | null>(null);
  const [markAcqBookId, setMarkAcqBookId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [formInitialTab, setFormInitialTab] = useState<
    "basico" | "editoracao" | "classificacao" | "heranca" | "avaliacao"
  >("basico");
  const [scannedIsbn, setScannedIsbn] = useState<string | null>(null);

  const [aiBatchOpen, setAiBatchOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [herancaImportOpen, setHerancaImportOpen] = useState(false);

  // URL ?book=ID deep link
  const checkedUrlRef = useRef(false);
  useEffect(() => {
    if (checkedUrlRef.current || books.length === 0) return;
    checkedUrlRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("book");
    if (id && books.some((b) => b.id === id)) {
      setDetailBookId(id);
    }
  }, [books]);

  const booksById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const detailBook = detailBookId ? booksById.get(detailBookId) ?? null : null;
  const journalBook = journalBookId ? booksById.get(journalBookId) ?? null : null;
  const dicaBook = dicaBookId ? booksById.get(dicaBookId) ?? null : null;
  const markAcqBook = markAcqBookId ? booksById.get(markAcqBookId) ?? null : null;

  // Filtered & sorted books
  const filteredBooks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = books.filter((b) => {
      if (formatFilter !== "all" && !(b.formato || "").toLowerCase().includes(formatFilter.toLowerCase())) {
        return false;
      }

      if (quickStatus === "adquirido") {
        const aq = (b.aquisicao || "").toLowerCase();
        if (!(aq === "adquirido" || (!aq && b.status === "Lido"))) return false;
      } else if (quickStatus === "desejo") {
        const aq = (b.aquisicao || "").toLowerCase();
        if (!(aq === "desejo" || b.status === "Wishlist")) return false;
      } else if (quickStatus === "lendo") {
        if ((b.status || "").toLowerCase() !== "lendo") return false;
      } else if (quickStatus === "lido") {
        if ((b.status || "").toLowerCase() !== "lido") return false;
      }

      if (sidebarFilters.status.length > 0 && !sidebarFilters.status.includes(b.status)) return false;
      if (
        sidebarFilters.aquisicao.length > 0 &&
        !sidebarFilters.aquisicao.includes(b.aquisicao) &&
        !(sidebarFilters.aquisicao.includes("Não informado") && !b.aquisicao)
      ) {
        return false;
      }
      if (
        sidebarFilters.anos_compra.length > 0 &&
        !sidebarFilters.anos_compra.includes(String(b.ano_compra))
      ) {
        return false;
      }
      if (sidebarFilters.selos.length > 0 && !sidebarFilters.selos.includes(b.selo)) return false;
      if (
        sidebarFilters.paises.length > 0 &&
        !sidebarFilters.paises.includes(b.pais) &&
        !(sidebarFilters.paises.includes("Não informado") && !b.pais)
      ) {
        return false;
      }
      if (
        sidebarFilters.heranca_fases.length > 0 &&
        !sidebarFilters.heranca_fases.includes(b.heranca_fase)
      ) {
        return false;
      }
      if (
        sidebarFilters.heranca_papeis.length > 0 &&
        !sidebarFilters.heranca_papeis.includes(b.heranca_papel)
      ) {
        return false;
      }
      if (
        sidebarFilters.autores.length > 0 &&
        !sidebarFilters.autores.some((a) => (b.authors || "").includes(a))
      ) {
        return false;
      }
      if (
        sidebarFilters.generos.length > 0 &&
        !sidebarFilters.generos.includes(b.genre) &&
        !(sidebarFilters.generos.includes("Não classificado") && !b.genre)
      ) {
        return false;
      }

      if (q) {
        const hay = `${b.title} ${b.authors} ${b.isbn} ${b.pais} ${b.genre} ${b.selo}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...list];
    if (sortBy === "antigos") {
      sorted.reverse();
    } else if (sortBy === "prioridade_compra") {
      sorted.sort((a, b) => {
        const pA = a.heranca_prioridade_compra ?? 9999;
        const pB = b.heranca_prioridade_compra ?? 9999;
        return pA !== pB ? pA - pB : a.title.localeCompare(b.title, "pt-BR");
      });
    } else if (sortBy === "heranca_ordem") {
      sorted.sort((a, b) => {
        const yA = getBookHerancaYearNum(a) ?? 999;
        const yB = getBookHerancaYearNum(b) ?? 999;
        if (yA !== yB) return yA - yB;
        return (parseInt(String(a.heranca_ordem), 10) || 99) - (parseInt(String(b.heranca_ordem), 10) || 99);
      });
    } else if (sortBy === "melhor_nota") {
      sorted.sort((a, b) => getNotaWeight(b.nota) - getNotaWeight(a.nota));
    } else if (sortBy === "ano_compra") {
      sorted.sort(
        (a, b) =>
          (parseInt(String(b.ano_compra || 0).match(/\d{4}/)?.[0] || "0", 10) || 0) -
          (parseInt(String(a.ano_compra || 0).match(/\d{4}/)?.[0] || "0", 10) || 0)
      );
    } else if (sortBy === "ano_leitura") {
      sorted.sort(
        (a, b) =>
          (parseInt(String(b.ano_leitura || 0).match(/\d{4}/)?.[0] || "0", 10) || 0) -
          (parseInt(String(a.ano_leitura || 0).match(/\d{4}/)?.[0] || "0", 10) || 0)
      );
    } else if (sortBy === "pub_nova") {
      sorted.sort(
        (a, b) =>
          (parseInt(String(b.ano_pub || 0).match(/\d{4}/)?.[0] || "0", 10) || 0) -
          (parseInt(String(a.ano_pub || 0).match(/\d{4}/)?.[0] || "0", 10) || 0)
      );
    } else if (sortBy === "pub_antiga") {
      sorted.sort((a, b) => {
        const yA = parseInt(String(a.ano_pub || 0).match(/\d{4}/)?.[0] || "0", 10) || 0;
        const yB = parseInt(String(b.ano_pub || 0).match(/\d{4}/)?.[0] || "0", 10) || 0;
        if (yA === 0 && yB !== 0) return 1;
        if (yB === 0 && yA !== 0) return -1;
        return yA - yB;
      });
    } else if (sortBy === "az") {
      sorted.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    } else if (sortBy === "za") {
      sorted.sort((a, b) => b.title.localeCompare(a.title, "pt-BR"));
    } else if (sortBy === "pais") {
      sorted.sort((a, b) => {
        const cmp = (a.pais || "ZZZ").localeCompare(b.pais || "ZZZ", "pt-BR");
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, "pt-BR");
      });
    } else if (sortBy === "mais_paginas") {
      sorted.sort((a, b) => parsePageNumber(b.pages) - parsePageNumber(a.pages));
    } else if (sortBy === "menos_paginas") {
      sorted.sort((a, b) => {
        const pA = parsePageNumber(a.pages);
        const pB = parsePageNumber(b.pages);
        if (pA === 0 && pB !== 0) return 1;
        if (pB === 0 && pA !== 0) return -1;
        return pA - pB;
      });
    }

    if (groupBy !== "none") {
      sorted.sort((a, b) => {
        let gA = String((a as unknown as Record<string, unknown>)[groupBy] || "Não Classificado");
        let gB = String((b as unknown as Record<string, unknown>)[groupBy] || "Não Classificado");
        if (groupBy === "heranca_ano") {
          gA = normalizeHerancaAno(gA) || "Sem Ano Definido";
          gB = normalizeHerancaAno(gB) || "Sem Ano Definido";
        } else if (groupBy === "heranca_papel") {
          const pA = PAPEL_PRIORITY[gA] || 99;
          const pB = PAPEL_PRIORITY[gB] || 99;
          if (pA !== pB) return pA - pB;
        }
        return gA.localeCompare(gB, "pt-BR", { numeric: true });
      });
    }

    return sorted;
  }, [books, formatFilter, quickStatus, sidebarFilters, searchQuery, sortBy, groupBy]);

  const groupKeys = useMemo(() => {
    if (groupBy === "none") return [];
    const set = new Set<string>();
    filteredBooks.forEach((b) => {
      let k = String((b as unknown as Record<string, unknown>)[groupBy] || "").trim() || "Não Classificado";
      if (groupBy === "heranca_ano") k = normalizeHerancaAno(k) || "Sem Ano Definido";
      set.add(k);
    });
    return [...set];
  }, [filteredBooks, groupBy]);

  const allGroupsCollapsed = groupKeys.length > 0 && collapsedGroups.size >= groupKeys.length;

  const handleToggleAllGroups = () => {
    if (allGroupsCollapsed) {
      setCollapsedGroups(new Set());
    } else {
      setCollapsedGroups(new Set(groupKeys));
    }
  };

  const handleSelectView = (view: ViewMode) => {
    if (view === "cards" || view === "covers" || view === "table") {
      setLastShelfMode(view);
    }
    setCurrentView(view);
  };

  const handleToggleSidebarFilter = (key: keyof SidebarFilterState, value: string) => {
    setSidebarFilters((prev) => {
      const exists = prev[key].includes(value);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((v) => v !== value) : [...prev[key], value],
      };
    });
  };

  const handleLogin = async () => {
    try {
      await loginWithGoogle();
      notify("success", "Conectado com sucesso");
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "auth/popup-closed-by-user") return;
      notify("error", "Erro ao entrar com Google", (err as Error).message);
    }
  };

  const handleLogout = async () => {
    await logoutFromGoogle();
    notify("info", "Sessão encerrada");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBookRecord(deleteTarget.id);
      if (detailBookId === deleteTarget.id) setDetailBookId(null);
      if (editingBook?.id === deleteTarget.id) setFormOpen(false);
      notify("info", `Livro "${deleteTarget.title}" excluído do acervo.`);
      setDeleteTarget(null);
    } catch (err) {
      notify("error", "Erro ao excluir", (err as Error).message);
    }
  };

  const handleSyncDefaultCSV = async () => {
    if (!user) {
      notify("warning", "Login necessário", "Entre com sua conta Google de administrador para sincronizar.");
      return;
    }
    try {
      notify("info", "Sincronizando base CSV...", "Aguarde enquanto os registros são atualizados.");
      const resp = await fetch("/static/minha_biblioteca_atualizada.csv");
      if (!resp.ok) throw new Error("Arquivo CSV não encontrado no servidor.");
      const text = await resp.text();
      const count = await syncBooksFromCSVText(text, books);
      notify("success", "Sincronização concluída", `${count} livros atualizados no Firestore.`);
    } catch (err) {
      notify("error", "Erro na sincronização CSV", (err as Error).message);
    }
  };

  const handleUploadCSV = (file: File) => {
    if (!user) {
      notify("warning", "Login necessário", "Entre com sua conta Google de administrador.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const count = await syncBooksFromCSVText(String(e.target?.result || ""), books);
        notify("success", "CSV importado", `${count} obras sincronizadas no Firestore.`);
      } catch (err) {
        notify("error", "Erro ao importar CSV", (err as Error).message);
      }
    };
    reader.readAsText(file);
  };

  const handleShareLibrary = () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    navigator.clipboard
      .writeText(url)
      .then(() => notify("success", "Link da estante copiado", url))
      .catch(() => notify("info", "Link da estante", url));
  };

  const handleToggleCol = (colId: string) => {
    setVisibleCols((prev) => {
      const def = TABLE_COLUMNS.find((c) => c.id === colId)?.defaultVisible ?? true;
      const next = { ...prev, [colId]: !(prev[colId] ?? def) };
      localStorage.setItem("tableColsVisible", JSON.stringify(next));
      return next;
    });
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: keyof SidebarFilterState; value: string }> = [];
    (Object.keys(sidebarFilters) as Array<keyof SidebarFilterState>).forEach((k) => {
      sidebarFilters[k].forEach((val) => chips.push({ key: k, value: val }));
    });
    return chips;
  }, [sidebarFilters]);

  const isShelfView = currentView === "cards" || currentView === "covers" || currentView === "table";

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <TopHeader
        currentView={currentView}
        onSelectSection={(v) => handleSelectView(v === "cards" ? lastShelfMode : v)}
        totalCount={books.length}
        filteredCount={filteredBooks.length}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        user={user}
        onLogin={() => void handleLogin()}
        onLogout={() => void handleLogout()}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {isShelfView ? (
          <div className="space-y-4">
            <ShelfToolbar
              quickStatus={quickStatus}
              onQuickStatusChange={setQuickStatus}
              formatFilter={formatFilter}
              onFormatFilterChange={setFormatFilter}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              sortBy={sortBy}
              onSortChange={setSortBy}
              groupBy={groupBy}
              onGroupChange={(g) => {
                setGroupBy(g);
                setCollapsedGroups(new Set());
              }}
              allGroupsCollapsed={allGroupsCollapsed}
              onToggleAllGroups={handleToggleAllGroups}
              shelfMode={lastShelfMode}
              onShelfModeChange={handleSelectView}
              onNewBook={() => {
                setEditingBook(null);
                setFormInitialTab("basico");
                setFormOpen(true);
              }}
              onOpenAiBatch={() => setAiBatchOpen(true)}
              onOpenLists={() => setListsOpen(true)}
              onOpenColumns={() => setColumnsOpen(true)}
              onExportCSV={() => {
                if (exportBooksCSV(books)) notify("success", "CSV exportado");
              }}
              onExportPDF={() => {
                if (!exportCatalogPDF(filteredBooks)) notify("warning", "Nenhum livro para exportar");
              }}
              onExportLivroTombo={() => {
                if (!exportLivroTomboPDF(books)) notify("warning", "Nenhum livro vinculado ao Plano Herança");
              }}
              onShareLibrary={handleShareLibrary}
              onSyncDefaultCSV={() => void handleSyncDefaultCSV()}
              onUploadCSVFile={handleUploadCSV}
              onOpenHerancaImport={() => setHerancaImportOpen(true)}
            />

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
              <SidebarFilters
                allBooks={books}
                filters={sidebarFilters}
                onToggleFilter={handleToggleSidebarFilter}
                onClearAll={() => setSidebarFilters(EMPTY_SIDEBAR)}
              />

              <div className="min-w-0 flex-1 space-y-3">
                {/* Active filter chips */}
                {activeChips.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeChips.map((chip) => (
                      <button
                        key={`${chip.key}_${chip.value}`}
                        type="button"
                        onClick={() => handleToggleSidebarFilter(chip.key, chip.value)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-terracotta)] cursor-pointer"
                      >
                        <span>{chip.value}</span>
                        <X className="h-3 w-3 text-[var(--ink-muted)]" />
                      </button>
                    ))}
                  </div>
                )}

                {loading ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex h-44 animate-pulse overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                      >
                        <div className="w-28 bg-[var(--bg-subtle)]" />
                        <div className="flex-1 space-y-3 p-4">
                          <div className="h-3 w-1/3 rounded bg-[var(--bg-subtle)]" />
                          <div className="h-4 w-3/4 rounded bg-[var(--bg-subtle)]" />
                          <div className="h-3 w-1/2 rounded bg-[var(--bg-subtle)]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : currentView === "cards" ? (
                  <CardsView
                    books={filteredBooks}
                    groupBy={groupBy}
                    collapsedGroups={collapsedGroups}
                    onToggleGroup={(k) =>
                      setCollapsedGroups((prev) => {
                        const next = new Set(prev);
                        if (next.has(k)) next.delete(k);
                        else next.add(k);
                        return next;
                      })
                    }
                    onShowDetails={(b) => setDetailBookId(b.id)}
                    onEditBook={(b) => {
                      setEditingBook(b);
                      setFormInitialTab("basico");
                      setFormOpen(true);
                    }}
                    onDeleteBook={(b) => setDeleteTarget(b)}
                    onOpenJournal={(b) => setJournalBookId(b.id)}
                    onOpenHerancaDica={(b) => setDicaBookId(b.id)}
                  />
                ) : currentView === "covers" ? (
                  <CoversView
                    books={filteredBooks}
                    groupBy={groupBy}
                    collapsedGroups={collapsedGroups}
                    onToggleGroup={(k) =>
                      setCollapsedGroups((prev) => {
                        const next = new Set(prev);
                        if (next.has(k)) next.delete(k);
                        else next.add(k);
                        return next;
                      })
                    }
                    onShowDetails={(b) => setDetailBookId(b.id)}
                  />
                ) : (
                  <TableView
                    books={filteredBooks}
                    visibleCols={visibleCols}
                    onShowDetails={(b) => setDetailBookId(b.id)}
                    onEditBook={(b) => {
                      setEditingBook(b);
                      setFormInitialTab("basico");
                      setFormOpen(true);
                    }}
                    onDeleteBook={(b) => setDeleteTarget(b)}
                    onOpenJournal={(b) => setJournalBookId(b.id)}
                    onOpenHerancaDica={(b) => setDicaBookId(b.id)}
                  />
                )}
              </div>
            </div>
          </div>
        ) : currentView === "stats" ? (
          <StatsView books={filteredBooks} />
        ) : currentView === "insights" ? (
          <InsightsView
            allBooks={books}
            onShowDetails={(b) => setDetailBookId(b.id)}
            onAddWishlistBook={async (rec) => {
              if (!user) {
                notify("warning", "Login necessário", "Conecte-se com sua conta Google para adicionar livros.");
                return false;
              }
              try {
                await saveBookRecord(
                  {
                    title: rec.title,
                    authors: rec.authors,
                    isbn: rec.isbn,
                    pages: String(rec.pages || ""),
                    publisher: rec.publisher,
                    genre: rec.genre,
                    cover_url: rec.cover_url,
                    synopsis: rec.synopsis,
                    aquisicao: "Desejo",
                    status: "Aguardando",
                    raw_data: { Aquisição: "Desejo", Status: "Aguardando", Sinopse: rec.synopsis },
                  },
                  null
                );
                notify("success", `"${rec.title}" adicionado à Lista de Desejos`);
                return true;
              } catch (err) {
                notify("error", "Erro ao adicionar livro", (err as Error).message);
                return false;
              }
            }}
          />
        ) : (
          <HerancaView
            allBooks={books}
            onShowDetails={(b) => setDetailBookId(b.id)}
            onFilterByPhase={(faseId) => {
              setSidebarFilters({ ...EMPTY_SIDEBAR, heranca_fases: [faseId] });
              handleSelectView("cards");
            }}
            onOpenHerancaDica={(b) => setDicaBookId(b.id)}
            onMarkAcquired={(b) => setMarkAcqBookId(b.id)}
            onExportLivroTombo={() => {
              if (!exportLivroTomboPDF(books)) notify("warning", "Nenhum livro vinculado ao Plano Herança");
            }}
            onOpenHerancaImport={() => setHerancaImportOpen(true)}
          />
        )}
      </main>

      {/* Modals */}
      <BookDetailsModal
        book={detailBook}
        onClose={() => setDetailBookId(null)}
        onEdit={(b, tab) => {
          setEditingBook(b);
          setFormInitialTab((tab as typeof formInitialTab) || "basico");
          setFormOpen(true);
        }}
        onDelete={(b) => setDeleteTarget(b)}
        onOpenJournal={(b) => setJournalBookId(b.id)}
        onUpdateBook={updateBookFields}
        onNotify={notify}
      />

      <BookFormModal
        open={formOpen}
        editingBook={editingBook}
        initialTab={formInitialTab}
        scannedIsbn={scannedIsbn}
        onClearScannedIsbn={() => setScannedIsbn(null)}
        allBooks={books}
        dropdownLists={dropdownLists}
        onClose={() => setFormOpen(false)}
        onSave={async (payload, id) => {
          await saveBookRecord(payload, id);
          notify("success", id ? "Obra atualizada no acervo" : "Nova obra cadastrada");
        }}
        onDelete={(b) => setDeleteTarget(b)}
        onCreateDropdownOption={(cat, val) => void saveDropdownOption(cat, val)}
        onOpenBarcodeScanner={() => setScannerOpen(true)}
        onNotify={notify}
      />

      <AiBatchModal
        open={aiBatchOpen}
        onClose={() => setAiBatchOpen(false)}
        allBooks={books}
        filteredBooks={filteredBooks}
        dropdownLists={dropdownLists}
        isSignedIn={Boolean(user)}
        onMergeBook={mergeBookFields}
        onNotify={notify}
      />

      <ReadingJournalModal
        book={journalBook}
        onClose={() => setJournalBookId(null)}
        onUpdateBook={updateBookFields}
        onNotify={notify}
      />

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(isbn) => setScannedIsbn(isbn)}
      />

      <ListsManagerModal
        open={listsOpen}
        onClose={() => setListsOpen(false)}
        dropdownLists={dropdownLists}
        onUpdateCategory={updateDropdownCategory}
        onNotify={notify}
      />

      <ColumnsModal
        open={columnsOpen}
        onClose={() => setColumnsOpen(false)}
        visibleCols={visibleCols}
        onToggleCol={handleToggleCol}
      />

      <HerancaImportModal
        open={herancaImportOpen}
        onClose={() => setHerancaImportOpen(false)}
        allBooks={books}
        isSignedIn={Boolean(user)}
        onNotify={notify}
      />

      <HerancaDicaModal
        book={dicaBook}
        onClose={() => setDicaBookId(null)}
        onEditHeranca={(b) => {
          setEditingBook(b);
          setFormInitialTab("heranca");
          setFormOpen(true);
        }}
      />

      <MarkAcquiredModal
        book={markAcqBook}
        onClose={() => setMarkAcqBookId(null)}
        onConfirm={async (bookId, { preco, anoCompra, motivo }) => {
          const patch: Record<string, unknown> = {
            aquisicao: "Adquirido",
            "raw_data.Aquisição": "Adquirido",
          };
          if (preco.trim()) {
            const parsed = parseFloat(preco.replace("R$", "").replace(/\s/g, "").replace(",", "."));
            if (!Number.isNaN(parsed)) {
              patch.preco = parsed;
              patch["raw_data.Preço Pago"] = parsed;
            }
          }
          if (anoCompra.trim()) {
            const parsedAno = parseInt(anoCompra, 10);
            if (!Number.isNaN(parsedAno)) {
              patch.ano_compra = parsedAno;
              patch["raw_data.Ano de Compra"] = parsedAno;
            }
          }
          if (motivo.trim()) {
            patch.heranca_motivo = motivo.trim();
            patch["raw_data.Por que entrou na herança?"] = motivo.trim();
          }
          try {
            await updateBookFields(bookId, patch);
            notify("success", "Obra marcada como Adquirida no acervo!");
          } catch (err) {
            notify("error", "Erro ao registrar aquisição", (err as Error).message);
          }
        }}
      />

      {/* Delete Confirmation Modal */}
      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
        title="Excluir obra do acervo?"
        subtitle={deleteTarget?.title}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              className="btn-press rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Excluir permanentemente
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--ink-secondary)]">
          Esta ação removerá <strong>{deleteTarget?.title}</strong> permanentemente do Firestore e não poderá ser desfeita.
        </p>
      </ModalShell>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
