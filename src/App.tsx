import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { TopHeader } from "./components/layout/TopHeader";
import { ShelfToolbar } from "./components/layout/ShelfToolbar";
import { SidebarFilters } from "./components/layout/SidebarFilters";
import { CardsView } from "./components/views/CardsView";
import { CoversView } from "./components/views/CoversView";
import { TABLE_COLUMNS, TableView } from "./components/views/TableView";
import { StatsView } from "./components/views/StatsView";
import { TrilhaView } from "./components/views/TrilhaView";
import { HerancaView } from "./components/views/HerancaView";
import { BookDetailsModal } from "./components/modals/BookDetailsModal";
import { BookFormModal } from "./components/modals/BookFormModal";
import { CoverScannerModal } from "./components/modals/CoverScannerModal";
import { AiBatchModal } from "./components/modals/AiBatchModal";
import { DuplicateMergeModal } from "./components/modals/DuplicateMergeModal";
import { PrioritySyncModal } from "./components/modals/PrioritySyncModal";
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
  STANDARD_LITERARY_GENRES,
} from "./lib/bookUtils";
import {
  exportBooksCSV,
  exportCatalogPDF,
  exportLivroTomboPDF,
  syncBooksFromCSVText,
} from "./lib/csvAndPdf";
import { findDuplicatePairs } from "./lib/duplicateDetector";
import type {
  Book,
  CoverScanMode,
  FormatFilter,
  GroupOption,
  QuickStatusFilter,
  ScannedBookDraft,
  SidebarFilterState,
  SortOption,
  ToastAction,
  ViewMode,
} from "./types/book";

const EMPTY_SIDEBAR: SidebarFilterState = {
  status: [],
  aquisicao: [],
  formatos: [],
  anos_compra: [],
  heranca_fases: [],
  heranca_papeis: [],
  paises: [],
  generos: [],
  selos: [],
  autores: [],
};

const FILTER_LABELS: Record<keyof SidebarFilterState, string> = {
  aquisicao: "Acervo",
  status: "Status",
  formatos: "Formato",
  anos_compra: "Compra",
  heranca_fases: "Fase",
  heranca_papeis: "Papel",
  paises: "País",
  generos: "Classificação",
  selos: "Selo",
  autores: "Autor",
};

function formatFriendlyError(err: unknown): { message: string; needsAuth: boolean } {
  const code = String((err as { code?: string })?.code || "").toLowerCase();
  const rawMsg = String((err as Error)?.message || "").toLowerCase();
  if (
    code.includes("permission-denied") ||
    code.includes("unauthenticated") ||
    rawMsg.includes("missing or insufficient permissions")
  ) {
    return {
      message: "Você precisa estar conectado com sua conta Google de administrador para alterar o acervo.",
      needsAuth: true,
    };
  }
  if (code.includes("unavailable") || rawMsg.includes("network") || rawMsg.includes("failed to fetch")) {
    return {
      message: "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.",
      needsAuth: false,
    };
  }
  return {
    message: "Não foi possível concluir a operação agora. Tente novamente em instantes.",
    needsAuth: false,
  };
}

function readInitialUrlState(): {
  view: ViewMode;
  q: string;
  sort: SortOption;
  group: GroupOption;
  filters: SidebarFilterState;
} {
  const params = new URLSearchParams(window.location.search);
  const rawViewParam = params.get("view");
  const normalizedView = rawViewParam === "insights" ? "trilha" : rawViewParam;
  const rawView = normalizedView as ViewMode | null;
  const validViews: ViewMode[] = ["cards", "covers", "table", "stats", "trilha", "heranca"];
  const view: ViewMode = rawView && validViews.includes(rawView) ? rawView : "cards";

  const sort = (params.get("sort") as SortOption | null) || "recentes";
  const group = (params.get("group") as GroupOption | null) || "none";
  const q = params.get("q") || "";

  const filters: SidebarFilterState = { ...EMPTY_SIDEBAR };
  (Object.keys(EMPTY_SIDEBAR) as Array<keyof SidebarFilterState>).forEach((key) => {
    const val = params.get(`f_${key}`);
    if (val) {
      filters[key] = val.split("|").filter(Boolean);
    }
  });

  return { view, q, sort, group, filters };
}

