import { STANDARD_LITERARY_GENRES, isHerancaBook } from "./bookUtils";
import type { Book } from "../types/book";

const ROMAN_MAP: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
};

const AUTHOR_STOPWORDS = new Set([
  "de",
  "da",
  "do",
  "dos",
  "das",
  "di",
  "del",
  "della",
  "van",
  "von",
  "la",
  "le",
  "el",
  "al",
  "et",
  "e",
  "jr",
  "junior",
  "filho",
  "neto",
  "pseudonimo",
  "autor",
  "autores",
  "varios",
  "classico",
  "anonimo",
  "tradicao",
]);

export function normalizeIsbn(isbn: string | null | undefined): string {
  const raw = String(isbn || "").trim();
  if (!raw) return "";
  // Reject corrupted spreadsheet scientific-notation strings like "9,78659E+12"
  if (/e\s*[+-]?\d+/i.test(raw)) return "";
  const clean = raw.toUpperCase().replace(/[^0-9X]/g, "");
  // Valid ISBN must be exactly 10 or 13 characters (ISBN-10 or ISBN-13)
  if (clean.length !== 10 && clean.length !== 13) return "";
  return clean;
}

export function normalizeBookText(str: string | null | undefined): string {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function stripAccentsLower(str: string | null | undefined): string {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Extracts explicit volume / part / book numbering (e.g. "vol. II", "parte 1", "tomo 3")
 * so distinct volumes of the same multi-volume work are NEVER flagged as duplicates.
 */
export function extractVolumeSignature(title: string | null | undefined): string {
  const s = stripAccentsLower(title);
  if (!s) return "";
  const m = s.match(/\b(?:vol(?:ume)?\.?|parte|pt\.?|livro|tomo|t\.?)\s*([0-9]+|[ivx]{1,4})\b/i);
  if (!m) return "";
  const raw = m[1].toLowerCase();
  return ROMAN_MAP[raw] || raw;
}

/**
 * Strips edition subtitles after clear delimiters (":", " - ", " – ", " — ", "(...)")
 * while keeping main titles intact (so sequels like "Fundação e Império" never match "Fundação").
 */
export function extractBaseTitleNormalized(title: string | null | undefined): string {
  const s = stripAccentsLower(title);
  if (!s) return "";
  const base = s
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .split(/\s*[:–—]\s*|\s+-\s+/)[0]
    .trim();
  return base.replace(/[^a-z0-9]/g, "");
}

function extractAuthorTokens(authors: string | null | undefined): string[] {
  const s = stripAccentsLower(authors);
  if (!s) return [];
  return s
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !AUTHOR_STOPWORDS.has(tok));
}

export function authorsLikelyMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const tokA = extractAuthorTokens(a);
  const tokB = extractAuthorTokens(b);
  // If either side has no meaningful author tokens (e.g. generic/empty), don't block an exact title match
  if (tokA.length === 0 || tokB.length === 0) return true;

  const setB = new Set(tokB);
  // Surname (last token) match is the strongest signal
  const lastA = tokA[tokA.length - 1];
  const lastB = tokB[tokB.length - 1];
  if (lastA === lastB) return true;
  if (setB.has(lastA) || tokA.includes(lastB)) return true;

  // Fallback: any significant token (>= 5 chars) overlap (handles "George Orwell (pseudônimo...)")
  return tokA.some((t) => t.length >= 5 && setB.has(t));
}

export type TitleMatchKind = "exact" | "subtitle" | null;

