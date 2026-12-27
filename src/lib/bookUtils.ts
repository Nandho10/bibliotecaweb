import type { Book, ReadingSession } from "../types/book";

export const STANDARD_LITERARY_GENRES: string[] = [
  "Romance",
  "Contos & Novelas",
  "Crônica",
  "Poesia (Lírico)",
  "Épico & Epopeia",
  "Teatro & Drama (Tragédia/Comédia)",
  "Filosofia & Pensamento",
  "Ensaio & Crítica",
  "Literatura Fantástica",
  "Literatura de Ficção Científica",
  "Literatura de Terror / Gótica",
  "Literatura Policial / de Mistério",
  "Literatura Histórica",
  "Literatura Regionalista",
  "Literatura de Viagem",
  "Literatura Engajada (de Combate)",
  "Literatura Didática / Moralizante (Fábulas)",
  "Literatura Confessional / Autoficção",
  "Literatura de Testemunho",
  "Literatura Infantojuvenil",
  "Literatura Marginal / Periférica",
  "Biografia & Memórias",
  "Acadêmico & Ciências Humanas",
  "Mitologia & Folclore",
];

export const HERANCA_ANO_CANONICAL: Record<number, string> = {
  1: "Ano 1 (2026) — Os Alicerces",
  2: "Ano 2 (2027) — O Grande Romance",
  3: "Ano 3 (2028) — Raízes Antigas e Mundo Moderno",
  4: "Ano 4 (2029) — Teatro, Brasil e Sombras",
  5: "Ano 5 (2030) — O Século XIX em Plenitude",
  6: "Ano 6 (2031) — Os Inklings e as Terras Altas da Fantasia",
  7: "Ano 7 (2032) — Sagas de Fantasia Moderna",
  8: "Ano 8 (2033) — Ficção Científica Fundamental",
  9: "Ano 9 (2034) — A Estante das Crianças",
  10: "Ano 10 (2035) — Mitologia do Mundo",
  11: "Ano 11 (2036) — Gótico e Terror Clássico",
  12: "Ano 12 (2037) — A Era de Ouro do Policial",
  13: "Ano 13 (2038) — Thriller, Espionagem e Crime Moderno",
  14: "Ano 14 (2039) — Mistério sem Fronteiras",
  15: "Ano 15 (2040) — Distopia, Guerra e Política",
  16: "Ano 16 (2041) — Machado e o Século XIX",
  17: "Ano 17 (2042) — Modernismo e o Romance de 30",
  18: "Ano 18 (2043) — Clarice, Érico e a Prosa Moderna",
  19: "Ano 19 (2044) — O Brasil Contemporâneo",
  20: "Ano 20 (2045) — Portugal e Lusofonia",
  21: "Ano 21 (2046) — Anglo-americano do Século XX",
  22: "Ano 22 (2047) — América Latina e Espanha",
  23: "Ano 23 (2048) — Rússia e França: o Restante dos Gigantes",
  24: "Ano 24 (2049) — Europa do Sul, Ásia e Oriente",
  25: "Ano 25 (2050) — Contemporâneos Consagrados",
  26: "Ano 26 (2051) — Filosofia e Fé",
  27: "Ano 27 (2052) — História e Civilizações",
  28: "Ano 28 (2053) — Ciência, Mente e Vida Prática",
  29: "Ano 29 (2054) — Teatro e Poesia Universal",
  30: "Ano 30 (2055) — Referência, Imagem e Prateleira da Família",
  31: "Ano 31 (2056) — O Romance Britânico Completo",
  32: "Ano 32 (2057) — Hardy, Austen e a Aventura Vitoriana",
  33: "Ano 33 (2058) — Aventura Clássica: Verne, Wells e Dumas",
  34: "Ano 34 (2059) — A Torre Negra e Ficção Científica Contemporânea",
  35: "Ano 35 (2060-2061) — O Fechamento do Círculo",
};

export interface HerancaPhaseMeta {
  id: string;
  title: string;
  shortTitle: string;
  years: string;
  yearRange: [number, number];
  target: number;
  desc: string;
}

