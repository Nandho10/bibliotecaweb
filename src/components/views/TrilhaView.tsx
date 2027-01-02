import { useMemo, useState } from "react";
import confetti from "canvas-confetti";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookmarkPlus,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Gauge,
  History,
  Lock,
  RefreshCw,
  Repeat2,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  User,
  Users,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { BookCover } from "../ui/BookCover";
import { ModalShell } from "../ui/ModalShell";
import { SlidingTabs } from "../ui/SlidingTabs";
import { TrailScoringModal } from "../modals/TrailScoringModal";
import { ReaderProfileModal } from "../modals/ReaderProfileModal";
import { getNotaWeight, parsePageNumber } from "../../lib/bookUtils";
import { isBookAcquired } from "../../lib/duplicateDetector";
import {
  addDaysToISODate,
  buildStageBooks,
  calculateBookDays,
  computeBookDifficulty,
  evaluateMaturityAlerts,
  evaluateStageAdjustment,
  filterLibraryForTrail,
  formatDateBR,
  getBookStateForProfile,
  getLevelMeta,
  getTodayISO,
  projectFutureStages,
  TRAIL_LEVELS,
} from "../../lib/readingTrailEngine";
import type {
  Book,
  ProfileBookStatus,
  ReaderProfile,
  ReadingTrailConfig,
  StageBookRole,
  TrailStage,
} from "../../types/book";

export interface RadarRecommendation {
  title: string;
  authors: string;
  isbn: string;
  pages: string | number;
  publisher: string;
  genre: string;
  cover_url: string;
  synopsis: string;
  publishedDate: string;
  amazonUrl: string;
}

type TrilhaSubTab = "etapa" | "owned" | "wishlist" | "extras" | "dna" | "radar";

interface TrilhaViewProps {
  allBooks: Book[];
  isSignedIn: boolean;
  trailConfig: ReadingTrailConfig;
  onSaveTrailConfig: (next: ReadingTrailConfig) => Promise<void>;
  onShowDetails: (book: Book) => void;
  onEditBookTrail: (book: Book) => void;
  onOpenJournal: (book: Book) => void;
  onUpdateBook: (bookId: string, patch: Record<string, unknown>) => Promise<void>;
  onMergeBook: (bookId: string, patch: Record<string, unknown>) => Promise<void>;
  onAddWishlistBook: (rec: RadarRecommendation) => Promise<boolean>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

const ROLE_META: Record<StageBookRole, { label: string; className: string }> = {
  respiro: {
    label: "Respiro",
    className: "border-[#2a8a78]/35 bg-[#2a8a78]/12 text-[#1d6e5f] dark:text-[#6fd1be]",
  },
  atual: {
    label: "Nível atual",
    className: "border-[var(--accent-pine)]/35 bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]",
  },
  desafio: {
    label: "Desafio",
    className: "border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]",
  },
  curado: {
    label: "Planilha",
    className: "border-[var(--accent-slate)]/35 bg-[var(--bg-subtle)] text-[var(--accent-slate)]",
  },
};

export function TrilhaView({
  allBooks,
  isSignedIn,
  trailConfig,
  onSaveTrailConfig,
  onShowDetails,
  onEditBookTrail,
  onOpenJournal,
  onUpdateBook,
  onMergeBook,
  onAddWishlistBook,
  onNotify,
}: TrilhaViewProps) {
  const [subTab, setSubTab] = useState<TrilhaSubTab>("etapa");
  const [scoringModalOpen, setScoringModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [swapSlotIdx, setSwapSlotIdx] = useState<number | null>(null);
  const [swapSearch, setSwapSearch] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [listLevelFilter, setListLevelFilter] = useState<number | "all">("all");
  const [extrasFilter, setExtrasFilter] = useState<"all" | "infantil" | "consulta">("all");
  const [showHistory, setShowHistory] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);

  // Radar state (preserved from InsightsView)
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarAuthor, setRadarAuthor] = useState("");
  const [radarBooks, setRadarBooks] = useState<RadarRecommendation[]>([]);
  const [radarAdded, setRadarAdded] = useState<Set<string>>(new Set());

  const activeProfile: ReaderProfile = useMemo(() => {
    return (
      trailConfig.profiles.find((p) => p.id === trailConfig.activeProfileId) ||
      trailConfig.profiles[0]
    );
  }, [trailConfig]);

  const booksById = useMemo(() => new Map(allBooks.map((b) => [b.id, b])), [allBooks]);

  const updateActiveProfile = async (updater: (p: ReaderProfile) => ReaderProfile) => {
    const nextProfiles = trailConfig.profiles.map((p) =>
      p.id === activeProfile.id ? updater(p) : p
    );
    await onSaveTrailConfig({
      ...trailConfig,
      profiles: nextProfiles,
    });
  };

  // Step 1: Filtered & deduplicated pool for the active profile
  const pool = useMemo(
    () => filterLibraryForTrail(allBooks, activeProfile),
    [allBooks, activeProfile]
  );