export function compareWorkTitles(titleA: string, titleB: string): TitleMatchKind {
  const normA = normalizeBookText(titleA);
  const normB = normalizeBookText(titleB);
  if (!normA || !normB || normA.length < 3 || normB.length < 3) return null;

  const volA = extractVolumeSignature(titleA);
  const volB = extractVolumeSignature(titleB);
  if (volA && volB && volA !== volB) return null;
  if ((volA && !volB) || (!volA && volB)) {
    // Only consider vol-vs-unvol a match if exact normalized title (which wouldn't happen)
    return null;
  }

  if (normA === normB) return "exact";

  const baseA = extractBaseTitleNormalized(titleA);
  const baseB = extractBaseTitleNormalized(titleB);
  // Require at least one title to be the bare base title (e.g., "David Copperfield" vs
  // "David Copperfield: Edição comentada..."). This prevents two distinct books that share
  // a series/author prefix (e.g., "Carl Sagan — Cosmos" vs "Carl Sagan — Contato" or
  // "O Tempo e o Vento: O Retrato, parte I" vs "O Tempo e o Vento: O Continente, parte I")
  // from ever colliding.
  if (baseA.length >= 5 && baseA === baseB && (normA === baseB || normB === baseA)) {
    return "subtitle";
  }

  return null;
}

export function isBookAcquired(book: Pick<Book, "aquisicao">): boolean {
  const aq = stripAccentsLower(book.aquisicao);
  return aq === "adquirido" || aq === "possui" || aq === "tenho";
}

export function isBookWishlist(book: Pick<Book, "aquisicao">): boolean {
  const aq = stripAccentsLower(book.aquisicao);
  return aq === "desejo" || aq === "wishlist" || aq === "lista de desejos" || aq === "";
}

export interface BookMatchCandidate {
  book: Book;
  reason: "same_isbn" | "same_work";
  titleMatch: TitleMatchKind;
  hasHeranca: boolean;
  isWishlist: boolean;
}

/**
 * Finds existing books in the library that match a book currently being added in BookFormModal.
 */
export function findMatchingBooksForForm(
  input: { isbn: string; title: string; authors: string },
  allBooks: Book[],
  excludeId?: string | null
): BookMatchCandidate[] {
  const cleanIsbn = normalizeIsbn(input.isbn);
  const cleanTitle = String(input.title || "").trim();
  const cleanAuthors = String(input.authors || "").trim();

  if (!cleanIsbn && cleanTitle.length < 3) return [];

  const matches: BookMatchCandidate[] = [];

  for (const b of allBooks) {
    if (excludeId && b.id === excludeId) continue;

    const bIsbn = normalizeIsbn(b.isbn);
    const sameIsbn = Boolean(cleanIsbn && bIsbn && cleanIsbn === bIsbn);
    const titleMatch = cleanTitle ? compareWorkTitles(cleanTitle, b.title) : null;
    const sameAuthor = authorsLikelyMatch(cleanAuthors, b.authors);
    const hasBothAuthors =
      extractAuthorTokens(cleanAuthors).length > 0 && extractAuthorTokens(b.authors).length > 0;

    // Require author match when both sides have authors; if user hasn't typed author yet, only match exact title
    const sameWork = Boolean(
      titleMatch && (hasBothAuthors ? sameAuthor : titleMatch === "exact")
    );

    if (sameIsbn || sameWork) {
      matches.push({
        book: b,
        reason: sameIsbn ? "same_isbn" : "same_work",
        titleMatch,
        hasHeranca: isHerancaBook(b as unknown as Record<string, unknown>),
        isWishlist: isBookWishlist(b),
      });
    }
  }

  // Sort: exact ISBN first, then Desejo + Herança, then Desejo, then Herança, then Adquirido
  const rank = (m: BookMatchCandidate) => {
    let score = 0;
    if (m.reason === "same_isbn") score += 100;
    if (m.isWishlist) score += 40;
    if (m.hasHeranca) score += 30;
    if (m.titleMatch === "exact") score += 10;
    return score;
  };
  matches.sort((a, b) => rank(b) - rank(a));
  return matches;
}

export interface DuplicatePair {
  id: string;
  primary: Book; // Record to KEEP (usually Herança / richer metadata / journal)
  duplicate: Book; // Record to MERGE into primary and DELETE
  kind: "safe" | "editions";
  reason: "same_isbn" | "wishlist_and_acquired" | "same_work_duplicate" | "multiple_editions";
  reasonLabel: string;
}

