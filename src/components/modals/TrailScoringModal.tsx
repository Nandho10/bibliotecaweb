import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  Wand2,
} from "lucide-react";
import { ModalShell } from "../ui/ModalShell";
import { SlidingTabs } from "../ui/SlidingTabs";
import { ThinkingStatus } from "../ui/ThinkingStatus";
import {
  computeBookDifficulty,
  computeExtensionPoints,
  getLevelMeta,
  pointsToLevel,
} from "../../lib/readingTrailEngine";
import {
  authorsLikelyMatch,
  compareWorkTitles,
  isBookAcquired,
} from "../../lib/duplicateDetector";
import {
  SPREADSHEET_CURATED_TRAIL,
  SPREADSHEET_SEED_ENTRIES,
  type SpreadsheetSeedEntry,
} from "../../data/trilhaSpreadsheetSeed";
import type {
  AiDifficultyRatingItem,
  AiRateDifficultyResponse,
  Book,
  TrailCategory,
} from "../../types/book";

type ScoringTab = "ai" | "spreadsheet";

interface ReviewedRating extends AiDifficultyRatingItem {
  book: Book;
  selected: boolean;
}

interface TrailScoringModalProps {
  open: boolean;
  onClose: () => void;
  allBooks: Book[];
  isSignedIn: boolean;
  onMergeBook: (bookId: string, patch: Record<string, unknown>) => Promise<void>;
  onApplyCuratedStarterStage: (matchedBooks: Array<{ book: Book; reason: string; level: number }>) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

const AI_RATING_STEPS = [
  "Analisando linguagem, estrutura e densidade dos títulos...",
  "Identificando séries, ordem de volumes e obras infantis/consulta...",
  "Verificando alertas de maturidade de conteúdo...",
];

export function TrailScoringModal({
  open,
  onClose,
  allBooks,
  isSignedIn,
  onMergeBook,
  onApplyCuratedStarterStage,
  onNotify,
}: TrailScoringModalProps) {
  const [tab, setTab] = useState<ScoringTab>("ai");

  // AI Batch state
  const [aiScope, setAiScope] = useState<"owned_unscored" | "all_unscored" | "owned_all">("owned_unscored");
  const [batchSize, setBatchSize] = useState(10);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiModel, setAiModel] = useState("");
  const [reviewed, setReviewed] = useState<ReviewedRating[]>([]);
  const [savingAi, setSavingAi] = useState(false);