  // Active stage scheduled rows (Days + Previsão de término calculated live from B1 & E1!)
  const activeStageInfo = useMemo(() => {
    const stage = activeProfile.activeStage;
    if (!stage) return null;

    const startDateISO = activeProfile.dataInicio || stage.startedAt || getTodayISO();
    let cumDays = 0;
    const rows = stage.books
      .map((item, idx) => {
        const book = booksById.get(item.bookId);
        if (!book) return null;
        const { days, pagesUsed, estimated } = calculateBookDays(book, activeProfile.paginasPorDia);
        cumDays += days;
        const finishDate = addDaysToISODate(startDateISO, cumDays - 1);
        const state = getBookStateForProfile(book, activeProfile);
        const difficulty = computeBookDifficulty(book);
        const alerts = evaluateMaturityAlerts(book, activeProfile);
        return {
          idx,
          item,
          book,
          days,
          pagesUsed,
          pagesEstimated: estimated,
          cumulativeDays: cumDays,
          finishDateBR: formatDateBR(finishDate),
          state,
          difficulty,
          alerts,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const adjustment = evaluateStageAdjustment(stage, booksById, activeProfile);
    return {
      stage,
      rows,
      totalDays: cumDays,
      endDateBR: rows.length > 0 ? rows[rows.length - 1].finishDateBR : "",
      adjustment,
    };
  }, [activeProfile, booksById]);

  const activeStageIds = useMemo(
    () => new Set((activeProfile.activeStage?.books || []).map((b) => b.bookId)),
    [activeProfile.activeStage]
  );

  // Future projections: "Já temos" -> "Lista de desejos" (carrying cumulative dates forward!)
  const ownedProjection = useMemo(() => {
    const startStageNum = (activeProfile.activeStage?.stageNumber || activeProfile.completedStages.length) + 1;
    const startLevel = activeStageInfo?.adjustment.nextLevel ?? activeProfile.nivelAtual;
    const startDays = activeStageInfo?.totalDays || 0;
    const startOrder = (activeStageInfo?.rows.length || 0) + 1;
    return projectFutureStages({
      pool: pool.eligibleOwned,
      allBooks,
      profile: activeProfile,
      startingStageNumber: startStageNum,
      startingLevel: startLevel,
      startDateISO: activeProfile.dataInicio || getTodayISO(),
      initialCumulativeDays: startDays,
      initialOrder: startOrder,
      excludeBookIds: activeStageIds,
      maxStages: 35,
    });
  }, [pool.eligibleOwned, allBooks, activeProfile, activeStageInfo, activeStageIds]);

  const wishlistProjection = useMemo(() => {
    const startStageNum =
      (activeProfile.activeStage?.stageNumber || activeProfile.completedStages.length) +
      1 +
      ownedProjection.stages.length;
    const exclude = new Set<string>([
      ...activeStageIds,
      ...pool.eligibleOwned.map((b) => b.id),
    ]);
    return projectFutureStages({
      pool: pool.eligibleWishlist,
      allBooks,
      profile: activeProfile,
      startingStageNumber: startStageNum,
      startingLevel: activeProfile.nivelAtual,
      startDateISO: activeProfile.dataInicio || getTodayISO(),
      initialCumulativeDays: ownedProjection.endCumulativeDays,
      initialOrder: ownedProjection.endOrder,
      excludeBookIds: exclude,
      maxStages: 40,
    });
  }, [pool.eligibleWishlist, pool.eligibleOwned, allBooks, activeProfile, activeStageIds, ownedProjection]);

  const scoredOwnedCount = useMemo(
    () => pool.eligibleOwned.filter((b) => computeBookDifficulty(b).isScored).length,
    [pool.eligibleOwned]
  );

  // Actions: Build / Rebuild / Complete Stage
  const handleGenerateStage = async (mode: "new" | "reroll") => {
    const candidatePool = activeProfile.onlyOwnedInStage
      ? pool.eligibleOwned.length > 0
        ? pool.eligibleOwned
        : [...pool.eligibleOwned, ...pool.eligibleWishlist]
      : [...pool.eligibleOwned, ...pool.eligibleWishlist];

    const stageBooks = buildStageBooks({
      readerLevel: activeProfile.nivelAtual,
      pool: candidatePool,
      allBooks,
      profile: activeProfile,
      avoidBookIds: mode === "reroll" ? activeStageIds : undefined,
      preferOwned: true,
      randomize: mode === "reroll",
    });

    if (stageBooks.length === 0) {
      onNotify(
        "warning",
        "Nenhum livro elegível encontrado",
        "Verifique se há livros não lidos no acervo ou revise os filtros de maturidade do perfil."
      );
      return;
    }

    const nextStageNumber =
      mode === "reroll" && activeProfile.activeStage
        ? activeProfile.activeStage.stageNumber
        : activeProfile.completedStages.length + 1;

    const newStage: TrailStage = {
      stageNumber: nextStageNumber,
      readerLevel: activeProfile.nivelAtual,
      startedAt: activeProfile.dataInicio || getTodayISO(),
      source: "auto",
      books: stageBooks,
    };

    try {
      await updateActiveProfile((p) => ({ ...p, activeStage: newStage }));
      onNotify(
        "success",
        `Etapa ${nextStageNumber} montada (${stageBooks.length} livros)`,
        `Baseada no ${getLevelMeta(activeProfile.nivelAtual).label}. Novos livros cadastrados concorrerão na próxima etapa.`
      );
    } catch (err) {
      onNotify("error", "Erro ao salvar etapa", (err as Error).message);
    }
  };

  const handleApplyCuratedStarterStage = async (
    matchedBooks: Array<{ book: Book; reason: string; level: number }>
  ) => {
    // Take first 5 unread books from Sheet 1 ("Minha trilha")
    const eligible = matchedBooks.filter(({ book }) => {
      const st = getBookStateForProfile(book, activeProfile).status;
      return st === "pendente";
    });
    const top5 = eligible.slice(0, 5);
    if (top5.length === 0) {
      onNotify("info", "Todos os livros da trilha inicial já foram lidos ou estão em leitura");
      return;
    }

    const nextStageNumber = activeProfile.activeStage
      ? activeProfile.activeStage.stageNumber
      : activeProfile.completedStages.length + 1;

    const newStage: TrailStage = {
      stageNumber: nextStageNumber,
      readerLevel: activeProfile.nivelAtual,
      startedAt: activeProfile.dataInicio || getTodayISO(),
      source: "planilha",
      books: top5.map((m) => ({
        bookId: m.book.id,
        role: "curado",
        targetLevel: m.level,
        reason: m.reason,
      })),
    };

    try {
      await updateActiveProfile((p) => ({ ...p, activeStage: newStage }));
      onNotify("success", `Etapa ${nextStageNumber} carregada da planilha modelo (${top5.length} livros)`);
    } catch (err) {
      onNotify("error", "Erro ao salvar etapa", (err as Error).message);
    }
  };

  const handleCompleteStageAndAdvance = async () => {
    if (!activeStageInfo) return;
    const { stage, adjustment } = activeStageInfo;

    const completedRecord: TrailStage = {
      ...stage,
      completedAt: getTodayISO(),
      levelAdjustment: {
        previousLevel: adjustment.previousLevel,
        nextLevel: adjustment.nextLevel,
        direction: adjustment.direction,
        reason: adjustment.reason,
        goodCount: adjustment.goodCount,
        finishedCount: adjustment.finishedCount,
        abandonedCount: adjustment.abandonedCount,
      },
    };

    const nextProfileSnapshot: ReaderProfile = {
      ...activeProfile,
      nivelAtual: adjustment.nextLevel,
      dataInicio: getTodayISO(),
      completedStages: [completedRecord, ...activeProfile.completedStages],
      activeStage: null,
    };

    // Re-filter pool with updated profile & exclude finished/abandoned books from the stage just completed
    const refreshedPool = filterLibraryForTrail(allBooks, nextProfileSnapshot);
    const excludeCompleted = new Set(stage.books.map((b) => b.bookId));
    const candidatePool = nextProfileSnapshot.onlyOwnedInStage
      ? refreshedPool.eligibleOwned.length > 0
        ? refreshedPool.eligibleOwned
        : [...refreshedPool.eligibleOwned, ...refreshedPool.eligibleWishlist]
      : [...refreshedPool.eligibleOwned, ...refreshedPool.eligibleWishlist];

    const nextBooks = buildStageBooks({
      readerLevel: adjustment.nextLevel,
      pool: candidatePool,
      allBooks,
      profile: nextProfileSnapshot,
      excludeBookIds: excludeCompleted,
      preferOwned: true,
    });

    const nextStage: TrailStage | null =
      nextBooks.length > 0
        ? {
            stageNumber: stage.stageNumber + 1,
            readerLevel: adjustment.nextLevel,
            startedAt: getTodayISO(),
            source: "auto",
            books: nextBooks,
          }
        : null;

    try {
      await updateActiveProfile(() => ({
        ...nextProfileSnapshot,
        activeStage: nextStage,
      }));
      if (adjustment.direction === "up") {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
      }
      onNotify("success", `Etapa ${stage.stageNumber} concluída!`, adjustment.reason);
    } catch (err) {
      onNotify("error", "Erro ao concluir etapa", (err as Error).message);
    }
  };

  // Update book status or grade from inside the Stage card
  const handleChangeStageBookState = async (
    book: Book,
    nextStatus?: ProfileBookStatus,
    nextNota?: string
  ) => {
    const current = getBookStateForProfile(book, activeProfile);
    const finalStatus = nextStatus ?? current.status;
    const finalNota = nextNota !== undefined ? nextNota : current.nota;

    if (activeProfile.isPrimary) {
      if (!isSignedIn) {
        onNotify("warning", "Login necessário", "Entre com sua conta Google para atualizar o status e nota do livro.");
        return;
      }
      const statusMap: Record<ProfileBookStatus, string> = {
        pendente: "Aguardando",
        lendo: "Lendo",
        lido: "Lido",
        abandonado: "Abandonado",
      };
      const patch: Record<string, unknown> = {
        status: statusMap[finalStatus],
        "raw_data.Status": statusMap[finalStatus],
      };
      if (nextNota !== undefined) {
        patch.nota = finalNota;
        patch["raw_data.Nota"] = finalNota;
      }
      if (finalStatus === "lido" && !book.ano_leitura) {
        const y = String(new Date().getFullYear());
        patch["raw_data.Ano de Leitura"] = y;
      }
      try {
        await onUpdateBook(book.id, patch);
      } catch (err) {
        onNotify("error", "Erro ao atualizar livro", (err as Error).message);
      }
    } else {
      try {
        await updateActiveProfile((p) => ({
          ...p,
          profileBookStates: {
            ...(p.profileBookStates || {}),
            [book.id]: { status: finalStatus, nota: finalNota },
          },
        }));
      } catch (err) {
        onNotify("error", "Erro ao salvar progresso do perfil", (err as Error).message);
      }
    }
  };

  // Swap one book in the active stage
  const swapCandidates = useMemo(() => {
    if (swapSlotIdx === null || !activeProfile.activeStage) return [];
    const q = swapSearch.trim().toLowerCase();
    const combined = [...pool.eligibleOwned, ...pool.eligibleWishlist];
    return combined
      .filter((b) => {
        if (activeStageIds.has(b.id)) return false;
        if (!q) return true;
        return `${b.title} ${b.authors} ${b.trilha_serie}`.toLowerCase().includes(q);
      })
      .slice(0, 40);
  }, [swapSlotIdx, activeProfile.activeStage, swapSearch, pool, activeStageIds]);

  const handleConfirmSwap = async (replacement: Book) => {
    if (swapSlotIdx === null || !activeProfile.activeStage) return;
    const nextBooks = activeProfile.activeStage.books.map((item, idx) => {
      if (idx !== swapSlotIdx) return item;
      const updated = {
        bookId: replacement.id,
        role: item.role,
        targetLevel: item.targetLevel,
        ...(replacement.trilha_porque_agora ? { reason: replacement.trilha_porque_agora } : {}),
      };
      return updated;
    });
    try {
      await updateActiveProfile((p) =>
        p.activeStage
          ? { ...p, activeStage: { ...p.activeStage, books: nextBooks } }
          : p
      );
      setSwapSlotIdx(null);
      setSwapSearch("");
      onNotify("success", `Livro trocado para "${replacement.title}"`);
    } catch (err) {
      onNotify("error", "Erro ao trocar livro", (err as Error).message);
    }
  };

  // Preserved Ritmo & DNA + Radar analytics from InsightsView
  const analytics = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const today = new Date();
    const startOfYear = new Date(currentYear, 0, 1);
    const dayOfYear = Math.max(1, Math.floor((today.getTime() - startOfYear.getTime()) / 86400000) + 1);
    const totalDays = currentYear % 4 === 0 ? 366 : 365;
    const daysRemaining = Math.max(1, totalDays - dayOfYear);
    const readingGoal = parseInt(localStorage.getItem(`readingGoal_${currentYear}`) || "15", 10) || 15;

    let readThisYear = 0;
    let unreadPages = 0;
    const genreRatings = new Map<string, { score: number; rated: number; total: number }>();
    const authorRatings = new Map<string, { score: number; rated: number; total: number }>();
    const quickReads: Book[] = [];

    for (const b of allBooks) {
      const p = parsePageNumber(b.pages);
      const score = Math.max(0, getNotaWeight(b.nota));

      if (b.status === "Lido") {
        if (String(b.ano_leitura || "").includes(String(currentYear))) readThisYear++;
      } else {
        unreadPages += p;
        if (p > 0 && p <= 260 && isBookAcquired(b)) {
          quickReads.push(b);
        }
      }

      const g = b.genre || "Geral";
      const ge = genreRatings.get(g) || { score: 0, rated: 0, total: 0 };
      ge.total++;
      if (score > 0) {
        ge.score += score;
        ge.rated++;
      }
      genreRatings.set(g, ge);

      if (b.authors) {
        for (const rawA of b.authors.split(",")) {
          const author = rawA.trim();
          if (!author) continue;
          const ae = authorRatings.get(author) || { score: 0, rated: 0, total: 0 };
          ae.total++;
          if (score > 0) {
            ae.score += score;
            ae.rated++;
          }
          authorRatings.set(author, ae);
        }
      }
    }

    const projectedYearEnd = Math.round((readThisYear / dayOfYear) * totalDays);
    const remainingBooks = Math.max(0, readingGoal - readThisYear);
    const pagesPerDayNeeded = Math.ceil((remainingBooks * 320) / daysRemaining);
    const backlogHours = Math.round(unreadPages / 35);

    const topAuthors = [...authorRatings.entries()]
      .filter(([, v]) => v.rated > 0)
      .map(([name, v]) => ({ name, avg: v.score / v.rated, count: v.total }))
      .sort((a, b) => (b.avg !== a.avg ? b.avg - a.avg : b.count - a.count))
      .slice(0, 6);

    const topGenresByRating = [...genreRatings.entries()]
      .filter(([, v]) => v.rated >= 1)
      .map(([name, v]) => ({ name, avg: v.score / v.rated, total: v.total }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 5);

    return {
      currentYear,
      readingGoal,
      readThisYear,
      projectedYearEnd,
      pagesPerDayNeeded,
      backlogHours,
      quickReads: quickReads.slice(0, 4),
      topAuthors,
      topGenresByRating,
    };
  }, [allBooks]);

  const fetchRadarForAuthor = async (authorName: string) => {
    setRadarAuthor(authorName);
    setRadarLoading(true);
    setRadarBooks([]);
    try {
      const q = encodeURIComponent(`inauthor:"${authorName}"`);
      const res = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${q}&langRestrict=pt&maxResults=12`
      );
      const data = await res.json();
      const existingTitles = new Set(allBooks.map((b) => b.title.toLowerCase().trim()));
      const existingIsbns = new Set(
        allBooks.map((b) => b.isbn.replace(/\D/g, "")).filter(Boolean)
      );

      const recs: RadarRecommendation[] = [];
      for (const item of data.items || []) {
        const info = item.volumeInfo || {};
        const title = String(info.title || "").trim();
        if (!title) continue;
        const lower = title.toLowerCase();
        if (existingTitles.has(lower)) continue;
        if (
          allBooks.some((b) => {
            const bt = b.title.toLowerCase().trim();
            return bt && (bt.includes(lower) || lower.includes(bt));
          })
        ) {
          continue;
        }
        const ids = (info.industryIdentifiers || []) as Array<{ type: string; identifier: string }>;
        const isbn =
          ids.find((i) => i.type === "ISBN_13")?.identifier ||
          ids.find((i) => i.type === "ISBN_10")?.identifier ||
          "";
        if (isbn && existingIsbns.has(isbn.replace(/\D/g, ""))) continue;

        const cover = (info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || "").replace(
          "http:",
          "https:"
        );
        const authors = (info.authors || []).join(", ") || authorName;
        recs.push({
          title,
          authors,
          isbn,
          pages: info.pageCount || "",
          publisher: info.publisher || "",
          genre: info.categories?.[0] || "Romance",
          cover_url: cover,
          synopsis: info.description || "",
          publishedDate: info.publishedDate ? String(info.publishedDate).split("-")[0] : "",
          amazonUrl: isbn
            ? `https://www.amazon.com.br/s?k=${isbn.replace(/[^0-9X]/gi, "")}`
            : `https://www.amazon.com.br/s?k=${encodeURIComponent(`${title} ${authors}`)}`,
        });
      }
      setRadarBooks(recs.slice(0, 4));
    } catch {
      setRadarBooks([]);
    } finally {
      setRadarLoading(false);
    }
  };

  const levelMeta = getLevelMeta(activeProfile.nivelAtual);

  // Helper to render projected stage table for "Já temos" and "Lista de desejos"
  const renderProjectedStagesList = (
    projection: typeof ownedProjection,
    emptyMessage: string
  ) => {
    const q = listSearch.trim().toLowerCase();
    const filteredStages = projection.stages
      .map((st) => ({
        ...st,
        rows: st.rows.filter((r) => {
          if (listLevelFilter !== "all" && r.difficulty.effectiveLevel !== listLevelFilter) {
            return false;
          }
          if (q) {
            const hay = `${r.book.title} ${r.book.authors} ${r.book.trilha_serie}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        }),
      }))
      .filter((st) => st.rows.length > 0);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-faint)]" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Filtrar por título, autor ou série..."
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>
          <select
            value={listLevelFilter === "all" ? "all" : String(listLevelFilter)}
            onChange={(e) =>
              setListLevelFilter(e.target.value === "all" ? "all" : parseInt(e.target.value, 10))
            }
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
          >
            <option value="all">Todos os níveis (1–6)</option>
            {TRAIL_LEVELS.map((l) => (
              <option key={l.level} value={String(l.level)}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {filteredStages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center text-xs text-[var(--ink-muted)]">
            {emptyMessage}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredStages.map((stageGroup) => (
              <section
                key={stageGroup.stageNumber}
                className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)]">
                      Etapa {stageGroup.stageNumber}
                    </span>
                    <span className="rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-pine)]">
                      Projeção Nível {stageGroup.assumedLevel}
                    </span>
                  </div>
                  <div className="tabular-nums text-xs text-[var(--ink-muted)]">
                    {stageGroup.totalDays} dias · término previsto em{" "}
                    <strong className="text-[var(--ink-primary)]">{stageGroup.endDateBR}</strong>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-hairline)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        <th className="py-2 pl-4 pr-2">#</th>
                        <th className="py-2 px-2">Obra</th>
                        <th className="py-2 px-2">Papel</th>
                        <th className="py-2 px-2">Nível</th>
                        <th className="py-2 px-2 text-right">Págs</th>
                        <th className="py-2 px-2 text-right">Dias</th>
                        <th className="py-2 pl-2 pr-4 text-right">Previsão</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {stageGroup.rows.map((row) => {
                        const roleInfo = ROLE_META[row.role];
                        const mat = evaluateMaturityAlerts(row.book, activeProfile);
                        return (
                          <tr
                            key={row.book.id}
                            className="hover:bg-[var(--bg-canvas)]/70 transition-colors"
                          >
                            <td className="tabular-nums py-2.5 pl-4 pr-2 font-mono-tech text-[11px] text-[var(--ink-muted)]">
                              {row.order}
                            </td>
                            <td className="py-2.5 px-2">
                              <button
                                type="button"
                                onClick={() => onShowDetails(row.book)}
                                className="text-left hover:underline cursor-pointer"
                              >
                                <div className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)]">
                                  {row.book.title}
                                </div>
                              </button>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                                <span>{row.book.authors || "Autor não informado"}</span>
                                {row.book.trilha_serie && (
                                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
                                    {row.book.trilha_serie}
                                    {row.book.trilha_serie_ordem ? ` #${row.book.trilha_serie_ordem}` : ""}
                                  </span>
                                )}
                                {mat.matchingAlerts.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-terracotta-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-terracotta)]">
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    {mat.matchingAlerts.join(", ")}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-2">
                              <span
                                className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${roleInfo.className}`}
                              >
                                {roleInfo.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-2">
                              <button
                                type="button"
                                onClick={() => onEditBookTrail(row.book)}
                                title="Clique para ajustar pontuação na Trilha"
                                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                              >
                                <span>Nv.{row.difficulty.effectiveLevel}</span>
                                {!row.difficulty.isScored && (
                                  <span className="text-[10px] text-[var(--ink-faint)]">(estim.)</span>
                                )}
                              </button>
                            </td>
                            <td className="tabular-nums py-2.5 px-2 text-right text-[var(--ink-secondary)]">
                              {row.pagesEstimated ? `~${row.pagesUsed}` : row.pagesUsed}
                            </td>
                            <td className="tabular-nums py-2.5 px-2 text-right font-semibold text-[var(--ink-primary)]">
                              {row.days}d
                            </td>
                            <td className="tabular-nums py-2.5 pl-2 pr-4 text-right font-mono-tech text-[11px] text-[var(--accent-pine)]">
                              {row.finishDateBR}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner — Profile + Live Spreadsheet B1/E1 Controls */}
      <section className="rounded-2xl border border-[var(--accent-gold)]/45 bg-[#181C20] p-5 sm:p-6 text-[#F6F3EC] shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex max-w-2xl items-start gap-3.5">
            <AppIcon name="explorar" size="2xl" className="mt-0.5 ring-white/20" />
            <div>
              <div className="inline-flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                <Compass className="h-4 w-4" />
                <span>Trilha de Leitura · 4 Passos</span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] tracking-normal text-white">
                  {levelMeta.label}
                </span>
              </div>
              <h2 className="font-serif-editorial mt-1 text-2xl sm:text-3xl font-bold text-white">
                {activeProfile.name}
                {activeProfile.idade ? (
                  <span className="ml-2 font-sans text-sm font-normal text-white/65">
                    ({activeProfile.idade} anos)
                  </span>
                ) : null}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-white/75 leading-relaxed">
                {levelMeta.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScoringModalOpen(true)}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-bold text-[#181C20] hover:bg-[var(--accent-gold-hover)] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Classificar / Planilha
            </button>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              Perfis ({trailConfig.profiles.length})
            </button>
          </div>
        </div>

        {/* Profile quick-switcher (when multiple profiles exist) */}
        {trailConfig.profiles.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {trailConfig.profiles.map((p) => {
              const active = p.id === activeProfile.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    void onSaveTrailConfig({ ...trailConfig, activeProfileId: p.id })
                  }
                  className={`btn-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                    active
                      ? "bg-[var(--accent-gold)] text-[#181C20]"
                      : "border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  <User className="h-3 w-3" />
                  <span>{p.name}</span>
                  <span className="opacity-75">· Nv.{p.nivelAtual}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Live Spreadsheet B1 (Páginas/dia) & E1 (Início) + Queue Stats */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <label className="rounded-xl border border-[var(--accent-gold)]/45 bg-[var(--accent-gold)]/12 p-3 block">
            <span className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[#F5D68B]">
              <BookOpen className="h-3 w-3" />
              Páginas / dia
            </span>
            <input
              type="number"
              min={1}
              max={300}
              value={activeProfile.paginasPorDia}
              onChange={(e) => {
                const v = Math.max(1, parseInt(e.target.value, 10) || 1);
                void updateActiveProfile((p) => ({ ...p, paginasPorDia: v }));
              }}
              className="font-mono-tech mt-1 w-full rounded-lg border border-white/15 bg-black/25 px-2.5 py-1 text-base font-bold text-white focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </label>

          <label className="rounded-xl border border-[var(--accent-gold)]/45 bg-[var(--accent-gold)]/12 p-3 block">
            <span className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[#F5D68B]">
              <Calendar className="h-3 w-3" />
              Início da trilha
            </span>
            <input
              type="date"
              value={activeProfile.dataInicio || getTodayISO()}
              onChange={(e) => {
                if (!e.target.value) return;
                void updateActiveProfile((p) => ({ ...p, dataInicio: e.target.value }));
              }}
              className="font-mono-tech mt-1 w-full rounded-lg border border-white/15 bg-black/25 px-2 py-1 text-sm font-bold text-white focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </label>

          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-[10.5px] uppercase tracking-wider text-white/60">Em casa na fila</div>
            <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-white">
              {pool.eligibleOwned.length}
            </div>
            <div className="text-[10.5px] text-white/60">
              {scoredOwnedCount} pontuados
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-[10.5px] uppercase tracking-wider text-white/60">Lista de desejos</div>
            <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-white">
              {pool.eligibleWishlist.length}
            </div>
            <div className="text-[10.5px] text-white/60">
              {pool.removedDuplicatesCount > 0
                ? `${pool.removedDuplicatesCount} repetições filtradas`
                : "sem repetições"}
            </div>
          </div>

          <div className="col-span-2 lg:col-span-1 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-[10.5px] uppercase tracking-wider text-white/60">Proteção &amp; Extras</div>
            <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-[#88D8C0]">
              {pool.infantilBooks.length + pool.consultaBooks.length}
            </div>
            <div className="text-[10.5px] text-white/60">
              {activeProfile.alertMode === "bloquear"
                ? `${pool.blockedByMaturity.length} bloqueados`
                : "alertas ativos"}
            </div>
          </div>
        </div>
      </section>

      {/* Currently Reading Reminder (mirrors Sheet 1 row 2: "Termine antes...") */}
      {pool.currentlyReading.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[var(--accent-gold)]">
              Em leitura agora (termine antes):
            </span>
            {pool.currentlyReading.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onShowDetails(b)}
                className="btn-press rounded-full border border-[var(--accent-gold)]/40 bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                {b.title}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[var(--ink-muted)]">
            Livros em leitura não entram na fila automática.
          </span>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="overflow-x-auto pb-1">
        <SlidingTabs<TrilhaSubTab>
          ariaLabel="Seções da Trilha de Leitura"
          size="sm"
          value={subTab}
          onChange={setSubTab}
          items={[
            { value: "etapa", label: "Etapa Atual" },
            { value: "owned", label: `Já temos (${pool.eligibleOwned.length})` },
            { value: "wishlist", label: `Desejos (${pool.eligibleWishlist.length})` },
            {
              value: "extras",
              label: `Extras e consulta (${pool.infantilBooks.length + pool.consultaBooks.length})`,
            },
            { value: "dna", label: "Ritmo & DNA" },
            { value: "radar", label: "Radar de Compras" },
          ]}
        />
      </div>

      {/* TAB 1: ETAPA ATUAL */}
      {subTab === "etapa" && (
        <div className="space-y-5">
          {!activeStageInfo ? (
            <section className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]">
                <Compass className="h-6 w-6" />
              </div>
              <div className="mx-auto max-w-lg space-y-1.5">
                <h3 className="font-serif-editorial text-xl font-bold text-[var(--ink-primary)]">
                  Monte sua primeira etapa de 5 livros
                </h3>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  O algoritmo escolhe <strong>3 livros do seu nível atual</strong>,{" "}
                  <strong>1 de respiro</strong> (um nível abaixo) e <strong>1 de desafio</strong> (um nível acima),
                  priorizando obras já em casa, respeitando séries, sem repetir autor e com no máximo 1 livro acima de 500 páginas.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleGenerateStage("new")}
                  className="btn-press inline-flex items-center gap-2 rounded-xl bg-[var(--accent-pine)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  Montar Etapa {activeProfile.completedStages.length + 1} automaticamente
                </button>
                <button
                  type="button"
                  onClick={() => setScoringModalOpen(true)}
                  className="btn-press inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4 text-[var(--accent-gold)]" />
                  Pontuar com IA ou Importar Planilha
                </button>
              </div>
            </section>
          ) : (
            <section className="space-y-4">
              {/* Active stage status header & Step 4 level adjustment meter */}
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-pine)]">
                        <Lock className="h-3 w-3" />
                        Etapa {activeStageInfo.stage.stageNumber} travada
                      </span>
                      <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                        {getLevelMeta(activeStageInfo.stage.readerLevel).label}
                      </span>
                      <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                        {activeStageInfo.totalDays} dias · previsão até{" "}
                        <strong className="text-[var(--ink-primary)]">
                          {activeStageInfo.endDateBR}
                        </strong>
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
                      Novos livros cadastrados entram na próxima etapa, sem bagunçar esta seleção.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGenerateStage("reroll")}
                      className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-sortear
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCompleteStageAndAdvance()}
                      className={`btn-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                        activeStageInfo.adjustment.readyToFinish
                          ? "bg-[var(--accent-pine)] text-white hover:bg-[var(--accent-pine-hover)] shadow-sm"
                          : "border border-[var(--accent-pine)]/40 bg-[var(--accent-pine-soft)] text-[var(--accent-pine)] hover:bg-[var(--accent-pine)] hover:text-white"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Concluir Etapa &amp; Montar Próxima
                    </button>
                  </div>
                </div>

                {/* Step 4 live level adjustment indicator */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      Progresso: {activeStageInfo.adjustment.resolvedCount}/{activeStageInfo.adjustment.totalCount}
                    </span>
                    <span className="text-[var(--accent-pine)] font-semibold">
                      Notas boas (S/A/B): {activeStageInfo.adjustment.goodCount}/4
                    </span>
                    <span className="text-[var(--accent-terracotta)] font-semibold">
                      Abandonados: {activeStageInfo.adjustment.abandonedCount}/2
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-bold">
                    {activeStageInfo.adjustment.direction === "up" ? (
                      <span className="inline-flex items-center gap-1 text-[var(--accent-pine)]">
                        <ArrowUpRight className="h-4 w-4" />
                        Sobe para Nível {activeStageInfo.adjustment.nextLevel}
                      </span>
                    ) : activeStageInfo.adjustment.direction === "down" ? (
                      <span className="inline-flex items-center gap-1 text-[var(--accent-terracotta)]">
                        <ArrowDownRight className="h-4 w-4" />
                        Desce para Nível {activeStageInfo.adjustment.nextLevel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
                        <ArrowRight className="h-4 w-4" />
                        Permanece no Nível {activeStageInfo.adjustment.nextLevel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* The 5 Stage Books */}
              <div className="space-y-3">
                {activeStageInfo.rows.map((row) => {
                  const roleInfo = ROLE_META[row.item.role] || ROLE_META.atual;
                  const isDone = row.state.status === "lido";
                  const isAbandoned = row.state.status === "abandonado";
                  return (
                    <article
                      key={`${row.book.id}_${row.idx}`}
                      className={`book-card-surface rounded-2xl p-3.5 sm:p-4 ${
                        isDone
                          ? "border-[var(--accent-pine)]/45 bg-[var(--accent-pine-soft)]/25"
                          : isAbandoned
                            ? "opacity-75"
                            : ""
                      }`}
                    >
                      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
                        {/* Order + Cover */}
                        <div className="flex items-start gap-3">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] font-mono-tech text-xs font-bold text-[var(--ink-primary)]">
                            {row.idx + 1}
                          </div>
                          <button
                            type="button"
                            onClick={() => onShowDetails(row.book)}
                            className="h-24 w-16 shrink-0 overflow-hidden rounded-lg shadow-sm cursor-pointer"
                          >
                            <BookCover book={row.book} className="h-full w-full" />
                          </button>
                        </div>

                        {/* Metadata & badges */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${roleInfo.className}`}
                            >
                              {roleInfo.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => onEditBookTrail(row.book)}
                              title="Ajustar pontuação e série deste livro"
                              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] cursor-pointer"
                            >
                              Nv.{row.difficulty.effectiveLevel}
                              {row.difficulty.source === "calculated" && row.difficulty.totalPoints !== null
                                ? ` · ${row.difficulty.totalPoints} pts`
                                : row.difficulty.source === "manual"
                                  ? " · manual"
                                  : " · sem nota"}
                            </button>
                            {row.book.trilha_serie && (
                              <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-primary)]">
                                {row.book.trilha_serie}
                                {row.book.trilha_serie_ordem ? ` #${row.book.trilha_serie_ordem}` : ""}
                              </span>
                            )}
                            {!isBookAcquired(row.book) && (
                              <span className="rounded-full bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-gold)]">
                                Lista de Desejos
                              </span>
                            )}
                            {row.alerts.matchingAlerts.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-terracotta-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-terracotta)]">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {row.alerts.matchingAlerts.join(", ")}
                              </span>
                            )}
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() => onShowDetails(row.book)}
                              className="text-left hover:underline cursor-pointer"
                            >
                              <h4 className="font-serif-editorial text-base sm:text-lg font-bold leading-snug text-[var(--ink-primary)]">
                                {row.book.title}
                              </h4>
                            </button>
                            <div className="text-xs text-[var(--ink-muted)]">
                              {row.book.authors || "Autor não informado"}
                            </div>
                          </div>

                          {(row.item.reason || row.book.trilha_porque_agora) && (
                            <p className="text-xs italic text-[var(--ink-secondary)]">
                              “{row.item.reason || row.book.trilha_porque_agora}”
                            </p>
                          )}

                          {/* Forecast & quick actions */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                            <span>
                              {row.pagesEstimated ? `~${row.pagesUsed} págs` : `${row.pagesUsed} págs`}
                            </span>
                            <span className="font-semibold text-[var(--ink-primary)]">
                              {row.days} dias
                            </span>
                            <span>
                              Previsão:{" "}
                              <strong className="font-mono-tech text-[var(--accent-pine)]">
                                {row.finishDateBR}
                              </strong>
                            </span>
                          </div>
                        </div>

                        {/* Right Controls: Status, Grade (S-E), Journal, Swap */}
                        <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:justify-between shrink-0">
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Situação de ${row.book.title}`}
                              value={row.state.status}
                              onChange={(e) =>
                                void handleChangeStageBookState(
                                  row.book,
                                  e.target.value as ProfileBookStatus
                                )
                              }
                              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs font-semibold text-[var(--ink-primary)]"
                            >
                              <option value="pendente">Pendente</option>
                              <option value="lendo">Lendo</option>
                              <option value="lido">Lido</option>
                              <option value="abandonado">Abandonado</option>
                            </select>

                            <select
                              aria-label={`Nota de ${row.book.title}`}
                              value={row.state.nota}
                              onChange={(e) =>
                                void handleChangeStageBookState(row.book, undefined, e.target.value)
                              }
                              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs font-bold text-[var(--accent-gold)]"
                            >
                              <option value="">Nota</option>
                              <option value="S">S (Vida)</option>
                              <option value="A">A (Boa)</option>
                              <option value="B">B (Boa)</option>
                              <option value="C">C</option>
                              <option value="D">D</option>
                              <option value="E">E</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {activeProfile.isPrimary && (
                              <button
                                type="button"
                                onClick={() => onOpenJournal(row.book)}
                                className="btn-press rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-pine)] hover:text-[var(--accent-pine)] cursor-pointer"
                              >
                                Diário
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSwapSlotIdx(row.idx);
                                setSwapSearch("");
                              }}
                              title="Trocar este livro por outro da fila"
                              className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--ink-primary)] cursor-pointer"
                            >
                              <Repeat2 className="h-3 w-3" />
                              Trocar
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Completed Stages History */}
          {activeProfile.completedStages.length > 0 && (
            <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="flex w-full items-center justify-between text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  <History className="h-4 w-4 text-[var(--accent-gold)]" />
                  Histórico de Etapas Concluídas ({activeProfile.completedStages.length})
                </span>
                <span className="text-xs font-semibold text-[var(--accent-pine)]">
                  {showHistory ? "Ocultar" : "Expandir"}
                </span>
              </button>

              {showHistory && (
                <div className="mt-3 space-y-2.5">
                  {activeProfile.completedStages.map((st) => (
                    <div
                      key={`${st.stageNumber}_${st.completedAt}`}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[var(--ink-primary)]">
                          Etapa {st.stageNumber} · Nível {st.readerLevel}
                        </strong>
                        {st.levelAdjustment && (
                          <span className="rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-pine)]">
                            {st.levelAdjustment.reason}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {st.books.map((sb) => {
                          const b = booksById.get(sb.bookId);
                          if (!b) return null;
                          return (
                            <button
                              key={sb.bookId}
                              type="button"
                              onClick={() => onShowDetails(b)}
                              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] cursor-pointer"
                            >
                              {b.title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 2: JÁ TEMOS (EM CASA) */}
      {subTab === "owned" &&
        renderProjectedStagesList(
          ownedProjection,
          "Nenhum livro elegível em casa aguardando nas próximas etapas."
        )}

      {/* TAB 3: LISTA DE DESEJOS */}
      {subTab === "wishlist" &&
        renderProjectedStagesList(
          wishlistProjection,
          "Nenhum livro na Lista de Desejos elegível para a fila futura."
        )}

      {/* TAB 4: EXTRAS E CONSULTA */}
      {subTab === "extras" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `Todos (${pool.infantilBooks.length + pool.consultaBooks.length})` },
                { id: "infantil", label: `0 · Infantil opcional (${pool.infantilBooks.length})` },
                { id: "consulta", label: `Consulta / fora da trilha (${pool.consultaBooks.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setExtrasFilter(opt.id)}
                className={`btn-press rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                  extrasFilter === opt.id
                    ? "border-[var(--accent-pine)] bg-[var(--accent-pine)] text-white"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm">
            {(() => {
              const items = [
                ...(extrasFilter !== "consulta"
                  ? pool.infantilBooks.map((b) => ({ book: b, label: "0 · Infantil (leve, opcional)" }))
                  : []),
                ...(extrasFilter !== "infantil"
                  ? pool.consultaBooks.map((b) => ({ book: b, label: "Consulta / fora da trilha" }))
                  : []),
              ].sort((a, b) => a.book.title.localeCompare(b.book.title, "pt-BR"));

              if (items.length === 0) {
                return (
                  <div className="p-8 text-center text-xs text-[var(--ink-muted)]">
                    Nenhuma obra infantil ou de consulta separada ainda. Você pode classificá-las pela IA, pela planilha modelo ou na aba Trilha de cada livro.
                  </div>
                );
              }

              return (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {items.map(({ book, label }) => (
                    <div
                      key={book.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs hover:bg-[var(--bg-canvas)]/70"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onShowDetails(book)}
                          className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)] hover:underline cursor-pointer text-left"
                        >
                          {book.title}
                        </button>
                        <div className="text-[11px] text-[var(--ink-muted)]">{book.authors}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                          {label}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isBookAcquired(book)
                              ? "bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                              : "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                          }`}
                        >
                          {isBookAcquired(book) ? "Em casa" : "Desejo"}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditBookTrail(book)}
                          className="text-[11px] font-semibold text-[var(--accent-pine)] hover:underline cursor-pointer"
                        >
                          Alterar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {pool.blockedByMaturity.length > 0 && (
            <section className="rounded-2xl border border-[var(--accent-terracotta)]/35 bg-[var(--accent-terracotta-soft)]/45 p-4">
              <button
                type="button"
                onClick={() => setShowBlocked((v) => !v)}
                className="flex w-full items-center justify-between text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-terracotta)]">
                  <ShieldAlert className="h-4 w-4" />
                  Bloqueados por maturidade neste perfil ({pool.blockedByMaturity.length})
                </span>
                <span className="text-xs font-semibold text-[var(--accent-terracotta)]">
                  {showBlocked ? "Ocultar" : "Ver lista"}
                </span>
              </button>
              {showBlocked && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {pool.blockedByMaturity.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onShowDetails(b)}
                      className="rounded-full border border-[var(--accent-terracotta)]/35 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] cursor-pointer"
                    >
                      {b.title} ({b.trilha_alertas.join(", ")})
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 5: RITMO & DNA (Preserved from InsightsView) */}
      {subTab === "dna" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-pine)]">
              <Gauge className="h-4 w-4" />
              Ritmo &amp; Projeção ({analytics.currentYear})
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Projeção Anual</div>
                <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                  {analytics.projectedYearEnd}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">meta: {analytics.readingGoal}</div>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Ritmo p/ Meta</div>
                <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-[var(--accent-gold)]">
                  {analytics.pagesPerDayNeeded}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">págs / dia</div>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Fila de Leitura</div>
                <div className="font-serif-editorial tabular-nums mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                  {analytics.backlogHours}h
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">estimadas</div>
              </div>
            </div>

            {analytics.quickReads.length > 0 && (
              <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[var(--ink-secondary)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  Leituras rápidas no acervo (&le; 260 págs)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {analytics.quickReads.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onShowDetails(b)}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                    >
                      {b.title} ({parsePageNumber(b.pages)}p)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
              <Star className="h-4 w-4" />
              DNA Literário — Melhores Notas
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase text-[var(--ink-muted)]">
                  Autores Favoritos
                </h4>
                <ul className="space-y-1.5 text-xs">
                  {analytics.topAuthors.map((a) => (
                    <li key={a.name} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--ink-primary)]">{a.name}</span>
                      <span className="tabular-nums font-bold text-[var(--accent-gold)]">
                        {a.avg.toFixed(1)} ★
                      </span>
                    </li>
                  ))}
                  {analytics.topAuthors.length === 0 && (
                    <li className="text-[var(--ink-muted)]">Avalie livros lidos para gerar seu ranking.</li>
                  )}
                </ul>
              </div>
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase text-[var(--ink-muted)]">
                  Categorias Destaque
                </h4>
                <ul className="space-y-1.5 text-xs">
                  {analytics.topGenresByRating.map((g) => (
                    <li key={g.name} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--ink-primary)]">{g.name}</span>
                      <span className="tabular-nums font-bold text-[var(--accent-pine)]">
                        {g.avg.toFixed(1)} ★
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: RADAR DE COMPRAS (Preserved from InsightsView) */}
      {subTab === "radar" && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
            <Search className="h-4 w-4" />
            Radar de Próximas Compras (Google Books)
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Escolha um dos seus autores mais bem avaliados para descobrir obras que ainda não estão na sua estante.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {analytics.topAuthors.map((a) => (
              <button
                key={a.name}
                type="button"
                onClick={() => void fetchRadarForAuthor(a.name)}
                className={`btn-press rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  radarAuthor === a.name
                    ? "border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[#181C20]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                {a.name}
              </button>
            ))}
          </div>

          {radarLoading && (
            <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
              Consultando Google Books para obras de <strong>{radarAuthor}</strong>...
            </div>
          )}

          {!radarLoading && radarBooks.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {radarBooks.map((rec) => {
                const key = `${rec.title}_${rec.isbn}`;
                const added = radarAdded.has(key);
                return (
                  <div
                    key={key}
                    className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
                  >
                    <div className="mx-auto mb-3 h-36 w-24 overflow-hidden rounded-md bg-[var(--bg-subtle)] shadow-sm">
                      {rec.cover_url ? (
                        <img src={rec.cover_url} alt={rec.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[var(--ink-faint)]">
                          Sem capa
                        </div>
                      )}
                    </div>
                    <h4 className="font-serif-editorial line-clamp-2 text-sm font-bold text-[var(--ink-primary)]">
                      {rec.title}
                    </h4>
                    <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">{rec.authors}</p>
                    <div className="mt-auto pt-3 space-y-1.5">
                      <button
                        type="button"
                        disabled={added}
                        onClick={async () => {
                          const ok = await onAddWishlistBook(rec);
                          if (ok) setRadarAdded((prev) => new Set(prev).add(key));
                        }}
                        className={`btn-press flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                          added
                            ? "bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                            : "bg-[var(--accent-pine)] text-white hover:bg-[var(--accent-pine-hover)]"
                        }`}
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        {added ? "Adicionado aos Desejos" : "+ Lista de Desejos"}
                      </button>
                      <a
                        href={rec.amazonUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)]"
                      >
                        <span>Ver na Amazon</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Swap Book Modal */}
      <ModalShell
        open={swapSlotIdx !== null}
        onClose={() => setSwapSlotIdx(null)}
        maxWidthClass="max-w-xl"
        title="Trocar livro da etapa"
        subtitle="Escolha outro título elegível sem alterar os demais livros da etapa atual"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-faint)]" />
            <input
              type="text"
              value={swapSearch}
              onChange={(e) => setSwapSearch(e.target.value)}
              placeholder="Buscar título, autor ou série..."
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-8 pr-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>
          <div className="max-h-80 space-y-1.5 overflow-y-auto thin-scroll pr-1">
            {swapCandidates.map((cand) => {
              const diff = computeBookDifficulty(cand);
              const { days } = calculateBookDays(cand, activeProfile.paginasPorDia);
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => void handleConfirmSwap(cand)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-serif-editorial truncate text-sm font-bold text-[var(--ink-primary)]">
                      {cand.title}
                    </div>
                    <div className="truncate text-[11px] text-[var(--ink-muted)]">
                      {cand.authors} · {isBookAcquired(cand) ? "Em casa" : "Desejo"} · {days}d
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-pine)]">
                    Nv.{diff.effectiveLevel}
                  </span>
                </button>
              );
            })}
            {swapCandidates.length === 0 && (
              <div className="py-6 text-center text-xs text-[var(--ink-muted)]">
                Nenhum outro livro elegível encontrado.
              </div>
            )}
          </div>
        </div>
      </ModalShell>

      {/* AI Batch / Spreadsheet Seed Modal */}
      <TrailScoringModal
        open={scoringModalOpen}
        onClose={() => setScoringModalOpen(false)}
        allBooks={allBooks}
        isSignedIn={isSignedIn}
        onMergeBook={onMergeBook}
        onApplyCuratedStarterStage={handleApplyCuratedStarterStage}
        onNotify={onNotify}
      />

      {/* Multi-Profile Manager Modal */}
      <ReaderProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        config={trailConfig}
        onSaveConfig={onSaveTrailConfig}
        onNotify={onNotify}
      />
    </div>
  );
}