function primaryPriorityScore(b: Book): number {
  let score = 0;
  if (isHerancaBook(b as unknown as Record<string, unknown>)) score += 100;
  if (b.heranca_fase) score += 40;
  if (b.heranca_ano) score += 20;
  if (b.heranca_prioridade_personalizada !== "" && b.heranca_prioridade_personalizada !== undefined) {
    score += 15;
  }
  if ((b.reading_sessions?.length || 0) > 0) score += 50;
  if ((b.paginas_lidas || 0) > 0) score += 25;
  if (isBookAcquired(b)) score += 10;
  if (normalizeIsbn(b.isbn)) score += 5;
  return score;
}

/**
 * Scans allBooks for duplicate pairs, separating:
 * - "safe": same normalized ISBN OR wishlist/empty-ISBN paired with acquired copy (classic Herança split)
 * - "editions": multiple acquired copies with distinct ISBNs (e.g., collector editions of Drácula / O Hobbit)
 */
export function findDuplicatePairs(allBooks: Book[]): DuplicatePair[] {
  const pairs: DuplicatePair[] = [];
  const usedInSafePair = new Set<string>();

  // Pass 1: Same normalized ISBN (always a safe duplicate)
  const byIsbn = new Map<string, Book[]>();
  for (const b of allBooks) {
    const k = normalizeIsbn(b.isbn);
    if (!k) continue;
    if (!byIsbn.has(k)) byIsbn.set(k, []);
    byIsbn.get(k)!.push(b);
  }

  for (const [, group] of byIsbn.entries()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => primaryPriorityScore(b) - primaryPriorityScore(a));
    const primary = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      usedInSafePair.add(primary.id);
      usedInSafePair.add(dup.id);
      pairs.push({
        id: `${primary.id}__${dup.id}`,
        primary,
        duplicate: dup,
        kind: "safe",
        reason: "same_isbn",
        reasonLabel: "Mesmo ISBN (formato/hífen diferente)",
      });
    }
  }

  // Pass 2: Same work (title + author)
  const visitedPairs = new Set<string>();
  for (let i = 0; i < allBooks.length; i++) {
    for (let j = i + 1; j < allBooks.length; j++) {
      const a = allBooks[i];
      const b = allBooks[j];

      const pairKey = [a.id, b.id].sort().join("__");
      if (visitedPairs.has(pairKey)) continue;

      const isbnA = normalizeIsbn(a.isbn);
      const isbnB = normalizeIsbn(b.isbn);
      if (isbnA && isbnB && isbnA === isbnB) continue; // Already handled in Pass 1

      const titleMatch = compareWorkTitles(a.title, b.title);
      if (!titleMatch) continue;
      if (!authorsLikelyMatch(a.authors, b.authors)) continue;

      // Extra guard: if both have authors and neither shares a surname/token, skip (covered above)
      visitedPairs.add(pairKey);

      const sorted = [a, b].sort((x, y) => primaryPriorityScore(y) - primaryPriorityScore(x));
      const primary = sorted[0];
      const duplicate = sorted[1];

      const bothAcquiredWithDistinctIsbns =
        isBookAcquired(a) && isBookAcquired(b) && Boolean(isbnA && isbnB && isbnA !== isbnB);

      if (bothAcquiredWithDistinctIsbns) {
        pairs.push({
          id: `${primary.id}__${duplicate.id}`,
          primary,
          duplicate,
          kind: "editions",
          reason: "multiple_editions",
          reasonLabel: "Edições adquiridas com ISBNs diferentes",
        });
      } else {
        // Avoid chaining if duplicate already paired as safe
        if (usedInSafePair.has(duplicate.id)) continue;
        usedInSafePair.add(duplicate.id);
        const isWishlistSplit =
          (isBookWishlist(a) && isBookAcquired(b)) || (isBookWishlist(b) && isBookAcquired(a));
        pairs.push({
          id: `${primary.id}__${duplicate.id}`,
          primary,
          duplicate,
          kind: "safe",
          reason: isWishlistSplit ? "wishlist_and_acquired" : "same_work_duplicate",
          reasonLabel: isWishlistSplit
            ? "Desejo / Plano Herança + Novo exemplar adquirido"
            : "Mesma obra cadastrada duas vezes",
        });
      }
    }
  }

  return pairs;
}