interface PendingCsvSync {
  sourceLabel: string;
  csvText: string;
  estimatedRows: number;
}

export default function App() {
  const {
    user,
    books,
    loading,
    dropdownLists,
    readingTrailConfig,
    saveReadingTrailConfig,
    saveDropdownOption,
    updateDropdownCategory,
    saveBookRecord,
    updateBookFields,
    mergeBookFields,
    deleteBookRecord,
  } = useLibraryData();

  const { toasts, pushToast, dismissToast } = useToasts();
  const notify = useCallback(
    (
      type: "success" | "error" | "info" | "warning",
      title: string,
      description?: string,
      action?: ToastAction
    ) => {
      pushToast({ type, title, description, action });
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

  // Initial URL-restored View & Unified Filter State
  const initialUrl = useMemo(() => readInitialUrlState(), []);
  const [currentView, setCurrentView] = useState<ViewMode>(initialUrl.view);
  const [lastShelfMode, setLastShelfMode] = useState<"cards" | "covers" | "table">(
    initialUrl.view === "covers" || initialUrl.view === "table" ? initialUrl.view : "cards"
  );
  const [searchQuery, setSearchQuery] = useState(initialUrl.q);
  const [sortBy, setSortBy] = useState<SortOption>(initialUrl.sort);
  const [groupBy, setGroupBy] = useState<GroupOption>(initialUrl.group);
  const [sidebarFilters, setSidebarFilters] = useState<SidebarFilterState>(initialUrl.filters);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const handleToggleFilters = useCallback(() => {
    if (window.innerWidth >= 1024) {
      setDesktopFiltersOpen((v) => !v);
    } else {
      setMobileFiltersOpen((v) => !v);
    }
  }, []);

  const searchInputRef = useRef<HTMLInputElement>(null);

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
  const [pendingCsvSync, setPendingCsvSync] = useState<PendingCsvSync | null>(null);
  const [csvSyncing, setCsvSyncing] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [formInitialTab, setFormInitialTab] = useState<
    "basico" | "editoracao" | "classificacao" | "trilha" | "heranca" | "avaliacao"
  >("basico");
  const [scannedIsbn, setScannedIsbn] = useState<string | null>(null);
  const [scannedCoverDraft, setScannedCoverDraft] = useState<ScannedBookDraft | null>(null);

  const [aiBatchOpen, setAiBatchOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [coverScannerOpen, setCoverScannerOpen] = useState(false);
  const [coverScannerMode, setCoverScannerMode] = useState<CoverScanMode>("auto");
  const [listsOpen, setListsOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [herancaImportOpen, setHerancaImportOpen] = useState(false);
  const [prioritySyncOpen, setPrioritySyncOpen] = useState(false);
  const [duplicateMergeOpen, setDuplicateMergeOpen] = useState(false);

  const safeDuplicateCount = useMemo(
    () => findDuplicatePairs(books).filter((p) => p.kind === "safe").length,
    [books]
  );

  const currentlyReadingBooks = useMemo(
    () => books.filter((b) => b.status === "Lendo"),
    [books]
  );

  // Persist shelf view & active filters in URL query string
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (currentView !== "cards") params.set("view", currentView);
    else params.delete("view");

    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    else params.delete("q");

    if (sortBy !== "recentes") params.set("sort", sortBy);
    else params.delete("sort");

    if (groupBy !== "none") params.set("group", groupBy);
    else params.delete("group");

    (Object.keys(EMPTY_SIDEBAR) as Array<keyof SidebarFilterState>).forEach((key) => {
      if (sidebarFilters[key].length > 0) params.set(`f_${key}`, sidebarFilters[key].join("|"));
      else params.delete(`f_${key}`);
    });

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }, [currentView, searchQuery, sortBy, groupBy, sidebarFilters]);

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

  const handleLogin = useCallback(async () => {
    try {
      await loginWithGoogle();
      notify("success", "Conectado com sucesso");
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "auth/popup-closed-by-user") return;
      notify("error", "Erro ao entrar com Google", formatFriendlyError(err).message);
    }
  }, [notify]);

  const handleLogout = useCallback(async () => {
    await logoutFromGoogle();
    notify("info", "Sessão encerrada");
  }, [notify]);

  const requireAuth = useCallback(
    (actionLabel: string): boolean => {
      if (user) return true;
      notify(
        "warning",
        "Login necessário",
        `Entre com sua conta Google de administrador para ${actionLabel}.`,
        { label: "Entrar com Google", onClick: () => void handleLogin() }
      );
      return false;
    },
    [user, notify, handleLogin]
  );

  // Global keyboard shortcuts: `/` focuses search, `n` opens Novo Livro (when signed in)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "/" && !isEditable) {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
      } else if (e.key.toLowerCase() === "n" && !isEditable && user) {
        const anyModalOpen =
          Boolean(detailBookId) ||
          Boolean(journalBookId) ||
          Boolean(dicaBookId) ||
          Boolean(markAcqBookId) ||
          Boolean(deleteTarget) ||
          Boolean(pendingCsvSync) ||
          formOpen ||
          aiBatchOpen ||
          scannerOpen ||
          coverScannerOpen ||
          listsOpen ||
          columnsOpen ||
          herancaImportOpen ||
          prioritySyncOpen ||
          duplicateMergeOpen;
        if (!anyModalOpen) {
          e.preventDefault();
          setEditingBook(null);
          setFormInitialTab("basico");
          setFormOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    user,
    detailBookId,
    journalBookId,
    dicaBookId,
    markAcqBookId,
    deleteTarget,
    pendingCsvSync,
    formOpen,
    aiBatchOpen,
    scannerOpen,
    coverScannerOpen,
    listsOpen,
    columnsOpen,
    herancaImportOpen,
    prioritySyncOpen,
    duplicateMergeOpen,
  ]);

  // Derived unified QuickStatus & FormatFilter from sidebarFilters (single source of truth)
  const quickStatus: QuickStatusFilter = useMemo(() => {
    const aq = sidebarFilters.aquisicao;
    const st = sidebarFilters.status;
    if (aq.length === 1 && st.length === 0) {
      if (aq[0] === "Adquirido") return "adquirido";
      if (aq[0] === "Desejo") return "desejo";
    }
    if (st.length === 1 && aq.length === 0) {
      if (st[0] === "Lendo") return "lendo";
      if (st[0] === "Lido") return "lido";
    }
    return "all";
  }, [sidebarFilters.aquisicao, sidebarFilters.status]);

  const handleQuickStatusChange = (next: QuickStatusFilter) => {
    setSidebarFilters((prev) => {
      if (next === "all") return { ...prev, aquisicao: [], status: [] };
      if (next === "adquirido") return { ...prev, aquisicao: ["Adquirido"], status: [] };
      if (next === "desejo") return { ...prev, aquisicao: ["Desejo"], status: [] };
      if (next === "lendo") return { ...prev, aquisicao: [], status: ["Lendo"] };
      return { ...prev, aquisicao: [], status: ["Lido"] };
    });
  };

  const formatFilter: FormatFilter = useMemo(() => {
    if (sidebarFilters.formatos.length === 1) {
      const f = sidebarFilters.formatos[0];
      if (f === "Brochura" || f === "Capa Dura" || f === "E-book") return f;
    }
    return "all";
  }, [sidebarFilters.formatos]);

  const handleFormatFilterChange = (next: FormatFilter) => {
    setSidebarFilters((prev) => ({
      ...prev,
      formatos: next === "all" ? [] : [next],
    }));
  };

  const handleCloseScanner = useCallback(() => setScannerOpen(false), []);
  const handleDetectedIsbn = useCallback((isbn: string) => setScannedIsbn(isbn), []);

  const handleClearAllFilters = useCallback(() => {
    setSidebarFilters(EMPTY_SIDEBAR);
    setSearchQuery("");
  }, []);

  const booksById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const detailBook = detailBookId ? booksById.get(detailBookId) ?? null : null;
  const journalBook = journalBookId ? booksById.get(journalBookId) ?? null : null;
  const dicaBook = dicaBookId ? booksById.get(dicaBookId) ?? null : null;
  const markAcqBook = markAcqBookId ? booksById.get(markAcqBookId) ?? null : null;

  // Filtered & sorted books (unified single filter pipeline)
  const filteredBooks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = books.filter((b) => {
      if (sidebarFilters.status.length > 0 && !sidebarFilters.status.includes(b.status)) {
        return false;
      }
      if (sidebarFilters.aquisicao.length > 0) {
        const aq = b.aquisicao || "";
        const matched =
          sidebarFilters.aquisicao.includes(aq) ||
          (sidebarFilters.aquisicao.includes("Não informado") && !aq) ||
          (sidebarFilters.aquisicao.includes("Adquirido") && !aq && b.status === "Lido") ||
          (sidebarFilters.aquisicao.includes("Desejo") && b.status === "Wishlist");
        if (!matched) return false;
      }
      if (sidebarFilters.formatos.length > 0) {
        const fmt = (b.formato || "").trim();
        const matched =
          sidebarFilters.formatos.some((sel) =>
            sel === "Não informado"
              ? !fmt
              : fmt.toLowerCase() === sel.toLowerCase() || fmt.toLowerCase().includes(sel.toLowerCase())
          );
        if (!matched) return false;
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

    if (groupBy !== "none" && currentView !== "table") {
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
  }, [books, sidebarFilters, searchQuery, sortBy, groupBy, currentView]);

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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!requireAuth("excluir obras")) return;
    try {
      await deleteBookRecord(deleteTarget.id);
      if (detailBookId === deleteTarget.id) setDetailBookId(null);
      if (editingBook?.id === deleteTarget.id) setFormOpen(false);
      notify("info", `Livro "${deleteTarget.title}" excluído do acervo.`);
      setDeleteTarget(null);
    } catch (err) {
      const friendly = formatFriendlyError(err);
      notify(
        "error",
        "Não foi possível excluir a obra",
        friendly.message,
        friendly.needsAuth ? { label: "Entrar com Google", onClick: () => void handleLogin() } : undefined
      );
    }
  };

  const handleSyncDefaultCSV = async () => {
    if (!requireAuth("sincronizar a base CSV")) return;
    try {
      const resp = await fetch("/static/minha_biblioteca_atualizada.csv");
      if (!resp.ok) throw new Error("Arquivo CSV não encontrado no servidor.");
      const text = await resp.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      setPendingCsvSync({
        sourceLabel: "Base CSV padrão do servidor (minha_biblioteca_atualizada.csv)",
        csvText: text,
        estimatedRows: Math.max(0, lines.length - 1),
      });
    } catch (err) {
      notify("error", "Erro ao carregar base CSV", formatFriendlyError(err).message);
    }
  };

  const handleUploadCSV = (file: File) => {
    if (!requireAuth("importar um arquivo CSV")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = String(e.target?.result || "");
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      setPendingCsvSync({
        sourceLabel: `Arquivo local: ${file.name}`,
        csvText: text,
        estimatedRows: Math.max(0, lines.length - 1),
      });
    };
    reader.readAsText(file);
  };

  const handleConfirmCsvSync = async () => {
    if (!pendingCsvSync) return;
    if (!requireAuth("atualizar o acervo via CSV")) return;
    setCsvSyncing(true);
    try {
      const count = await syncBooksFromCSVText(pendingCsvSync.csvText, books);
      notify("success", "Sincronização concluída", `${count} obras atualizadas na sua biblioteca.`);
      setPendingCsvSync(null);
    } catch (err) {
      const friendly = formatFriendlyError(err);
      notify(
        "error",
        "Erro na sincronização CSV",
        friendly.message,
        friendly.needsAuth ? { label: "Entrar com Google", onClick: () => void handleLogin() } : undefined
      );
    } finally {
      setCsvSyncing(false);
    }
  };

  const handleShareLibrary = () => {
    const url = window.location.href;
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
    const chips: Array<{
      id: string;
      label: string;
      onRemove: () => void;
    }> = [];
    if (searchQuery.trim()) {
      chips.push({
        id: "search",
        label: `Busca: "${searchQuery.trim()}"`,
        onRemove: () => setSearchQuery(""),
      });
    }
    (Object.keys(sidebarFilters) as Array<keyof SidebarFilterState>).forEach((k) => {
      sidebarFilters[k].forEach((val) =>
        chips.push({
          id: `${k}_${val}`,
          label: `${FILTER_LABELS[k]}: ${val}`,
          onRemove: () => handleToggleSidebarFilter(k, val),
        })
      );
    });
    return chips;
  }, [sidebarFilters, searchQuery]);

  const isShelfView = currentView === "cards" || currentView === "covers" || currentView === "table";

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <TopHeader
        currentView={currentView}
        onSelectSection={(v) => handleSelectView(v === "cards" ? lastShelfMode : v)}
        totalCount={books.length}
        filteredCount={filteredBooks.length}
        loading={loading}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        user={user}
        onLogin={() => void handleLogin()}
        onLogout={() => void handleLogout()}
      />

      <main className="mx-auto max-w-[1760px] px-3 py-4 pb-20 sm:px-6 sm:py-5 md:pb-8">
        {isShelfView ? (
          <div className="space-y-4">
            <ShelfToolbar
              quickStatus={quickStatus}
              onQuickStatusChange={handleQuickStatusChange}
              formatFilter={formatFilter}
              onFormatFilterChange={handleFormatFilterChange}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchInputRef={searchInputRef}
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
              isSignedIn={Boolean(user)}
              onLogin={() => void handleLogin()}
              filtersOpen={desktopFiltersOpen || mobileFiltersOpen}
              activeFilterCount={activeChips.length}
              filteredCount={filteredBooks.length}
              totalCount={books.length}
              loading={loading}
              onToggleFilters={handleToggleFilters}
              onNewBook={() => {
                if (!requireAuth("cadastrar novas obras")) return;
                setEditingBook(null);
                setFormInitialTab("basico");
                setFormOpen(true);
              }}
              onOpenCoverScanner={() => {
                if (!requireAuth("escanear capas para cadastrar obras")) return;
                setCoverScannerMode("auto");
                setCoverScannerOpen(true);
              }}
              onOpenAiBatch={() => {
                if (!requireAuth("enriquecer o acervo com IA")) return;
                setAiBatchOpen(true);
              }}
              onOpenLists={() => {
                if (!requireAuth("gerenciar listas de opções")) return;
                setListsOpen(true);
              }}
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
              onOpenHerancaImport={() => {
                if (!requireAuth("importar o Plano Herança")) return;
                setHerancaImportOpen(true);
              }}
              onOpenPrioritySync={() => {
                setPrioritySyncOpen(true);
              }}
              onOpenDuplicateMerge={() => {
                setDuplicateMergeOpen(true);
              }}
              safeDuplicateCount={safeDuplicateCount}
            />

            <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
              <SidebarFilters
                allBooks={books}
                filters={sidebarFilters}
                totalActiveCount={activeChips.length}
                desktopOpen={desktopFiltersOpen}
                onCloseDesktop={() => setDesktopFiltersOpen(false)}
                mobileOpen={mobileFiltersOpen}
                onCloseMobile={() => setMobileFiltersOpen(false)}
                onToggleFilter={handleToggleSidebarFilter}
                onClearAll={handleClearAllFilters}
              />

              <div className="min-w-0 flex-1 space-y-3">
                {/* Unified Active Filter Chips */}
                {activeChips.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5" aria-label="Filtros ativos">
                    {activeChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={chip.onRemove}
                        aria-label={`Remover filtro ${chip.label}`}
                        className="chip-enter btn-press inline-flex items-center gap-1 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-terracotta)] cursor-pointer"
                      >
                        <span>{chip.label}</span>
                        <X className="h-3 w-3 text-[var(--ink-muted)]" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleClearAllFilters}
                      className="chip-enter btn-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-soft)] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Limpar todos</span>
                    </button>
                  </div>
                )}

                {loading ? (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex h-[154px] animate-pulse overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
                      >
                        <div className="flex w-[104px] shrink-0 items-center justify-center bg-[var(--bg-cover-stage)] p-2.5">
                          <div className="aspect-[2/3] w-full rounded-[6px] bg-[var(--bg-subtle)]" />
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-3.5">
                          <div className="space-y-2">
                            <div className="h-4 w-4/5 rounded bg-[var(--bg-subtle)]" />
                            <div className="h-3 w-1/2 rounded bg-[var(--bg-subtle)]" />
                            <div className="h-2.5 w-1/3 rounded bg-[var(--bg-subtle)]" />
                          </div>
                          <div className="space-y-1.5">
                            <div className="h-2.5 w-full rounded bg-[var(--bg-subtle)]" />
                            <div className="h-2.5 w-2/3 rounded bg-[var(--bg-subtle)]" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : currentView === "cards" ? (
                  <CardsView
                    books={filteredBooks}
                    currentlyReadingBooks={currentlyReadingBooks}
                    groupBy={groupBy}
                    collapsedGroups={collapsedGroups}
                    sidebarOpen={desktopFiltersOpen}
                    isSignedIn={Boolean(user)}
                    hasActiveFilters={activeChips.length > 0}
                    isSearching={Boolean(searchQuery.trim())}
                    onClearFilters={handleClearAllFilters}
                    onFilterReading={() => handleQuickStatusChange("lendo")}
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
                      if (!requireAuth("editar obras")) return;
                      setEditingBook(b);
                      setFormInitialTab("basico");
                      setFormOpen(true);
                    }}
                    onDeleteBook={(b) => {
                      if (!requireAuth("excluir obras")) return;
                      setDeleteTarget(b);
                    }}
                    onOpenJournal={(b) => {
                      if (!requireAuth("registrar no Diário de Leitura")) return;
                      setJournalBookId(b.id);
                    }}
                    onOpenHerancaDica={(b) => setDicaBookId(b.id)}
                  />
                ) : currentView === "covers" ? (
                  <CoversView
                    books={filteredBooks}
                    groupBy={groupBy}
                    collapsedGroups={collapsedGroups}
                    sidebarOpen={desktopFiltersOpen}
                    hasActiveFilters={activeChips.length > 0}
                    onClearFilters={handleClearAllFilters}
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
                    isSignedIn={Boolean(user)}
                    hasActiveFilters={activeChips.length > 0}
                    onClearFilters={handleClearAllFilters}
                    onShowDetails={(b) => setDetailBookId(b.id)}
                    onEditBook={(b) => {
                      if (!requireAuth("editar obras")) return;
                      setEditingBook(b);
                      setFormInitialTab("basico");
                      setFormOpen(true);
                    }}
                    onDeleteBook={(b) => {
                      if (!requireAuth("excluir obras")) return;
                      setDeleteTarget(b);
                    }}
                    onOpenJournal={(b) => {
                      if (!requireAuth("registrar no Diário de Leitura")) return;
                      setJournalBookId(b.id);
                    }}
                    onOpenHerancaDica={(b) => setDicaBookId(b.id)}
                  />
                )}
              </div>
            </div>
          </div>
        ) : currentView === "stats" ? (
          <StatsView books={filteredBooks} />
        ) : currentView === "trilha" ? (
          <TrilhaView
            allBooks={books}
            isSignedIn={Boolean(user)}
            trailConfig={readingTrailConfig}
            onSaveTrailConfig={saveReadingTrailConfig}
            onShowDetails={(b) => setDetailBookId(b.id)}
            onEditBookTrail={(b) => {
              if (!requireAuth("ajustar a pontuação na Trilha de Leitura")) return;
              setEditingBook(b);
              setFormInitialTab("trilha");
              setFormOpen(true);
            }}
            onOpenJournal={(b) => {
              if (!requireAuth("registrar no Diário de Leitura")) return;
              setJournalBookId(b.id);
            }}
            onUpdateBook={updateBookFields}
            onMergeBook={mergeBookFields}
            onNotify={notify}
            onAddWishlistBook={async (rec) => {
              if (!requireAuth("adicionar livros à Lista de Desejos")) return false;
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
                const friendly = formatFriendlyError(err);
                notify("error", "Erro ao adicionar livro", friendly.message);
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
            onMarkAcquired={(b) => {
              if (!requireAuth("registrar aquisição")) return;
              setMarkAcqBookId(b.id);
            }}
            onExportLivroTombo={() => {
              if (!exportLivroTomboPDF(books)) notify("warning", "Nenhum livro vinculado ao Plano Herança");
            }}
            onOpenHerancaImport={() => {
              if (!requireAuth("importar o Plano Herança")) return;
              setHerancaImportOpen(true);
            }}
            onOpenPrioritySync={() => {
              setPrioritySyncOpen(true);
            }}
          />
        )}
      </main>

      {/* Modals */}
      <BookDetailsModal
        book={detailBook}
        onClose={() => setDetailBookId(null)}
        onEdit={(b, tab) => {
          if (!requireAuth("editar obras")) return;
          setEditingBook(b);
          setFormInitialTab((tab as typeof formInitialTab) || "basico");
          setFormOpen(true);
        }}
        onDelete={(b) => {
          if (!requireAuth("excluir obras")) return;
          setDeleteTarget(b);
        }}
        onOpenJournal={(b) => {
          if (!requireAuth("registrar no Diário de Leitura")) return;
          setJournalBookId(b.id);
        }}
        onUpdateBook={updateBookFields}
        onNotify={notify}
      />

      <BookFormModal
        open={formOpen}
        editingBook={editingBook}
        initialTab={formInitialTab}
        scannedIsbn={scannedIsbn}
        onClearScannedIsbn={() => setScannedIsbn(null)}
        scannedDraft={scannedCoverDraft}
        onClearScannedDraft={() => setScannedCoverDraft(null)}
        allBooks={books}
        dropdownLists={dropdownLists}
        onClose={() => setFormOpen(false)}
        onSave={async (payload, id) => {
          if (!requireAuth("salvar alterações na biblioteca")) return;
          try {
            await saveBookRecord(payload, id);
            notify("success", id ? "Obra atualizada no acervo" : "Nova obra cadastrada");
          } catch (err) {
            const friendly = formatFriendlyError(err);
            notify(
              "error",
              "Erro ao salvar obra",
              friendly.message,
              friendly.needsAuth ? { label: "Entrar com Google", onClick: () => void handleLogin() } : undefined
            );
            throw err;
          }
        }}
        onDelete={(b) => {
          if (!requireAuth("excluir obras")) return;
          setDeleteTarget(b);
        }}
        onCreateDropdownOption={(cat, val) => void saveDropdownOption(cat, val)}
        onOpenBarcodeScanner={() => setScannerOpen(true)}
        onOpenCoverScanner={() => {
          setCoverScannerMode("single");
          setCoverScannerOpen(true);
        }}
        onNotify={notify}
      />

      <CoverScannerModal
        open={coverScannerOpen}
        initialMode={coverScannerMode}
        allBooks={books}
        allowedGenres={[...new Set([...STANDARD_LITERARY_GENRES, ...(dropdownLists.generos_literarios || [])])]}
        onClose={() => setCoverScannerOpen(false)}
        onReviewInForm={(draft) => {
          setCoverScannerOpen(false);
          setEditingBook(null);
          setFormInitialTab("basico");
          setScannedCoverDraft(draft);
          setFormOpen(true);
        }}
        onSaveBooks={async (entries) => {
          if (!requireAuth("cadastrar obras pela capa")) return;
          let createdCount = 0;
          let updatedCount = 0;

          for (const { draft, targetExistingBookId, aquisicao } of entries) {
            const raw_data: Record<string, unknown> = {
              Tradutor: draft.tradutor,
              País: draft.pais,
              "País de publicação da obra original": draft.pais,
              "Ano de Publicação": draft.ano_pub,
              Selo: draft.selo,
              "Grupo editorial": draft.grupo,
              Coleção: draft.colecao,
              Formato: draft.formato,
              Aquisição: aquisicao,
              "Gênero do autor": draft.genero_autor,
              Sinopse: draft.synopsis,
              "Classificação literária": draft.genre,
              "Categoria literária": draft.genre,
              Gênero: draft.genre,
            };

            if (targetExistingBookId) {
              const existing = booksById.get(targetExistingBookId);
              const mergedPatch: Record<string, unknown> = {
                aquisicao,
                "raw_data.Aquisição": aquisicao,
              };
              if (draft.isbn && !existing?.isbn) mergedPatch.isbn = draft.isbn;
              if (draft.cover_url && !existing?.cover_url) mergedPatch.cover_url = draft.cover_url;
              if (draft.pages && !existing?.pages) mergedPatch.pages = draft.pages;
              if (draft.selo && !existing?.selo) mergedPatch["raw_data.Selo"] = draft.selo;
              if (draft.grupo && !existing?.grupo) {
                mergedPatch["raw_data.Grupo editorial"] = draft.grupo;
                mergedPatch.publisher = draft.grupo;
              }
              if (draft.formato && !existing?.formato) mergedPatch["raw_data.Formato"] = draft.formato;
              if (draft.tradutor && !existing?.tradutor) mergedPatch["raw_data.Tradutor"] = draft.tradutor;
              if (draft.pais && !existing?.pais) {
                mergedPatch.pais = draft.pais;
                mergedPatch["raw_data.País"] = draft.pais;
              }
              if (draft.genre && !existing?.genre) {
                mergedPatch.genre = draft.genre;
                mergedPatch["raw_data.Classificação literária"] = draft.genre;
              }
              if (draft.synopsis && !existing?.synopsis) {
                mergedPatch.synopsis = draft.synopsis;
                mergedPatch["raw_data.Sinopse"] = draft.synopsis;
              }
              if (draft.ano_pub && !existing?.ano_pub) {
                mergedPatch["raw_data.Ano de Publicação"] = draft.ano_pub;
              }
              await mergeBookFields(targetExistingBookId, mergedPatch);
              updatedCount++;
            } else {
              const payload: Record<string, unknown> = {
                title: draft.title,
                isbn: draft.isbn,
                pais: draft.pais,
                authors: draft.authors,
                genre: draft.genre,
                publisher: draft.grupo || draft.selo,
                colecao: draft.colecao,
                pages: draft.pages,
                cover_url: draft.cover_url,
                status: "Aguardando",
                aquisicao,
                synopsis: draft.synopsis,
                raw_data: {
                  ...raw_data,
                  Status: "Aguardando",
                },
              };
              await saveBookRecord(payload, null);
              createdCount++;
            }
          }

          const parts: string[] = [];
          if (createdCount > 0) parts.push(`${createdCount} nova${createdCount === 1 ? "" : "s"}`);
          if (updatedCount > 0) parts.push(`${updatedCount} atualizada${updatedCount === 1 ? "" : "s"} sem duplicar`);
          notify("success", "Acervo atualizado via leitura de capa", parts.join(" · "));
        }}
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
        onClose={handleCloseScanner}
        onDetected={handleDetectedIsbn}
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

      <PrioritySyncModal
        open={prioritySyncOpen}
        onClose={() => setPrioritySyncOpen(false)}
        allBooks={books}
        isSignedIn={Boolean(user)}
        onNotify={notify}
      />

      <DuplicateMergeModal
        open={duplicateMergeOpen}
        onClose={() => setDuplicateMergeOpen(false)}
        allBooks={books}
        isSignedIn={Boolean(user)}
        onNotify={notify}
      />

      <HerancaDicaModal
        book={dicaBook}
        onClose={() => setDicaBookId(null)}
        onEditHeranca={(b) => {
          if (!requireAuth("editar dados da Herança")) return;
          setEditingBook(b);
          setFormInitialTab("heranca");
          setFormOpen(true);
        }}
      />

      <MarkAcquiredModal
        book={markAcqBook}
        onClose={() => setMarkAcqBookId(null)}
        onConfirm={async (bookId, { preco, anoCompra, motivo }) => {
          if (!requireAuth("registrar aquisição")) return;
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
            const friendly = formatFriendlyError(err);
            notify(
              "error",
              "Erro ao registrar aquisição",
              friendly.message,
              friendly.needsAuth ? { label: "Entrar com Google", onClick: () => void handleLogin() } : undefined
            );
          }
        }}
      />

      {/* CSV Sync Confirmation Modal */}
      <ModalShell
        open={Boolean(pendingCsvSync)}
        onClose={() => {
          if (!csvSyncing) setPendingCsvSync(null);
        }}
        maxWidthClass="max-w-md"
        title="Confirmar sincronização CSV?"
        subtitle={pendingCsvSync?.sourceLabel}
        footer={
          <>
            <button
              type="button"
              disabled={csvSyncing}
              onClick={() => setPendingCsvSync(null)}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={csvSyncing}
              onClick={() => void handleConfirmCsvSync()}
              className="btn-press rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
            >
              {csvSyncing ? "Sincronizando..." : "Confirmar e atualizar"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--ink-secondary)]">
          Foram detectadas aproximadamente{" "}
          <strong className="tabular-nums">{pendingCsvSync?.estimatedRows ?? 0}</strong> linhas no
          arquivo. Os registros correspondentes na sua biblioteca serão atualizados com os dados do
          CSV.
        </p>
      </ModalShell>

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
          Esta ação removerá <strong>{deleteTarget?.title}</strong> permanentemente da sua
          biblioteca e não poderá ser desfeita.
        </p>
      </ModalShell>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
