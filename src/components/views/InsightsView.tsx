import { useMemo, useState } from "react";
import {
  BookmarkPlus,
  Clock,
  Compass,
  ExternalLink,
  Gauge,
  RefreshCw,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { BookCover } from "../ui/BookCover";
import { getNotaWeight, parsePageNumber } from "../../lib/bookUtils";
import type { Book } from "../../types/book";

interface RadarRecommendation {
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

interface InsightsViewProps {
  allBooks: Book[];
  onShowDetails: (book: Book) => void;
  onAddWishlistBook: (rec: RadarRecommendation) => Promise<boolean>;
}

export function InsightsView({
  allBooks,
  onShowDetails,
  onAddWishlistBook,
}: InsightsViewProps) {
  const [oracleSituacao, setOracleSituacao] = useState("adquirido");
  const [oracleDuration, setOracleDuration] = useState("all");
  const [oracleGenre, setOracleGenre] = useState("all");
  const [oracleResult, setOracleResult] = useState<{ book: Book; reasons: string[] } | null>(null);
  const [oracleEmpty, setOracleEmpty] = useState(false);

  const [radarLoading, setRadarLoading] = useState(false);
  const [radarAuthor, setRadarAuthor] = useState("");
  const [radarBooks, setRadarBooks] = useState<RadarRecommendation[]>([]);
  const [radarAdded, setRadarAdded] = useState<Set<string>>(new Set());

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
        if (p > 0 && p <= 260 && (b.aquisicao || "").toLowerCase() === "adquirido") {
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

    const availableGenres = [...new Set(allBooks.map((b) => b.genre).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "pt-BR")
    );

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
      availableGenres,
      authorRatings,
      genreRatings,
    };
  }, [allBooks]);

  const runOracle = () => {
    const candidates = allBooks.filter((b) => {
      if (b.status === "Lido") return false;
      if (oracleSituacao !== "all") {
        const aq = (b.aquisicao || "").toLowerCase();
        if (oracleSituacao === "adquirido" && aq !== "adquirido") return false;
        if (oracleSituacao === "desejo" && aq !== "desejo") return false;
      }
      const p = parsePageNumber(b.pages);
      if (oracleDuration === "short" && (p <= 0 || p > 220)) return false;
      if (oracleDuration === "medium" && (p < 221 || p > 400)) return false;
      if (oracleDuration === "long" && p < 401) return false;
      if (oracleGenre !== "all" && b.genre !== oracleGenre) return false;
      return true;
    });

    if (candidates.length === 0) {
      setOracleResult(null);
      setOracleEmpty(true);
      return;
    }

    const scored = candidates.map((b) => {
      let score = 50;
      const reasons: string[] = [];
      if (b.authors) {
        for (const a of b.authors.split(",").map((s) => s.trim())) {
          const stat = analytics.authorRatings.get(a);
          if (stat && stat.rated > 0 && stat.score / stat.rated >= 4) {
            score += 35;
            reasons.push(`Alta afinidade com ${a}`);
          }
        }
      }
      if (b.genre) {
        const gs = analytics.genreRatings.get(b.genre);
        if (gs && gs.rated > 0 && gs.score / gs.rated >= 3.8) {
          score += 25;
          reasons.push(`Categoria bem avaliada (${b.genre})`);
        }
      }
      if ((b.aquisicao || "").toLowerCase() === "adquirido") {
        score += 20;
        reasons.push("Disponível no acervo físico");
      }
      if (b.status === "Lendo") {
        score += 30;
        reasons.push("Leitura já em andamento");
      }
      if (b.synopsis) score += 10;
      return {
        book: b,
        score,
        reasons: reasons.length ? reasons : ["Boa escolha para diversificar sua fila"],
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const pool = scored.slice(0, Math.min(4, scored.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setOracleEmpty(false);
    setOracleResult({ book: chosen.book, reasons: chosen.reasons });
  };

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

  return (
    <div className="space-y-6">
      {/* Pacing & Literary DNA */}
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

      {/* Reading Oracle */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AppIcon name="explorar" size="lg" />
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-pine)]">
                <Compass className="h-4 w-4" />
                Oráculo de Leitura
              </div>
              <h3 className="font-serif-editorial mt-0.5 text-xl font-bold text-[var(--ink-primary)]">
                O que ler agora?
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={runOracle}
            className="btn-press inline-flex items-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            Recomendar próxima leitura
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={oracleSituacao}
            onChange={(e) => setOracleSituacao(e.target.value)}
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="adquirido">Já no meu acervo</option>
            <option value="all">Acervo + Lista de Desejos</option>
            <option value="desejo">Apenas Lista de Desejos</option>
          </select>
          <select
            value={oracleDuration}
            onChange={(e) => setOracleDuration(e.target.value)}
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="all">Qualquer tamanho</option>
            <option value="short">Leitura curta (até 220 págs)</option>
            <option value="medium">Média (221 a 400 págs)</option>
            <option value="long">Longa (mais de 400 págs)</option>
          </select>
          <select
            value={oracleGenre}
            onChange={(e) => setOracleGenre(e.target.value)}
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="all">Todas as classificações</option>
            {analytics.availableGenres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {oracleEmpty && (
          <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] p-5 text-center text-xs text-[var(--ink-muted)]">
            Nenhum livro não lido corresponde a essa combinação. Amplie o tamanho ou a classificação.
          </div>
        )}

        {oracleResult && (
          <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-[var(--accent-gold)]/40 bg-[var(--bg-subtle)]/65 p-4 sm:flex-row">
            <button
              type="button"
              onClick={() => onShowDetails(oracleResult.book)}
              className="mx-auto w-28 shrink-0 aspect-[2/3] overflow-hidden rounded-lg shadow-md cursor-pointer sm:mx-0"
            >
              <BookCover book={oracleResult.book} className="h-full w-full" />
            </button>
            <div className="flex-1 min-w-0">
              <h4 className="font-serif-editorial text-lg font-bold text-[var(--ink-primary)]">
                {oracleResult.book.title}
              </h4>
              <p className="text-xs text-[var(--ink-muted)]">
                {oracleResult.book.authors} {oracleResult.book.pages ? `· ${oracleResult.book.pages} págs` : ""}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {oracleResult.reasons.map((r) => (
                  <span
                    key={r}
                    className="rounded-full border border-[var(--accent-pine)]/30 bg-[var(--accent-pine-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)]"
                  >
                    {r}
                  </span>
                ))}
              </div>
              {oracleResult.book.synopsis && (
                <p className="mt-2.5 line-clamp-2 text-xs italic text-[var(--ink-secondary)]">
                  “{oracleResult.book.synopsis}”
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onShowDetails(oracleResult.book)}
                  className="btn-press rounded-full bg-[var(--accent-pine)] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Abrir ficha da obra
                </button>
                <button
                  type="button"
                  onClick={runOracle}
                  className="btn-press inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sortear outro
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Purchase Radar */}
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
              onClick={() => fetchRadarForAuthor(a.name)}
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
    </div>
  );
}