const STATUS_RANK: Record<string, number> = {
  lido: 4,
  lendo: 3,
  aguardando: 2,
  wishlist: 1,
};

function pickBetterStatus(s1: string, s2: string): string {
  const r1 = STATUS_RANK[stripAccentsLower(s1)] || 0;
  const r2 = STATUS_RANK[stripAccentsLower(s2)] || 0;
  return r2 > r1 ? s2 : s1 || s2 || "Aguardando";
}

function pickBetterGenre(g1: string, g2: string): string {
  const stdSet = new Set(STANDARD_LITERARY_GENRES.map((g) => g.toLowerCase()));
  const c1 = String(g1 || "").trim();
  const c2 = String(g2 || "").trim();
  const in1 = c1 && stdSet.has(c1.toLowerCase());
  const in2 = c2 && stdSet.has(c2.toLowerCase());
  if (in1) return STANDARD_LITERARY_GENRES.find((g) => g.toLowerCase() === c1.toLowerCase()) || c1;
  if (in2) return STANDARD_LITERARY_GENRES.find((g) => g.toLowerCase() === c2.toLowerCase()) || c2;
  return c1 || c2;
}

function pickNonEmpty(...vals: Array<string | number | undefined | null>): string {
  for (const v of vals) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      return String(v).trim();
    }
  }
  return "";
}

/**
 * Builds a complete, lossless Firestore update payload combining `primary` (Herança/main)
 * and `duplicate` (newly bought/scanned physical edition).
 */
