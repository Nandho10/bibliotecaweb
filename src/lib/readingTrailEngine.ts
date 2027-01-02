import { parsePageNumber } from "./bookUtils";
import {
  authorsLikelyMatch,
  compareWorkTitles,
  isBookAcquired,
  normalizeBookText,
  normalizeIsbn,
} from "./duplicateDetector";
import type {
  Book,
  ProfileBookStatus,
  ReaderProfile,
  ReadingTrailConfig,
  StageBookRole,
  TrailCategory,
  TrailStage,
  TrailStageAdjustment,
  TrailStageBook,
} from "../types/book";

export interface TrailLevelMeta {
  level: number;
  shortLabel: string;
  label: string;
  pointsRange: string;
  description: string;
}

export const TRAIL_LEVELS: TrailLevelMeta[] = [
  {
    level: 1,
    shortLabel: "Porta de entrada",
    label: "1 · Porta de entrada",
    pointsRange: "0–2 pts",
    description: "Leitura ágil, linguagem atual e estrutura direta para embalar o hábito.",
  },
  {
    level: 2,
    shortLabel: "Pegando ritmo",
    label: "2 · Pegando ritmo",
    pointsRange: "3–4 pts",
    description: "Enredos envolventes com um pouco mais de extensão ou camadas temáticas.",
  },
  {
    level: 3,
    shortLabel: "Ganhando fôlego",
    label: "3 · Ganhando fôlego",
    pointsRange: "5–6 pts",
    description: "Clássicos acessíveis e obras contemporâneas que pedem mais atenção.",
  },
  {
    level: 4,
    shortLabel: "Primeiros clássicos e densos",
    label: "4 · Primeiros clássicos e livros densos",
    pointsRange: "7–8 pts",
    description: "Prosa mais elaborada, maior fôlego e temas profundos.",
  },
  {
    level: 5,
    shortLabel: "Leitor maduro",
    label: "5 · Leitor maduro",
    pointsRange: "9–10 pts",
    description: "Estrutura complexa, múltiplas vozes ou forte carga filosófica e histórica.",
  },
  {
    level: 6,
    shortLabel: "Grandes desafios",
    label: "6 · Grandes desafios",
    pointsRange: "11–13 pts",
    description: "Obras monumentais, linguagem arcaica/em verso ou alta experimentação.",
  },
];

export const STANDARD_MATURITY_ALERTS = [
  "Violência",
  "Sexo",
  "Suicídio",
  "Terror intenso",
  "Drogas",
  "Linguagem explícita",
] as const;

export const LINGUAGEM_RUBRIC = [
  { score: 0, label: "0 · Atual e simples", hint: "Vocabulário cotidiano, leitura fluida." },
  { score: 1, label: "1 · Clara e cuidada", hint: "Prosa moderna literária, acessível." },
  { score: 2, label: "2 · Clássica / formal", hint: "Século XIX ou tradução mais rebuscada." },
  { score: 3, label: "3 · Muito elaborada", hint: "Rica em metáforas, regionalismos ou sintaxe densa." },
  { score: 4, label: "4 · Arcaica ou em verso", hint: "Epopeia, verso clássico ou português/estilo antigo." },
] as const;

export const ESTRUTURA_RUBRIC = [
  { score: 0, label: "0 · Linear", hint: "Narrativa direta, começo-meio-fim claro." },
  { score: 1, label: "1 · Alguns desvios", hint: "Flashbacks ou dois pontos de vista." },
  { score: 2, label: "2 · Múltiplas vozes", hint: "Vários narradores, saltos temporais ou subtramas." },
  { score: 3, label: "3 · Fragmentada / experimental", hint: "Fluxo de consciência, metalinguagem ou estrutura complexa." },
] as const;

export const DENSIDADE_RUBRIC = [
  { score: 0, label: "0 · Entretenimento", hint: "Aventura, mistério ou diversão direta." },
  { score: 1, label: "1 · Reflexão leve", hint: "Temas humanos acessíveis sem peso excessivo." },
  { score: 2, label: "2 · Temas densos", hint: "Psicologia profunda, crítica social ou peso histórico." },
  { score: 3, label: "3 · Filosófica / exige contexto", hint: "Alta carga filosófica, política ou referencial." },
] as const;