export const HERANCA_PHASES_META: HerancaPhaseMeta[] = [
  {
    id: "Fase I",
    title: "Fase I — A Pedra Fundamental",
    shortTitle: "Pedra Fundamental",
    years: "Anos 1 a 5 (2026–2030)",
    yearRange: [1, 5],
    target: 120,
    desc: "O cânone inegociável: se a casa pegasse fogo e só pudesse salvar 120 livros, seriam estes.",
  },
  {
    id: "Fase II",
    title: "Fase II — Os Grandes Universos",
    shortTitle: "Grandes Universos",
    years: "Anos 6 a 10 (2031–2035)",
    yearRange: [6, 10],
    target: 120,
    desc: "A fantasia que nasceu de Tolkien, a ficção científica, a mitologia do mundo e a estante das crianças.",
  },
  {
    id: "Fase III",
    title: "Fase III — Sombras e Enigmas",
    shortTitle: "Sombras e Enigmas",
    years: "Anos 11 a 15 (2036–2040)",
    yearRange: [11, 15],
    target: 120,
    desc: "Terror, gótico, era de ouro do policial, espionagem e distopia.",
  },
  {
    id: "Fase IV",
    title: "Fase IV — Brasil e Língua Portuguesa",
    shortTitle: "Brasil e Lusofonia",
    years: "Anos 16 a 20 (2041–2045)",
    yearRange: [16, 20],
    target: 120,
    desc: "A biblioteca do idioma do seu filho e netos: de Machado de Assis a Portugal e lusofonia.",
  },
  {
    id: "Fase V",
    title: "Fase V — O Romance Universal",
    shortTitle: "Romance Universal",
    years: "Anos 21 a 25 (2046–2050)",
    yearRange: [21, 25],
    target: 120,
    desc: "A grande prosa do século XX ao contemporâneo por região e idioma.",
  },
  {
    id: "Fase VI",
    title: "Fase VI — Pensamento, História e Ciência",
    shortTitle: "Pensamento & Ciência",
    years: "Anos 26 a 30 (2051–2055)",
    yearRange: [26, 30],
    target: 120,
    desc: "Filosofia, fé, história, ciência, teatro, poesia, referência e HQs essenciais.",
  },
  {
    id: "Fase VII",
    title: "Fase VII — Coroamento & Vagas Livres",
    shortTitle: "Coroamento",
    years: "Anos 31 a 35 (2056–2061)",
    yearRange: [31, 35],
    target: 120,
    desc: "60 clássicos finais + 60 vagas livres para escolhas do herdeiro, novos clássicos e edições definitivas.",
  },
];

export const PAPEL_PRIORITY: Record<string, number> = {
  Pilar: 1,
  Prazer: 2,
  "Livro de Luxo": 3,
  "Aposta Recente": 4,
  "Vaga Livre": 5,
};

export const LUSOPHONE_COUNTRIES = new Set([
  "brasil",
  "portugal",
  "angola",
  "moçambique",
  "mocambique",
  "cabo verde",
  "guiné-bissau",
  "guine-bissau",
  "são tomé e príncipe",
  "sao tome e principe",
  "timor-leste",
]);

export function normalizeHerancaAno(val: unknown): string {
  if (!val) return "";
  const str = String(val).trim();
  const m = str.match(/Ano\s+(\d+)/i);
  if (m) {
    const num = parseInt(m[1], 10);
    if (HERANCA_ANO_CANONICAL[num]) return HERANCA_ANO_CANONICAL[num];
  }
  return str;
}

export function getBookHerancaYearNum(book: Pick<Book, "heranca_ano">): number | null {
  const m = String(book.heranca_ano || "").match(/Ano\s+(\d+)/i);
  return m ? parseInt(m[1], 10) : null;
}

export function isBookAcquiredInHeranca(book: Pick<Book, "aquisicao" | "status">): boolean {
  const aq = (book.aquisicao || "").trim().toLowerCase();
  return aq === "adquirido" || (!aq && (book.status === "Lido" || book.status === "Lendo"));
}

export function isHerancaBook(
  data: Record<string, unknown>,
  raw: Record<string, unknown> = {}
): boolean {
  if (!data) return false;
  if (
    data.heranca_fase ||
    data.heranca_ano ||
    data.heranca_papel ||
    data.heranca_ordem ||
    data.heranca_motivo
  ) {
    return true;
  }
  if (
    raw &&
    (raw["Fase do Plano"] ||
      raw["Papel no Plano"] ||
      raw["Ano do Plano"] ||
      raw["Ordem no Ano"] ||
      raw["Herança Fase"] ||
      raw["Herança Papel"])
  ) {
    return true;
  }
  return false;
}

export function getRaw(raw: Record<string, unknown> | undefined, possibleKeys: string[]): string {
  if (!raw) return "";
  for (const key of possibleKeys) {
    const val = raw[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val);
    }
  }
  return "";
}