export function buildMergedBookPayload(primary: Book, duplicate: Book): Record<string, unknown> {
  // For physical edition metadata (ISBN, pages, publisher, cover, price, year, format),
  // prefer whichever record is Adquirido (or has an ISBN) over an empty Wishlist placeholder.
  const editionSrc =
    (isBookAcquired(duplicate) && !isBookAcquired(primary)) ||
    (normalizeIsbn(duplicate.isbn) && !normalizeIsbn(primary.isbn))
      ? duplicate
      : primary;
  const otherSrc = editionSrc.id === primary.id ? duplicate : primary;

  // Prefer title with richer subtitle if editionSrc has one; if same normalized title, prefer mixed-case over ALL CAPS
  const isAllCaps = (s: string) => s === s.toUpperCase() && s !== s.toLowerCase();
  let title = primary.title;
  if (normalizeBookText(editionSrc.title) !== normalizeBookText(primary.title)) {
    // e.g. "David Copperfield: Edição comentada e ilustrada" vs "David Copperfield"
    title = editionSrc.title.length >= primary.title.length ? editionSrc.title : primary.title;
  } else if (isAllCaps(primary.title) && !isAllCaps(duplicate.title)) {
    title = duplicate.title;
  }

  const aquisicao =
    isBookAcquired(primary) || isBookAcquired(duplicate)
      ? "Adquirido"
      : pickNonEmpty(primary.aquisicao, duplicate.aquisicao, "Desejo");

  const isbn = pickNonEmpty(editionSrc.isbn, otherSrc.isbn);
  const authors = pickNonEmpty(
    editionSrc.authors.length >= otherSrc.authors.length ? editionSrc.authors : otherSrc.authors,
    primary.authors,
    duplicate.authors
  );
  const tradutor = pickNonEmpty(editionSrc.tradutor, otherSrc.tradutor);
  const pais = pickNonEmpty(primary.pais, duplicate.pais);
  const ano_pub = pickNonEmpty(editionSrc.ano_pub, otherSrc.ano_pub);
  const selo = pickNonEmpty(editionSrc.selo, otherSrc.selo);
  const grupo = pickNonEmpty(editionSrc.grupo, otherSrc.grupo);
  const publisher = pickNonEmpty(grupo, selo, editionSrc.publisher, otherSrc.publisher);
  const colecao = pickNonEmpty(editionSrc.colecao, otherSrc.colecao);
  const pages = pickNonEmpty(editionSrc.pages, otherSrc.pages);
  const formato = pickNonEmpty(editionSrc.formato, otherSrc.formato);
  const cover_url = pickNonEmpty(editionSrc.cover_url, otherSrc.cover_url);
  const synopsis =
    (editionSrc.synopsis || "").length >= (otherSrc.synopsis || "").length
      ? pickNonEmpty(editionSrc.synopsis, otherSrc.synopsis)
      : pickNonEmpty(otherSrc.synopsis, editionSrc.synopsis);
  const genre = pickBetterGenre(primary.genre, duplicate.genre);
  const genero_autor = pickNonEmpty(primary.genero_autor, duplicate.genero_autor);
  const status = pickBetterStatus(primary.status, duplicate.status);

  const precoRaw =
    editionSrc.preco !== undefined && editionSrc.preco !== null && editionSrc.preco !== ""
      ? editionSrc.preco
      : otherSrc.preco !== undefined && otherSrc.preco !== null && otherSrc.preco !== ""
        ? otherSrc.preco
        : "";
  const anoCompraRaw = pickNonEmpty(editionSrc.ano_compra, otherSrc.ano_compra);

  // Herança & curadoria: preserve from primary first, then duplicate
  const heranca_fase = pickNonEmpty(primary.heranca_fase, duplicate.heranca_fase);
  const heranca_ano = pickNonEmpty(primary.heranca_ano, duplicate.heranca_ano);
  const heranca_papel = pickNonEmpty(primary.heranca_papel, duplicate.heranca_papel);
  const heranca_ordem = pickNonEmpty(primary.heranca_ordem, duplicate.heranca_ordem);
  const heranca_motivo = pickNonEmpty(primary.heranca_motivo, duplicate.heranca_motivo);
  const heranca_capadura = Boolean(primary.heranca_capadura || duplicate.heranca_capadura);
  const heranca_costurado = Boolean(primary.heranca_costurado || duplicate.heranca_costurado);
  const heranca_papelalcalino = Boolean(primary.heranca_papelalcalino || duplicate.heranca_papelalcalino);
  const heranca_traducao = Boolean(primary.heranca_traducao || duplicate.heranca_traducao);
  const heranca_dica_personalizada = pickNonEmpty(
    primary.heranca_dica_personalizada,
    duplicate.heranca_dica_personalizada
  );

  const prioStr = pickNonEmpty(
    primary.heranca_prioridade_personalizada,
    duplicate.heranca_prioridade_personalizada
  );
  const prioNum = prioStr ? parseInt(prioStr, 10) : NaN;
  const heranca_prioridade_personalizada: number | string = Number.isNaN(prioNum) ? "" : prioNum;

  const formatEditoras = (val: string | string[] | undefined) =>
    Array.isArray(val) ? val.join(", ") : String(val || "").trim();
  const heranca_editoras_personalizadas = pickNonEmpty(
    formatEditoras(primary.heranca_editoras_personalizadas),
    formatEditoras(duplicate.heranca_editoras_personalizadas)
  );

  // Reading & review metadata
  const nota = pickNonEmpty(primary.nota, duplicate.nota);
  const mes_leitura = pickNonEmpty(primary.mes_leitura, duplicate.mes_leitura);
  const ano_leitura = pickNonEmpty(primary.ano_leitura, duplicate.ano_leitura);
  const indicacao = pickNonEmpty(primary.indicacao, duplicate.indicacao);
  const porque_li = pickNonEmpty(primary.porque_li, duplicate.porque_li);
  const como_adquiri = pickNonEmpty(editionSrc.como_adquiri, otherSrc.como_adquiri);
  const releitura = pickNonEmpty(primary.releitura, duplicate.releitura);
  const melhores = pickNonEmpty(primary.melhores, duplicate.melhores);
  const paginas_lidas = Math.max(primary.paginas_lidas || 0, duplicate.paginas_lidas || 0);

  // Merge reading sessions without duplicates
  const seenSessions = new Set<string>();
  const reading_sessions = [
    ...(primary.reading_sessions || []),
    ...(duplicate.reading_sessions || []),
  ].filter((s) => {
    const key = `${s.timestamp || ""}|${s.date}|${s.page_reached}|${s.pages_read}`;
    if (seenSessions.has(key)) return false;
    seenSessions.add(key);
    return true;
  });

  // Trilha de Leitura fields: prefer primary, fall back to duplicate
  const trilha_linguagem = primary.trilha_linguagem ?? duplicate.trilha_linguagem ?? null;
  const trilha_estrutura = primary.trilha_estrutura ?? duplicate.trilha_estrutura ?? null;
  const trilha_densidade = primary.trilha_densidade ?? duplicate.trilha_densidade ?? null;
  const trilha_nivel_manual = primary.trilha_nivel_manual ?? duplicate.trilha_nivel_manual ?? null;
  const trilha_alertas = [...new Set([...(primary.trilha_alertas || []), ...(duplicate.trilha_alertas || [])])];
  const trilha_serie = pickNonEmpty(primary.trilha_serie, duplicate.trilha_serie);
  const trilha_serie_ordem = primary.trilha_serie_ordem ?? duplicate.trilha_serie_ordem ?? null;
  const trilha_categoria =
    primary.trilha_categoria !== "trilha"
      ? primary.trilha_categoria
      : duplicate.trilha_categoria || "trilha";
  const trilha_porque_agora = pickNonEmpty(primary.trilha_porque_agora, duplicate.trilha_porque_agora);

  const raw_data: Record<string, unknown> = {
    ...(duplicate.raw_data || {}),
    ...(primary.raw_data || {}),
    "Melhores do ano?": melhores,
    Tradutor: tradutor,
    País: pais,
    "País de publicação da obra original": pais,
    "Ano de Publicação": ano_pub,
    Selo: selo,
    "Grupo editorial": grupo,
    Coleção: colecao,
    Formato: formato,
    Status: status,
    Aquisição: aquisicao,
    "Preço Pago": precoRaw,
    "Ano de Compra": anoCompraRaw,
    "Gênero do autor": genero_autor,
    Indicação: indicacao,
    "Por que li?": porque_li,
    "Como adquiri": como_adquiri,
    "Mês de leitura": mes_leitura,
    "Ano de Leitura": ano_leitura,
    "Releitura?": releitura,
    Nota: nota,
    Sinopse: synopsis,
    "Classificação literária": genre,
    "Categoria literária": genre,
    Gênero: genre,
    "Fase do Plano": heranca_fase,
    "Ano do Plano": heranca_ano,
    "Papel no Plano": heranca_papel,
    "Ordem no Ano": heranca_ordem,
    "Por que entrou na herança?": heranca_motivo,
    "Capa Dura Herança": heranca_capadura,
    "Costurado Herança": heranca_costurado,
    "Papel Alcalino Herança": heranca_papelalcalino,
    "Tradução Referência Herança": heranca_traducao,
    "Dica de Edição & Curadoria": heranca_dica_personalizada,
    "Prioridade na Fila de Compra": heranca_prioridade_personalizada,
    "Editoras Recomendadas": heranca_editoras_personalizadas,
  };

  return {
    title,
    isbn,
    pais,
    authors,
    genre,
    publisher,
    colecao,
    pages,
    cover_url,
    status,
    aquisicao,
    preco: precoRaw,
    ano_compra: anoCompraRaw,
    nota,
    synopsis,
    paginas_lidas,
    reading_sessions,
    heranca_fase,
    heranca_ano,
    heranca_papel,
    heranca_ordem,
    heranca_motivo,
    heranca_capadura,
    heranca_costurado,
    heranca_papelalcalino,
    heranca_traducao,
    heranca_dica_personalizada,
    heranca_prioridade_personalizada,
    heranca_editoras_personalizadas,
    trilha_linguagem,
    trilha_estrutura,
    trilha_densidade,
    trilha_nivel_manual,
    trilha_alertas,
    trilha_serie,
    trilha_serie_ordem,
    trilha_categoria,
    trilha_porque_agora,
    raw_data,
  };
}