export const GOOD_GRADES = new Set(["S", "A", "B", "5", "4", "3"]);
export const DEFAULT_ESTIMATED_PAGES = 300;
export const LONG_BOOK_THRESHOLD = 500;
export const STAGE_SIZE = 5;

export function getLevelMeta(level: number): TrailLevelMeta {
  const clamped = Math.max(1, Math.min(6, Math.round(level)));
  return TRAIL_LEVELS[clamped - 1];
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function createDefaultReadingTrailConfig(): ReadingTrailConfig {
  const today = getTodayISO();
  return {
    activeProfileId: "principal",
    profiles: [
      {
        id: "principal",
        name: "Meu Perfil",
        isPrimary: true,
        nivelAtual: 1,
        paginasPorDia: 15,
        dataInicio: today,
        idade: null,
        alertMode: "alerta",
        blockedAlerts: ["Violência", "Sexo", "Suicídio"],
        onlyOwnedInStage: true,
        activeStage: null,
        completedStages: [],
        profileBookStates: {},
      },
    ],
  };
}

/** Step 2: Automatic Extension score from page count (0..3). */
export function computeExtensionPoints(pages: unknown): { points: number; pagesNum: number; estimated: boolean } {
  const pagesNum = parsePageNumber(pages);
  if (pagesNum <= 0) {
    return { points: 1, pagesNum: 0, estimated: true };
  }
  if (pagesNum <= 200) return { points: 0, pagesNum, estimated: false };
  if (pagesNum <= 350) return { points: 1, pagesNum, estimated: false };
  if (pagesNum <= 600) return { points: 2, pagesNum, estimated: false };
  return { points: 3, pagesNum, estimated: false };
}

export function pointsToLevel(points: number): number {
  if (points <= 2) return 1;
  if (points <= 4) return 2;
  if (points <= 6) return 3;
  if (points <= 8) return 4;
  if (points <= 10) return 5;
  return 6;
}

export interface BookDifficultyResult {
  extensionPoints: number;
  pagesNum: number;
  pagesEstimated: boolean;
  totalPoints: number | null;
  calculatedLevel: number | null;
  manualLevel: number | null;
  effectiveLevel: number;
  source: "manual" | "calculated" | "unscored";
  isScored: boolean;
}

/** Step 2: Full difficulty score & level calculation for a book. */
export function computeBookDifficulty(book: Book): BookDifficultyResult {
  const ext = computeExtensionPoints(book.pages);
  const manual =
    typeof book.trilha_nivel_manual === "number" &&
    book.trilha_nivel_manual >= 1 &&
    book.trilha_nivel_manual <= 6
      ? Math.round(book.trilha_nivel_manual)
      : null;

  const hasCriteria =
    typeof book.trilha_linguagem === "number" &&
    typeof book.trilha_estrutura === "number" &&
    typeof book.trilha_densidade === "number";

  const totalPoints = hasCriteria
    ? Math.max(0, Math.min(4, book.trilha_linguagem!)) +
      Math.max(0, Math.min(3, book.trilha_estrutura!)) +
      Math.max(0, Math.min(3, book.trilha_densidade!)) +
      ext.points
    : null;

  const calculatedLevel = totalPoints !== null ? pointsToLevel(totalPoints) : null;

  if (manual !== null) {
    return {
      extensionPoints: ext.points,
      pagesNum: ext.pagesNum,
      pagesEstimated: ext.estimated,
      totalPoints,
      calculatedLevel,
      manualLevel: manual,
      effectiveLevel: manual,
      source: "manual",
      isScored: true,
    };
  }

  if (calculatedLevel !== null) {
    return {
      extensionPoints: ext.points,
      pagesNum: ext.pagesNum,
      pagesEstimated: ext.estimated,
      totalPoints,
      calculatedLevel,
      manualLevel: null,
      effectiveLevel: calculatedLevel,
      source: "calculated",
      isScored: true,
    };
  }

  // Fallback estimate for unscored books (clearly marked source: "unscored")
  const genreLower = (book.genre || "").toLowerCase();
  let estPoints = ext.points + 2; // baseline ~level 2-3
  if (genreLower.includes("infanto") || genreLower.includes("fábula") || genreLower.includes("fabula")) {
    estPoints = ext.points + 1;
  } else if (
    genreLower.includes("filosofia") ||
    genreLower.includes("épico") ||
    genreLower.includes("epico") ||
    genreLower.includes("acadêmico") ||
    genreLower.includes("poesia")
  ) {
    estPoints = ext.points + 6;
  } else if (genreLower.includes("ensaio") || genreLower.includes("teatro")) {
    estPoints = ext.points + 4;
  }

  return {
    extensionPoints: ext.points,
    pagesNum: ext.pagesNum,
    pagesEstimated: ext.estimated,
    totalPoints: null,
    calculatedLevel: null,
    manualLevel: null,
    effectiveLevel: pointsToLevel(estPoints),
    source: "unscored",
    isScored: false,
  };
}

/** Auto-detect category when book.trilha_categoria is not explicitly overridden. */
const CONSULTA_TITLE_RE =
  /\b(dicion[aá]rio|atlas|gram[aá]tica|enciclop[eé]dia|guia\s+hbo|b[ií]blia\s+sagrada|manual\s+de|investidor\s+inteligente|psicologia\s+financeira|mente\s+milion[aá]ria|como\s+escrever\s+boas\s+notas|fixe\s+o\s+conhecimento|vitalize\s+seu\s+c[eé]rebro|arte\s+de\s+gastar\s+dinheiro)\b/i;

export function resolveBookTrailCategory(book: Book): TrailCategory {
  if (book.trilha_categoria === "infantil" || book.trilha_categoria === "consulta") {
    return book.trilha_categoria;
  }
  // If user explicitly scored the book, respect "trilha"
  if (
    book.trilha_categoria === "trilha" &&
    (book.trilha_nivel_manual !== null || book.trilha_linguagem !== null)
  ) {
    return "trilha";
  }
  const title = book.title || "";
  if (CONSULTA_TITLE_RE.test(title)) return "consulta";
  const genreLower = (book.genre || "").toLowerCase();
  if (genreLower.includes("referência") || genreLower.includes("referencia") || genreLower.includes("dicionário")) {
    return "consulta";
  }
  return "trilha";
}

/** Profile-aware reading status & grade for any book. */
export function getBookStateForProfile(
  book: Book,
  profile: ReaderProfile
): { status: ProfileBookStatus; nota: string } {
  if (profile.isPrimary) {
    const rawStatus = (book.status || "").trim().toLowerCase();
    let status: ProfileBookStatus = "pendente";
    if (rawStatus === "lido") status = "lido";
    else if (rawStatus === "lendo") status = "lendo";
    else if (rawStatus === "abandonado" || rawStatus === "abandonada") status = "abandonado";
    return { status, nota: (book.nota || "").trim().toUpperCase() };
  }

  const saved = profile.profileBookStates?.[book.id];
  return {
    status: saved?.status || "pendente",
    nota: (saved?.nota || "").trim().toUpperCase(),
  };
}

export function isGoodGrade(nota: string | undefined | null): boolean {
  const c = String(nota || "").trim().toUpperCase().charAt(0);
  return GOOD_GRADES.has(c);
}

/** Check if a book's maturity alerts trigger a warning or block for this profile. */
export function evaluateMaturityAlerts(
  book: Book,
  profile: ReaderProfile
): { matchingAlerts: string[]; blocked: boolean } {
  const alerts = (book.trilha_alertas || []).filter(Boolean);
  if (alerts.length === 0) return { matchingAlerts: [], blocked: false };

  const blockedSet = new Set(profile.blockedAlerts.map((a) => normalizeBookText(a)));
  const matching =
    blockedSet.size > 0
      ? alerts.filter((a) => blockedSet.has(normalizeBookText(a)))
      : alerts;

  const isYoung = profile.idade !== null && profile.idade < 16;
  const shouldBlock =
    matching.length > 0 && (profile.alertMode === "bloquear" || (isYoung && profile.alertMode !== "alerta"));

  return {
    matchingAlerts: matching.length > 0 ? matching : alerts,
    blocked: shouldBlock,
  };
}

function getWorkDedupeKey(book: Book): string {
  const normIsbn = normalizeIsbn(book.isbn);
  if (normIsbn) return `isbn:${normIsbn}`;
  return `title:${normalizeBookText(book.title)}`;
}

export interface FilteredTrailPool {
  eligibleOwned: Book[];
  eligibleWishlist: Book[];
  currentlyReading: Book[];
  infantilBooks: Book[];
  consultaBooks: Book[];
  blockedByMaturity: Book[];
  removedDuplicatesCount: number;
}

/**
 * Step 1: Filter library for a reader profile.
 * - Keeps unread, non-reading, non-abandoned books
 * - Removes repeated editions (also excludes other editions of already read/reading/abandoned works)
 * - Separates infantil and consulta books
 * - Applies profile maturity blocking if enabled
 */
export function filterLibraryForTrail(allBooks: Book[], profile: ReaderProfile): FilteredTrailPool {
  const infantilBooks: Book[] = [];
  const consultaBooks: Book[] = [];
  const currentlyReading: Book[] = [];
  const blockedByMaturity: Book[] = [];

  // Identify all works that are already read, reading, or abandoned for this profile
  const finishedOrActiveWorks: Book[] = [];
  for (const b of allBooks) {
    const st = getBookStateForProfile(b, profile).status;
    if (st === "lendo") {
      currentlyReading.push(b);
      finishedOrActiveWorks.push(b);
    } else if (st === "lido" || st === "abandonado") {
      finishedOrActiveWorks.push(b);
    }
  }

  const isSameWorkAsAny = (candidate: Book, list: Book[]): boolean => {
    const cIsbn = normalizeIsbn(candidate.isbn);
    for (const ref of list) {
      if (ref.id === candidate.id) return true;
      const rIsbn = normalizeIsbn(ref.isbn);
      if (cIsbn && rIsbn && cIsbn === rIsbn) return true;
      if (compareWorkTitles(candidate.title, ref.title) && authorsLikelyMatch(candidate.authors, ref.authors)) {
        return true;
      }
    }
    return false;
  };

  // Separate extras & collect candidate unread books
  const rawUnread: Book[] = [];
  for (const b of allBooks) {
    const cat = resolveBookTrailCategory(b);
    if (cat === "infantil") {
      infantilBooks.push(b);
      continue;
    }
    if (cat === "consulta") {
      consultaBooks.push(b);
      continue;
    }
    const st = getBookStateForProfile(b, profile).status;
    if (st !== "pendente") continue;

    // Exclude duplicate editions of works already read/reading/abandoned
    if (isSameWorkAsAny(b, finishedOrActiveWorks)) continue;

    rawUnread.push(b);
  }

  // Deduplicate repeated editions among unread books, keeping the best edition
  const editionScore = (b: Book): number => {
    let s = 0;
    if (isBookAcquired(b)) s += 100;
    const diff = computeBookDifficulty(b);
    if (diff.isScored) s += 30;
    if (parsePageNumber(b.pages) > 0) s += 15;
    if (b.cover_url) s += 10;
    if (b.synopsis) s += 5;
    return s;
  };

  const sortedUnread = [...rawUnread].sort((a, b) => editionScore(b) - editionScore(a));
  const uniqueUnread: Book[] = [];
  const seenKeys = new Set<string>();
  let removedDuplicatesCount = 0;

  for (const b of sortedUnread) {
    const key = getWorkDedupeKey(b);
    if (seenKeys.has(key) || isSameWorkAsAny(b, uniqueUnread)) {
      removedDuplicatesCount++;
      continue;
    }
    seenKeys.add(key);
    uniqueUnread.push(b);
  }

  const eligibleOwned: Book[] = [];
  const eligibleWishlist: Book[] = [];

  for (const b of uniqueUnread) {
    const { blocked } = evaluateMaturityAlerts(b, profile);
    if (blocked) {
      blockedByMaturity.push(b);
      continue;
    }
    if (isBookAcquired(b)) eligibleOwned.push(b);
    else eligibleWishlist.push(b);
  }

  return {
    eligibleOwned,
    eligibleWishlist,
    currentlyReading,
    infantilBooks,
    consultaBooks,
    blockedByMaturity,
    removedDuplicatesCount,
  };
}

/**
 * Checks whether a book is blocked by an earlier unread volume in the same series.
 * `virtuallyCompletedIds` allows multi-stage future projection to unlock Volume 2
 * after Volume 1 is placed in an earlier projected stage.
 */
function isSeriesPrerequisiteMet(
  book: Book,
  allBooks: Book[],
  profile: ReaderProfile,
  virtuallyCompletedIds: Set<string>
): boolean {
  const serieKey = normalizeBookText(book.trilha_serie);
  const order = book.trilha_serie_ordem;
  if (!serieKey || order === null || order === undefined || order <= 1) return true;

  for (const other of allBooks) {
    if (other.id === book.id) continue;
    if (normalizeBookText(other.trilha_serie) !== serieKey) continue;
    const otherOrder = other.trilha_serie_ordem;
    if (otherOrder === null || otherOrder === undefined || otherOrder >= order) continue;

    // Earlier volume exists in catalog: must be read, abandoned, or virtually completed
    if (virtuallyCompletedIds.has(other.id)) continue;
    const st = getBookStateForProfile(other, profile).status;
    if (st === "lido" || st === "abandonado") continue;
    return false;
  }
  return true;
}

/** Build the 5 target slot specifications for a given reader level (1..6). */
export function getTargetSlotsForLevel(readerLevel: number): Array<{ role: StageBookRole; level: number }> {
  const L = Math.max(1, Math.min(6, Math.round(readerLevel)));
  if (L === 1) {
    return [
      { role: "atual", level: 1 },
      { role: "atual", level: 1 },
      { role: "atual", level: 1 },
      { role: "desafio", level: 2 },
      { role: "atual", level: 1 },
    ];
  }
  if (L === 6) {
    return [
      { role: "respiro", level: 5 },
      { role: "atual", level: 6 },
      { role: "atual", level: 6 },
      { role: "atual", level: 6 },
      { role: "atual", level: 6 },
    ];
  }
  return [
    { role: "respiro", level: L - 1 },
    { role: "atual", level: L },
    { role: "atual", level: L },
    { role: "desafio", level: L + 1 },
    { role: "atual", level: L },
  ];
}

function getCandidateSortScore(book: Book, targetLevel: number, preferOwned: boolean): number {
  const diff = computeBookDifficulty(book);
  const owned = isBookAcquired(book);
  const pages = parsePageNumber(book.pages) || DEFAULT_ESTIMATED_PAGES;
  let score = 0;

  if (preferOwned && owned) score += 10000;
  // Exact level match is top priority after ownership
  score -= Math.abs(diff.effectiveLevel - targetLevel) * 500;
  // Prefer explicitly scored books over unscored guesses
  if (diff.isScored) score += 200;
  // Prefer books with a curated "Por que agora" note
  if (book.trilha_porque_agora) score += 60;
  // Prefer shorter/snappier books first within same level for momentum
  score -= Math.min(pages, 1500) * 0.05;
  return score;
}

function sameAuthorForTrail(a: string | undefined, b: string | undefined): boolean {
  const cleanA = (a || "").trim();
  const cleanB = (b || "").trim();
  if (!cleanA || !cleanB) return false;
  const normA = normalizeBookText(cleanA);
  const normB = normalizeBookText(cleanB);
  if (normA === normB) return true;
  // Only defer to fuzzy token matching when both sides have real multi-char surname tokens
  const hasRealTokens = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .some((t) => t.length >= 3 && t !== "autor" && t !== "autores" && t !== "varios");
  if (!hasRealTokens(cleanA) || !hasRealTokens(cleanB)) return false;
  return authorsLikelyMatch(cleanA, cleanB);
}

/**
 * Step 3: Build a 5-book stage following all rules:
 * - 3 at current level, 1 one level below (respiro), 1 one level above (desafio); extremes filled with current
 * - Prioritize owned books (at home)
 * - Respect series order
 * - Avoid repeating author in the stage
 * - Max 1 book with >500 pages per stage
 */
export function buildStageBooks(params: {
  readerLevel: number;
  pool: Book[];
  allBooks: Book[];
  profile: ReaderProfile;
  excludeBookIds?: Set<string>;
  avoidBookIds?: Set<string>;
  virtuallyCompletedIds?: Set<string>;
  preferOwned?: boolean;
  randomize?: boolean;
}): TrailStageBook[] {
  const {
    readerLevel,
    pool,
    allBooks,
    profile,
    excludeBookIds = new Set<string>(),
    avoidBookIds = new Set<string>(),
    virtuallyCompletedIds = new Set<string>(),
    preferOwned = true,
    randomize = false,
  } = params;

  const slots = getTargetSlotsForLevel(readerLevel);
  const chosen: Array<{ book: Book; role: StageBookRole; targetLevel: number }> = [];
  const usedIds = new Set<string>(excludeBookIds);
  const usedSeries = new Set<string>();
  let bigBooksCount = 0;
  const jitterById = new Map<string, number>();
  if (randomize) {
    for (const b of pool) {
      jitterById.set(b.id, Math.random() * 140);
    }
  }

  const isAuthorUsed = (book: Book): boolean => {
    if (!book.authors?.trim()) return false;
    return chosen.some((c) => sameAuthorForTrail(c.book.authors, book.authors));
  };

  for (const slot of slots) {
    // Progressive relaxation passes so we always honor strict rules first
    const passes: Array<{ exactLevel: boolean; enforceNoAuthorDup: boolean; enforceBigLimit: boolean }> = [
      { exactLevel: true, enforceNoAuthorDup: true, enforceBigLimit: true },
      { exactLevel: false, enforceNoAuthorDup: true, enforceBigLimit: true },
      { exactLevel: false, enforceNoAuthorDup: true, enforceBigLimit: false },
      { exactLevel: false, enforceNoAuthorDup: false, enforceBigLimit: false },
    ];

    let picked: Book | null = null;

    for (const pass of passes) {
      const candidates = pool.filter((b) => {
        if (usedIds.has(b.id)) return false;
        const diff = computeBookDifficulty(b);
        if (pass.exactLevel && diff.effectiveLevel !== slot.level) return false;
        if (pass.enforceBigLimit && bigBooksCount >= 1 && parsePageNumber(b.pages) > LONG_BOOK_THRESHOLD) {
          return false;
        }
        if (pass.enforceNoAuthorDup && isAuthorUsed(b)) return false;
        // Series rule: prerequisite met & don't put two volumes of the same series in the same stage
        const sKey = normalizeBookText(b.trilha_serie);
        if (sKey && usedSeries.has(sKey)) return false;
        if (!isSeriesPrerequisiteMet(b, allBooks, profile, virtuallyCompletedIds)) return false;
        return true;
      });

      if (candidates.length > 0) {
        const rankCandidate = (b: Book) => {
          let score = getCandidateSortScore(b, slot.level, preferOwned);
          if (avoidBookIds.has(b.id)) score -= 350;
          if (randomize) score += jitterById.get(b.id) || 0;
          return score;
        };
        candidates.sort((a, b) => rankCandidate(b) - rankCandidate(a));
        picked = candidates[0];
        break;
      }
    }

    if (picked) {
      usedIds.add(picked.id);
      const sKey = normalizeBookText(picked.trilha_serie);
      if (sKey) usedSeries.add(sKey);
      if (parsePageNumber(picked.pages) > LONG_BOOK_THRESHOLD) bigBooksCount++;
      chosen.push({
        book: picked,
        role: slot.role,
        targetLevel: slot.level,
      });
    }
  }

  return chosen.map((c) => {
    const entry: TrailStageBook = {
      bookId: c.book.id,
      role: c.role,
      targetLevel: c.targetLevel,
    };
    if (c.book.trilha_porque_agora) {
      entry.reason = c.book.trilha_porque_agora;
    }
    return entry;
  });
}

/**
 * Step 4: Evaluate stage results & compute level adjustment.
 * - >= 2 abandoned -> level - 1 (min 1)
 * - >= 4 finished with good grades (S/A/B) -> level + 1 (max 6)
 * - otherwise -> stay at same level
 */
export function evaluateStageAdjustment(
  stage: TrailStage,
  booksById: Map<string, Book>,
  profile: ReaderProfile
): TrailStageAdjustment & { resolvedCount: number; totalCount: number; readyToFinish: boolean } {
  let finishedCount = 0;
  let goodCount = 0;
  let abandonedCount = 0;

  for (const item of stage.books) {
    const book = booksById.get(item.bookId);
    if (!book) continue;
    const st = getBookStateForProfile(book, profile);
    if (st.status === "lido") {
      finishedCount++;
      if (isGoodGrade(st.nota)) goodCount++;
    } else if (st.status === "abandonado") {
      abandonedCount++;
    }
  }

  const totalCount = stage.books.length;
  const resolvedCount = finishedCount + abandonedCount;
  const previousLevel = stage.readerLevel;
  let nextLevel = previousLevel;
  let direction: "up" | "down" | "same" = "same";
  let reason = "Permanece no mesmo nível para consolidar o ritmo.";

  if (abandonedCount >= 2) {
    nextLevel = Math.max(1, previousLevel - 1);
    direction = nextLevel < previousLevel ? "down" : "same";
    reason =
      nextLevel < previousLevel
        ? `${abandonedCount} livros abandonados na etapa → desce para o Nível ${nextLevel}.`
        : `${abandonedCount} livros abandonados, já no nível mínimo (Nível 1).`;
  } else if (goodCount >= 4) {
    nextLevel = Math.min(6, previousLevel + 1);
    direction = nextLevel > previousLevel ? "up" : "same";
    reason =
      nextLevel > previousLevel
        ? `${goodCount} de ${totalCount} concluídos com notas boas (S/A/B) → sobe para o Nível ${nextLevel}!`
        : `${goodCount} de ${totalCount} concluídos com notas boas — já no nível máximo (Nível 6)!`;
  } else {
    reason = `${goodCount} com nota boa (S/A/B), ${abandonedCount} abandonado(s) → permanece no Nível ${previousLevel}.`;
  }

  return {
    previousLevel,
    nextLevel,
    direction,
    reason,
    goodCount,
    finishedCount,
    abandonedCount,
    resolvedCount,
    totalCount,
    readyToFinish: totalCount > 0 && resolvedCount >= totalCount,
  };
}

/** Date & Days Forecast matching Excel formulas:
 *  Days = ROUNDUP(pages / pagesPerDay, 0)
 *  FinishDate = startDate + cumulativeDays - 1
 */
export function calculateBookDays(book: Book, pagesPerDay: number): { days: number; pagesUsed: number; estimated: boolean } {
  const safePpd = Math.max(1, Math.round(pagesPerDay || 15));
  const rawPages = parsePageNumber(book.pages);
  const estimated = rawPages <= 0;
  const pagesUsed = estimated ? DEFAULT_ESTIMATED_PAGES : rawPages;
  return {
    days: Math.max(1, Math.ceil(pagesUsed / safePpd)),
    pagesUsed,
    estimated,
  };
}

export function addDaysToISODate(isoDate: string, daysToAdd: number): Date {
  const [y, m, d] = (isoDate || getTodayISO()).split("-").map((n) => parseInt(n, 10));
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + daysToAdd);
  return dt;
}