export function parsePageNumber(pages: unknown): number {
  const m = String(pages ?? "").match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

export function isBookFieldEmpty(v: unknown): boolean {
  return v === null || v === undefined || String(v).trim() === "";
}

export function isForeignBook(book: Pick<Book, "pais">): boolean {
  const pais = String(book.pais || "").trim().toLowerCase();
  if (!pais) return true;
  return !LUSOPHONE_COUNTRIES.has(pais);
}

export function getNotaWeight(nota: unknown): number {
  if (!nota) return -1;
  const s = String(nota).trim().toUpperCase();
  if (s === "S" || s === "5") return 5;
  if (s === "A" || s === "4") return 4;
  if (s === "B" || s === "3") return 3;
  if (s === "C" || s === "2") return 2;
  if (s === "D" || s === "1") return 1;
  if (s === "E" || s === "0") return 0;
  return -1;
}

export function getTierMeta(nota: unknown): {
  letter: string;
  label: string;
  stars: number;
  tone: "gold" | "pine" | "slate" | "neutral" | "terracotta";
} | null {
  if (!nota) return null;
  const raw = String(nota).trim().toUpperCase();
  const c = raw.charAt(0);
  if (c === "S" || c === "5") return { letter: "S", label: "S — Livros da Vida", stars: 5, tone: "gold" };
  if (c === "A" || c === "4") return { letter: "A", label: "A — Essenciais", stars: 4, tone: "pine" };
  if (c === "B" || c === "3") return { letter: "B", label: "B — Boas Leituras", stars: 3, tone: "slate" };
  if (c === "C" || c === "2") return { letter: "C", label: "C — Passatempo", stars: 2, tone: "neutral" };
  if (c === "D" || c === "1") return { letter: "D", label: "D — Fracos", stars: 1, tone: "terracotta" };
  if (c === "E" || c === "0") return { letter: "E", label: "E — Esquecíveis", stars: 0, tone: "terracotta" };
  return null;
}

export function getFolioTheme(book: Pick<Book, "id" | "title" | "authors">): string {
  const themes = [
    "theme-burgundy",
    "theme-forest",
    "theme-oxford",
    "theme-terracotta",
    "theme-espresso",
    "theme-slate",
    "theme-olive",
  ];
  const seed = (book.title || "Sem Título") + (book.id || book.authors || "");
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return themes[Math.abs(hash) % themes.length];
}

export function getAmazonUrl(book: Pick<Book, "isbn" | "title" | "authors">): string {
  const cleanIsbn = (book.isbn || "").replace(/[^0-9X]/gi, "");
  if (cleanIsbn) {
    return `https://www.amazon.com.br/s?k=${cleanIsbn}`;
  }
  return `https://www.amazon.com.br/s?k=${encodeURIComponent(`${book.title} ${book.authors || ""}`.trim())}`;
}

export function calculateReadingStreak(sessions: ReadingSession[]): number {
  if (!sessions || sessions.length === 0) return 0;
  const dateSet = new Set(sessions.map((s) => s.date).filter(Boolean));
  if (dateSet.size === 0) return 0;

  const parseDate = (str: string) => {
    const [y, m, d] = str.split("-").map((n) => parseInt(n, 10));
    return new Date(y, m - 1, d);
  };

  const sortedDates = [...dateSet].sort().reverse();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const latestDate = parseDate(sortedDates[0]);
  const diffDays = Math.round((today.getTime() - latestDate.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays > 1) return 0;

  let streak = 1;
  let curr = latestDate;
  for (let i = 1; i < sortedDates.length; i++) {
    const prev = parseDate(sortedDates[i]);
    const dayStep = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    if (dayStep === 1) {
      streak++;
      curr = prev;
    } else {
      break;
    }
  }
  return streak;
}

export function getGamificationBadges(
  book: Book,
  sessions: ReadingSession[],
  currentPages: number,
  totalPages: number
) {
  const sessionCount = sessions.length;
  const maxPagesInOneDay = sessions.reduce(
    (max, s) => Math.max(max, parseInt(String(s.pages_read), 10) || 0),
    0
  );
  const pct = totalPages > 0 ? currentPages / totalPages : currentPages > 0 ? 0.5 : 0;
  const isFinished = book.status === "Lido" || (totalPages > 0 && currentPages >= totalPages);

  return [
    {
      id: "primeiro_passo",
      title: "Primeiro Passo",
      desc: "Registrou sua 1ª sessão de leitura nesta obra",
      unlocked: sessionCount >= 1,
    },
    {
      id: "meio_caminho",
      title: "Meio do Caminho",
      desc: "Alcançou 50% de leitura do livro",
      unlocked: pct >= 0.5,
    },
    {
      id: "maratonista",
      title: "Modo Foco",
      desc: "Leu 30 ou mais páginas em um único dia",
      unlocked: maxPagesInOneDay >= 30,
    },
    {
      id: "concluido",
      title: "Livro Conquistado",
      desc: "Chegou até a última página e finalizou o livro",
      unlocked: isFinished,
    },
  ];
}

export function formatCurrencyBRL(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "";
  const num =
    typeof value === "number"
      ? value
      : parseFloat(String(value).replace("R$", "").replace(/\s/g, "").replace(",", "."));
  if (Number.isNaN(num)) return "";
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const GENRE_SHORT_MAP: Record<string, string> = {
  "literatura de ficção científica": "Ficção Científica",
  "literatura de ficcao cientifica": "Ficção Científica",
  "literatura de terror / gótica": "Terror & Gótico",
  "literatura de terror / gotica": "Terror & Gótico",
  "literatura policial / de mistério": "Policial & Mistério",
  "literatura policial / de misterio": "Policial & Mistério",
  "literatura didática / moralizante (fábulas)": "Fábulas & Moral",
  "literatura didatica / moralizante (fabulas)": "Fábulas & Moral",
  "literatura infantojuvenil": "Infantojuvenil",
  "infanto juvenil": "Infantojuvenil",
  "infanto-juvenil": "Infantojuvenil",
  "literatura fantástica": "Fantasia",
  "literatura fantastica": "Fantasia",
  "literatura histórica": "Histórica",
  "literatura historica": "Histórica",
  "literatura regionalista": "Regionalista",
  "literatura de viagem": "Viagem",
  "literatura engajada (de combate)": "Engajada",
  "literatura confessional / autoficção": "Autoficção",
  "literatura confessional / autoficcao": "Autoficção",
  "literatura de testemunho": "Testemunho",
  "literatura marginal / periférica": "Marginal",
  "literatura marginal / periferica": "Marginal",
  "teatro & drama (tragédia/comédia)": "Teatro & Drama",
  "poesia (lírico)": "Poesia",
  "acadêmico & ciências humanas": "Ciências Humanas",
};

const PT_LOWER_WORDS = new Set(["de", "do", "da", "dos", "das", "e", "em", "a", "o", "as", "os", "para", "com", "por"]);
const PRESERVED_ACRONYMS = new Set(["HQ", "HQS", "RPG", "IA", "SCI-FI", "YA"]);

function toEditorialTitleCase(input: string): string {
  return input
    .split(/(\s+|\/|-)/)
    .map((token, idx) => {
      if (!token.trim() || token === "/" || token === "-") return token;
      const upper = token.toUpperCase();
      if (PRESERVED_ACRONYMS.has(upper)) return upper === "HQS" ? "HQs" : upper;
      const lower = token.toLocaleLowerCase("pt-BR");
      if (idx > 0 && PT_LOWER_WORDS.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
    })
    .join("");
}

/**
 * Pure display formatter for book genres (normalizes ALL-CAPS and shortens
 * verbose canonical labels without mutating stored Firestore data).
 */
export function formatDisplayGenre(raw: string | undefined | null): string {
  const clean = String(raw || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";

  const mapped = GENRE_SHORT_MAP[clean.toLocaleLowerCase("pt-BR")];
  if (mapped) return mapped;

  // Detect ALL-CAPS strings (e.g. "BIOGRAFIA", "TRUE CRIME", "CLÁSSICOS")
  const letters = clean.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  const isAllCaps = letters.length >= 3 && letters === letters.toLocaleUpperCase("pt-BR");
  if (isAllCaps) {
    return toEditorialTitleCase(clean);
  }
  return clean;
}

/**
 * Pure display formatter for publisher / imprint names (strips noisy legal
 * suffixes like "ENTRETENIMENTO LTDA ME" and normalizes ALL-CAPS strings).
 */
export function formatDisplayPublisher(raw: string | undefined | null): string {
  let clean = String(raw || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";

  const letters = clean.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  const isAllCaps = letters.length >= 4 && letters === letters.toLocaleUpperCase("pt-BR");

  // Strip trailing corporate legal jargon
  clean = clean
    .replace(/\b(ENTRETENIMENTO|COM[ÉE]RCIO\s+DE\s+LIVROS|DISTRIBUIDORA|E\s+PARTICIPA[ÇC][ÕO]ES)\b/gi, "")
    .replace(/\b(LTDA\.?|EIRELI|EPP|ME|S\/A|S\.A\.?)\b/gi, "")
    .replace(/[\s,\-–—]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!clean) return String(raw || "").trim();
  if (isAllCaps) {
    return toEditorialTitleCase(clean);
  }
  return clean;
}

/**
 * Strips markdown tokens & collapses whitespace for crisp 2-line card excerpts.
 */
export function cleanDisplaySynopsis(raw: string | undefined | null): string {
  return String(raw || "")
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