  // Spreadsheet seed state
  const [preserveExisting, setPreserveExisting] = useState(true);
  const [importingSheet, setImportingSheet] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });

  const scoringStats = useMemo(() => {
    let ownedTotal = 0;
    let ownedScored = 0;
    let wishTotal = 0;
    let wishScored = 0;

    for (const b of allBooks) {
      const scored = computeBookDifficulty(b).isScored || b.trilha_categoria !== "trilha";
      if (isBookAcquired(b)) {
        ownedTotal++;
        if (scored) ownedScored++;
      } else {
        wishTotal++;
        if (scored) wishScored++;
      }
    }
    return {
      ownedTotal,
      ownedScored,
      ownedUnscored: ownedTotal - ownedScored,
      wishTotal,
      wishScored,
      wishUnscored: wishTotal - wishScored,
    };
  }, [allBooks]);

  const aiCandidates = useMemo(() => {
    return allBooks.filter((b) => {
      if (!b.title?.trim()) return false;
      const owned = isBookAcquired(b);
      const scored = computeBookDifficulty(b).isScored || b.trilha_categoria !== "trilha";
      if (aiScope === "owned_unscored") return owned && !scored;
      if (aiScope === "all_unscored") return !scored;
      return owned;
    });
  }, [allBooks, aiScope]);

  const handleRunAiBatch = async () => {
    const slice = aiCandidates.slice(0, batchSize);
    if (slice.length === 0) {
      onNotify("info", "Nenhum livro pendente neste filtro");
      return;
    }

    setAiLoading(true);
    setReviewed([]);
    try {
      const resp = await fetch("/api/ai/rate-difficulty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          books: slice.map((b) => ({
            bookId: b.id,
            title: b.title,
            authors: b.authors,
            pages: b.pages,
            genre: b.genre,
            synopsis: b.synopsis,
          })),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as AiRateDifficultyResponse;
      if (!resp.ok || !data.ok || !data.ratings) {
        onNotify(
          "warning",
          "Não foi possível consultar a IA",
          data.error || `Erro HTTP ${resp.status}.`
        );
        return;
      }

      const byId = new Map(slice.map((b) => [b.id, b]));
      const rows: ReviewedRating[] = [];
      for (const r of data.ratings) {
        const book = r.bookId ? byId.get(r.bookId) : undefined;
        if (!book) continue;
        rows.push({
          ...r,
          book,
          selected: true,
        });
      }
      setAiModel(data.model || "Gemini");
      setReviewed(rows);
      if (rows.length === 0) {
        onNotify("warning", "IA retornou lista vazia", "Tente novamente em instantes.");
      }
    } catch (err) {
      onNotify("error", "Erro ao consultar IA", (err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const updateReviewedItem = (bookId: string, patch: Partial<ReviewedRating>) => {
    setReviewed((prev) =>
      prev.map((item) => (item.book.id === bookId ? { ...item, ...patch } : item))
    );
  };

  const handleConfirmSaveAi = async () => {
    if (!isSignedIn) {
      onNotify("warning", "Login necessário", "Entre com sua conta Google para salvar as notas no Firestore.");
      return;
    }
    const toSave = reviewed.filter((r) => r.selected);
    if (toSave.length === 0) return;

    setSavingAi(true);
    let savedCount = 0;
    try {
      for (const item of toSave) {
        await onMergeBook(item.book.id, {
          trilha_linguagem: item.linguagem,
          trilha_estrutura: item.estrutura,
          trilha_densidade: item.densidade,
          trilha_alertas: item.alertas || [],
          trilha_serie: item.serie || "",
          trilha_serie_ordem: item.serie_ordem ?? null,
          trilha_categoria: item.categoria || "trilha",
          trilha_porque_agora: item.porque_agora || "",
          "raw_data.Trilha Linguagem": item.linguagem,
          "raw_data.Trilha Estrutura": item.estrutura,
          "raw_data.Trilha Densidade": item.densidade,
          "raw_data.Trilha Alertas": item.alertas || [],
          "raw_data.Trilha Série": item.serie || "",
          "raw_data.Trilha Ordem na Série": item.serie_ordem ?? null,
          "raw_data.Trilha Categoria": item.categoria || "trilha",
          "raw_data.Trilha Por que agora": item.porque_agora || "",
        });
        savedCount++;
      }
      onNotify(
        "success",
        `${savedCount} obra(s) pontuada(s) na Trilha`,
        "As novas classificações passam a valer na próxima etapa, sem bagunçar a atual."
      );
      setReviewed([]);
    } catch (err) {
      onNotify("error", "Erro ao salvar notas", (err as Error).message);
    } finally {
      setSavingAi(false);
    }
  };

  // Match spreadsheet seed entries against catalog books
  const spreadsheetMatches = useMemo(() => {
    if (!open) return { matched: [] as Array<{ book: Book; seed: SpreadsheetSeedEntry }>, curated: [] as Array<{ book: Book; reason: string; level: number; ordem: number }> };

    const matched: Array<{ book: Book; seed: SpreadsheetSeedEntry }> = [];
    const matchedIds = new Set<string>();

    for (const book of allBooks) {
      let best: SpreadsheetSeedEntry | null = null;
      for (const seed of SPREADSHEET_SEED_ENTRIES) {
        const tm = compareWorkTitles(book.title, seed.titulo);
        if (!tm) continue;
        if (!authorsLikelyMatch(book.authors, seed.autor)) continue;
        best = seed;
        if (tm === "exact") break;
      }
      if (best && !matchedIds.has(book.id)) {
        matchedIds.add(book.id);
        matched.push({ book, seed: best });
      }
    }

    const curated: Array<{ book: Book; reason: string; level: number; ordem: number }> = [];
    const usedCuratedIds = new Set<string>();
    for (const item of SPREADSHEET_CURATED_TRAIL) {
      const found = allBooks.find(
        (b) =>
          !usedCuratedIds.has(b.id) &&
          Boolean(compareWorkTitles(b.title, item.titulo)) &&
          authorsLikelyMatch(b.authors, item.autor)
      );
      if (found) {
        usedCuratedIds.add(found.id);
        curated.push({
          book: found,
          reason: item.porqueAgora,
          level: item.nivel,
          ordem: item.ordem,
        });
      }
    }

    return { matched, curated };
  }, [open, allBooks]);

  const spreadsheetTargets = useMemo(() => {
    return spreadsheetMatches.matched.filter(({ book }) => {
      if (!preserveExisting) return true;
      const diff = computeBookDifficulty(book);
      return !diff.isScored && book.trilha_categoria === "trilha";
    });
  }, [spreadsheetMatches.matched, preserveExisting]);

  const handleImportSpreadsheet = async () => {
    if (!isSignedIn) {
      onNotify("warning", "Login necessário", "Entre com sua conta Google para importar os níveis da planilha.");
      return;
    }
    if (spreadsheetTargets.length === 0) {
      onNotify("info", "Todos os livros correspondentes já estão classificados");
      return;
    }

    setImportingSheet(true);
    setImportProgress({ done: 0, total: spreadsheetTargets.length });
    let updated = 0;
    try {
      for (const { book, seed } of spreadsheetTargets) {
        const patch: Record<string, unknown> = {
          trilha_categoria: seed.categoria,
          "raw_data.Trilha Categoria": seed.categoria,
        };
        if (seed.nivel !== null) {
          patch.trilha_nivel_manual = seed.nivel;
          patch["raw_data.Trilha Nível Manual"] = seed.nivel;
        }
        if (seed.porqueAgora) {
          patch.trilha_porque_agora = seed.porqueAgora;
          patch["raw_data.Trilha Por que agora"] = seed.porqueAgora;
        }
        await onMergeBook(book.id, patch);
        updated++;
        if (updated % 5 === 0 || updated === spreadsheetTargets.length) {
          setImportProgress({ done: updated, total: spreadsheetTargets.length });
        }
      }
      onNotify(
        "success",
        "Planilha importada para a Trilha",
        `${updated} obras receberam nível/categoria da planilha modelo.`
      );
    } catch (err) {
      onNotify("error", "Erro na importação", (err as Error).message);
    } finally {
      setImportingSheet(false);
    }
  };

  const selectedAiCount = reviewed.filter((r) => r.selected).length;

  return (
    <ModalShell
      open={open}
      onClose={() => {
        if (!aiLoading && !savingAi && !importingSheet) onClose();
      }}
      maxWidthClass="max-w-4xl"
      title="Classificar Acervo para a Trilha"
      subtitle="Sugestão de notas com IA (com sua confirmação) ou importação opcional da planilha modelo"
    >
      <div className="space-y-4">
        {/* Coverage summary */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Em casa pontuados
            </div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-lg font-bold text-[var(--accent-pine)]">
              {scoringStats.ownedScored}/{scoringStats.ownedTotal}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Em casa pendentes
            </div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-lg font-bold text-[var(--accent-gold)]">
              {scoringStats.ownedUnscored}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Desejos pontuados
            </div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
              {scoringStats.wishScored}/{scoringStats.wishTotal}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Na planilha modelo
            </div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
              {spreadsheetMatches.matched.length}
            </div>
          </div>
        </div>

        <SlidingTabs<ScoringTab>
          ariaLabel="Modo de classificação"
          size="sm"
          value={tab}
          onChange={setTab}
          items={[
            {
              value: "ai",
              label: (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Sugerir notas com IA (Revisão)</span>
                </>
              ),
            },
            {
              value: "spreadsheet",
              label: (
                <>
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Importar da Planilha Modelo</span>
                </>
              ),
            },
          ]}
        />

        {tab === "ai" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]">
                    Quais livros avaliar
                  </label>
                  <select
                    value={aiScope}
                    onChange={(e) => setAiScope(e.target.value as typeof aiScope)}
                    disabled={aiLoading}
                    className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)]"
                  >
                    <option value="owned_unscored">
                      Em casa sem pontuação ({scoringStats.ownedUnscored})
                    </option>
                    <option value="all_unscored">
                      Todo o acervo sem pontuação ({scoringStats.ownedUnscored + scoringStats.wishUnscored})
                    </option>
                    <option value="owned_all">
                      Reavaliar livros em casa ({scoringStats.ownedTotal})
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]">
                    Tamanho do lote
                  </label>
                  <select
                    value={batchSize}
                    onChange={(e) => setBatchSize(parseInt(e.target.value, 10))}
                    disabled={aiLoading}
                    className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)]"
                  >
                    <option value={5}>5 livros</option>
                    <option value={10}>10 livros</option>
                    <option value={15}>15 livros</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={aiLoading || aiCandidates.length === 0}
                onClick={() => void handleRunAiBatch()}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#181C20] px-4 text-xs font-bold text-[#F5D68B] hover:bg-[#242A30] disabled:opacity-50 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                {aiLoading
                  ? "Consultando IA..."
                  : `Gerar sugestões (${Math.min(batchSize, aiCandidates.length)})`}
              </button>
            </div>

            {aiLoading && (
              <div className="rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] p-5 text-center">
                <ThinkingStatus states={AI_RATING_STEPS} className="justify-center text-xs" />
              </div>
            )}

            {!aiLoading && reviewed.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[var(--ink-secondary)]">
                    <strong>{reviewed.length} sugestões</strong> geradas por {aiModel}. Ajuste qualquer nota abaixo antes de confirmar.
                  </div>
                  <button
                    type="button"
                    disabled={savingAi || selectedAiCount === 0}
                    onClick={() => void handleConfirmSaveAi()}
                    className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savingAi ? "Salvando..." : `Confirmar e Salvar (${selectedAiCount})`}
                  </button>
                </div>

                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1 thin-scroll">
                  {reviewed.map((item) => {
                    const ext = computeExtensionPoints(item.book.pages);
                    const total = item.linguagem + item.estrutura + item.densidade + ext.points;
                    const lvl = pointsToLevel(total);
                    return (
                      <div
                        key={item.book.id}
                        className={`rounded-xl border p-3 text-xs transition-colors ${
                          item.selected
                            ? "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 opacity-60"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={(e) =>
                                updateReviewedItem(item.book.id, { selected: e.target.checked })
                              }
                              className="mt-0.5 h-4 w-4 accent-[var(--accent-pine)]"
                            />
                            <div>
                              <div className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)]">
                                {item.book.title}
                              </div>
                              <div className="text-[11px] text-[var(--ink-muted)]">
                                {item.book.authors}
                                {ext.pagesNum > 0 ? ` · ${ext.pagesNum} págs (ext. +${ext.points})` : " · págs não informadas (+1)"}
                              </div>
                            </div>
                          </label>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.categoria === "trilha" ? (
                              <span className="tabular-nums rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-pine)]">
                                {getLevelMeta(lvl).label} ({total} pts)
                              </span>
                            ) : (
                              <span className="rounded-full bg-[var(--accent-gold-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-gold)]">
                                {item.categoria === "infantil" ? "0 · Infantil" : "Consulta"}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <label className="block">
                            <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                              Linguagem (0–4)
                            </span>
                            <select
                              value={item.linguagem}
                              onChange={(e) =>
                                updateReviewedItem(item.book.id, {
                                  linguagem: parseInt(e.target.value, 10),
                                })
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs"
                            >
                              {[0, 1, 2, 3, 4].map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                              Estrutura (0–3)
                            </span>
                            <select
                              value={item.estrutura}
                              onChange={(e) =>
                                updateReviewedItem(item.book.id, {
                                  estrutura: parseInt(e.target.value, 10),
                                })
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs"
                            >
                              {[0, 1, 2, 3].map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                              Densidade (0–3)
                            </span>
                            <select
                              value={item.densidade}
                              onChange={(e) =>
                                updateReviewedItem(item.book.id, {
                                  densidade: parseInt(e.target.value, 10),
                                })
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs"
                            >
                              {[0, 1, 2, 3].map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                              Categoria
                            </span>
                            <select
                              value={item.categoria}
                              onChange={(e) =>
                                updateReviewedItem(item.book.id, {
                                  categoria: e.target.value as TrailCategory,
                                })
                              }
                              className="mt-0.5 h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs"
                            >
                              <option value="trilha">Trilha</option>
                              <option value="infantil">Infantil</option>
                              <option value="consulta">Consulta</option>
                            </select>
                          </label>
                        </div>

                        {(item.serie || item.porque_agora || item.alertas.length > 0) && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                            {item.serie && (
                              <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-semibold">
                                Série: {item.serie}
                                {item.serie_ordem ? ` #${item.serie_ordem}` : ""}
                              </span>
                            )}
                            {item.alertas.map((al) => (
                              <span
                                key={al}
                                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-terracotta-soft)] px-2 py-0.5 font-semibold text-[var(--accent-terracotta)]"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {al}
                              </span>
                            ))}
                            {item.porque_agora && (
                              <span className="italic text-[var(--ink-muted)]">
                                “{item.porque_agora}”
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3">
              <div className="text-sm font-bold text-[var(--ink-primary)]">
                Importar níveis e categorias de <span className="font-mono-tech text-xs">minha_trilha_de_leitura.xlsx</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Comparamos as 914 entradas da sua planilha modelo (abas <em>Minha trilha</em>, <em>Já temos</em>, <em>Lista de desejos</em> e <em>Extras e consulta</em>) com os livros do seu acervo no Firestore. Os níveis entram como <strong>Nível Manual</strong> e os infantis/consulta são separados automaticamente.
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                  <div className="text-[11px] text-[var(--ink-muted)]">Correspondências no acervo</div>
                  <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                    {spreadsheetMatches.matched.length} livros
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                  <div className="text-[11px] text-[var(--ink-muted)]">Prontos para aplicar</div>
                  <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--accent-pine)]">
                    {spreadsheetTargets.length} livros
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                  <div className="text-[11px] text-[var(--ink-muted)]">Da aba &ldquo;Minha trilha&rdquo; (18)</div>
                  <div className="tabular-nums mt-0.5 text-base font-bold text-[var(--accent-gold)]">
                    {spreadsheetMatches.curated.length} encontrados
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preserveExisting}
                  onChange={(e) => setPreserveExisting(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-pine)]"
                />
                <span>Preservar livros que já têm pontuação ou categoria definida no app</span>
              </label>

              {importingSheet && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[var(--ink-muted)]">
                    <span>Importando classificações...</span>
                    <span className="tabular-nums font-semibold">
                      {importProgress.done}/{importProgress.total}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-pine)] transition-[width] duration-200"
                      style={{
                        width: `${importProgress.total > 0 ? Math.round((importProgress.done / importProgress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={importingSheet || spreadsheetTargets.length === 0}
                  onClick={() => void handleImportSpreadsheet()}
                  className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {importingSheet
                    ? "Importando..."
                    : `Aplicar da planilha (${spreadsheetTargets.length})`}
                </button>

                {spreadsheetMatches.curated.length > 0 && (
                  <button
                    type="button"
                    disabled={importingSheet}
                    onClick={async () => {
                      await onApplyCuratedStarterStage(spreadsheetMatches.curated);
                      onClose();
                    }}
                    className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-gold)]/55 bg-[var(--accent-gold-soft)] px-4 py-2 text-xs font-bold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)] hover:text-[#181C20] cursor-pointer"
                  >
                    Carregar 5 primeiros de &ldquo;Minha trilha&rdquo; na Etapa Atual
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