export function formatDateBR(date: Date): string {
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

export interface ScheduledTrailRow {
  order: number;
  stageNumber: number;
  book: Book;
  role: StageBookRole;
  difficulty: BookDifficultyResult;
  days: number;
  pagesUsed: number;
  pagesEstimated: boolean;
  cumulativeDays: number;
  finishDate: Date;
  finishDateBR: string;
  reason?: string;
}

export interface ProjectedStageGroup {
  stageNumber: number;
  assumedLevel: number;
  rows: ScheduledTrailRow[];
  totalDays: number;
  endDateBR: string;
}

/**
 * Projects sequential 5-book stages over a pool of books (used for "Já temos" and "Lista de desejos" tabs),
 * carrying forward cumulative days & dates just like the Excel workbook!
 */
export function projectFutureStages(params: {
  pool: Book[];
  allBooks: Book[];
  profile: ReaderProfile;
  startingStageNumber: number;
  startingLevel: number;
  startDateISO: string;
  initialCumulativeDays: number;
  initialOrder: number;
  excludeBookIds: Set<string>;
  maxStages?: number;
}): {
  stages: ProjectedStageGroup[];
  endCumulativeDays: number;
  endOrder: number;
} {
  const {
    pool,
    allBooks,
    profile,
    startingStageNumber,
    startingLevel,
    startDateISO,
    initialCumulativeDays,
    initialOrder,
    excludeBookIds,
    maxStages = 40,
  } = params;

  const booksById = new Map(allBooks.map((b) => [b.id, b]));
  const remainingIds = new Set(pool.map((b) => b.id));
  for (const ex of excludeBookIds) remainingIds.delete(ex);

  const usedIds = new Set<string>(excludeBookIds);
  const virtuallyCompleted = new Set<string>(excludeBookIds);
  const stages: ProjectedStageGroup[] = [];

  let cumDays = initialCumulativeDays;
  let order = initialOrder;
  let stageNum = startingStageNumber;
  let assumedLevel = startingLevel;

  for (let i = 0; i < maxStages; i++) {
    const remainingPool = pool.filter((b) => remainingIds.has(b.id));
    if (remainingPool.length === 0) break;

    const stageItems = buildStageBooks({
      readerLevel: assumedLevel,
      pool: remainingPool,
      allBooks,
      profile,
      excludeBookIds: usedIds,
      virtuallyCompletedIds: virtuallyCompleted,
      preferOwned: true,
    });

    if (stageItems.length === 0) break;

    const rows: ScheduledTrailRow[] = [];
    let stageDays = 0;

    for (const item of stageItems) {
      const book = booksById.get(item.bookId);
      if (!book) continue;
      usedIds.add(book.id);
      remainingIds.delete(book.id);
      virtuallyCompleted.add(book.id);

      const { days, pagesUsed, estimated } = calculateBookDays(book, profile.paginasPorDia);
      cumDays += days;
      stageDays += days;
      const finishDate = addDaysToISODate(startDateISO, cumDays - 1);
      rows.push({
        order: order++,
        stageNumber: stageNum,
        book,
        role: item.role,
        difficulty: computeBookDifficulty(book),
        days,
        pagesUsed,
        pagesEstimated: estimated,
        cumulativeDays: cumDays,
        finishDate,
        finishDateBR: formatDateBR(finishDate),
        reason: item.reason,
      });
    }

    if (rows.length === 0) break;

    stages.push({
      stageNumber: stageNum,
      assumedLevel,
      rows,
      totalDays: stageDays,
      endDateBR: rows[rows.length - 1].finishDateBR,
    });

    stageNum++;
    // For long-term forecast projection, gradually advance assumed level every 2 stages up to 6
    if (i % 2 === 1 && assumedLevel < 6) {
      assumedLevel++;
    }
  }

  return {
    stages,
    endCumulativeDays: cumDays,
    endOrder: order,
  };
}
