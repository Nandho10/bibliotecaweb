import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  GitMerge,
  Hourglass,
  Image as ImageIcon,
  Layers,
  Pencil,
  RotateCcw,
  Save,
  ScanLine,
  Sparkles,
  Upload,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { BookCover } from "../ui/BookCover";
import { ModalShell } from "../ui/ModalShell";
import { SlidingTabs } from "../ui/SlidingTabs";
import { ThinkingStatus } from "../ui/ThinkingStatus";
import {
  lookupOfficialBookMetadata,
  resizeAndCompressImage,
  uploadCoverDataUrl,
} from "../../lib/coverService";
import { findMatchingBooksForForm, type BookMatchCandidate } from "../../lib/duplicateDetector";
import { formatDisplayGenre, formatDisplayPublisher } from "../../lib/bookUtils";
import type { Book, CoverScanMode, CoverScanResponse, ScannedBookDraft } from "../../types/book";

interface CoverScannerModalProps {
  open: boolean;
  initialMode?: CoverScanMode;
  allBooks: Book[];
  allowedGenres: string[];
  onClose: () => void;
  onReviewInForm: (draft: ScannedBookDraft) => void;
  onSaveBooks: (
    items: Array<{
      draft: ScannedBookDraft;
      targetExistingBookId: string | null;
      aquisicao: "Adquirido" | "Desejo";
    }>
  ) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

interface ReviewedScanItem {
  key: string;
  draft: ScannedBookDraft;
  selected: boolean;
  duplicate: BookMatchCandidate | null;
  duplicateAction: "merge" | "separate";
  lookupDone: boolean;
}

const SCAN_THINKING_SINGLE = [
  "Lendo título, autor e editora na capa...",
  "Identificando formato, coleção e gênero literário...",
  "Buscando capa oficial limpa e ISBN nos catálogos...",
];

const SCAN_THINKING_SHELF = [
  "Detectando todas as capas e lombadas legíveis...",
  "Extraindo títulos, autores e editoras da estante...",
  "Buscando capas oficiais e verificando duplicatas...",
];

export function CoverScannerModal({
  open,
  initialMode = "auto",
  allBooks,
  allowedGenres,
  onClose,
  onReviewInForm,
  onSaveBooks,
  onNotify,
}: CoverScannerModalProps) {
  const [mode, setMode] = useState<CoverScanMode>(initialMode);
  const [stage, setStage] = useState<"capture" | "analyzing" | "review">("capture");
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [sceneSummary, setSceneSummary] = useState<string>("");
  const [usedModel, setUsedModel] = useState<string>("");
  const [items, setItems] = useState<ReviewedScanItem[]>([]);
  const [defaultAquisicao, setDefaultAquisicao] = useState<"Adquirido" | "Desejo">("Adquirido");
  const [saving, setSaving] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const resetScanner = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage("capture");
    setPreviewUrl("");
    setDragOver(false);
    setErrorMsg("");
    setSceneSummary("");
    setUsedModel("");
    setItems([]);
    setSaving(false);
  }, []);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      resetScanner();
    } else {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open, initialMode, resetScanner]);

  const processImageFile = useCallback(
    async (file: File) => {
      setErrorMsg("");
      setStage("analyzing");
      setItems([]);
      setSceneSummary("");

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        // Higher resolution for shelf/auto so small spine titles remain crisp;
        // also build a clean 600x900 fallback cover for single-book scans.
        const maxEdge = mode === "single" ? 1200 : 1600;
        const [forAi, fallbackCover] = await Promise.all([
          resizeAndCompressImage(file, maxEdge, maxEdge, 0.85),
          resizeAndCompressImage(file, 600, 900, 0.82),
        ]);

        if (controller.signal.aborted) return;
        setPreviewUrl(forAi.dataUrl);

        const res = await fetch("/api/ai/scan-cover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            image_base64: forAi.dataUrl,
            mime_type: "image/jpeg",
            mode,
            allowed_genres: allowedGenres,
          }),
        });

        let data: CoverScanResponse | null = null;
        try {
          data = (await res.json()) as CoverScanResponse;
        } catch {
          data = null;
        }

        if (controller.signal.aborted) return;

        if (!res.ok || !data?.ok) {
          throw new Error(
            data?.error ||
              (res.status === 404
                ? "Endpoint de leitura de capas indisponível neste servidor local. Use a versão publicada ou inicie o backend Flask."
                : `Falha ao analisar imagem (HTTP ${res.status}).`)
          );
        }

        const rawBooks = Array.isArray(data.books) ? data.books : [];
        setSceneSummary(data.scene_summary || "");
        setUsedModel(data.model || "");

        if (rawBooks.length === 0) {
          setErrorMsg(
            data.scene_summary ||
              "Nenhum livro legível foi identificado na foto. Tente aproximar a câmera com boa luz e sem reflexos."
          );
          setStage("capture");
          return;
        }

        const isSingleScan = rawBooks.length === 1;
        const initialItems: ReviewedScanItem[] = rawBooks.map((b, idx) => {
          const capturedUrl = isSingleScan ? fallbackCover.dataUrl : "";
          const draft: ScannedBookDraft = {
            title: String(b.title || "").trim(),
            authors: String(b.authors || "").trim(),
            isbn: String(b.isbn || "").trim(),
            tradutor: String(b.tradutor || "").trim(),
            pais: String(b.pais || "").trim(),
            ano_pub: String(b.ano_pub || "").trim(),
            selo: String(b.selo || "").trim(),
            grupo: String(b.grupo || "").trim(),
            colecao: String(b.colecao || "").trim(),
            pages: b.pages !== undefined && b.pages !== null && Number(b.pages) > 0 ? String(b.pages) : "",
            genre: String(b.genre || "").trim(),
            genero_autor: String(b.genero_autor || "").trim(),
            formato: String(b.formato || "").trim() || "Brochura",
            synopsis: String(b.synopsis || "").trim(),
            confidence: b.confidence || "media",
            visual_notes: String(b.visual_notes || "").trim(),
            official_cover_url: "",
            captured_cover_url: capturedUrl,
            cover_choice: capturedUrl ? "captured" : "official",
            cover_url: capturedUrl,
          };

          const matches = findMatchingBooksForForm(
            { isbn: draft.isbn, title: draft.title, authors: draft.authors },
            allBooks
          );
          const bestDup = matches[0] || null;
          // If already acquired, default to unchecked in shelf mode so user doesn't duplicate accidentally
          const preselect = isSingleScan ? true : !(bestDup && !bestDup.isWishlist);

          return {
            key: `scan_${Date.now()}_${idx}`,
            draft,
            selected: preselect,
            duplicate: bestDup,
            duplicateAction: bestDup ? "merge" : "separate",
            lookupDone: false,
          };
        });

        setItems(initialItems);
        setStage("review");

        // Enrich official covers & ISBNs gently in background (max 2 concurrent)
        const queue = [...initialItems];
        const runWorker = async () => {
          while (queue.length > 0) {
            if (controller.signal.aborted) return;
            const current = queue.shift();
            if (!current) break;
            const lookup = await lookupOfficialBookMetadata({
              isbn: current.draft.isbn,
              title: current.draft.title,
              authors: current.draft.authors,
            });
            if (controller.signal.aborted) return;

            setItems((prev) =>
              prev.map((row) => {
                if (row.key !== current.key) return row;
                const nextIsbn = row.draft.isbn || lookup.isbn;
                const nextPages = row.draft.pages || lookup.pages;
                const nextAno = row.draft.ano_pub || lookup.ano_pub;
                const nextSelo = row.draft.selo || lookup.publisher;
                const officialUrl = lookup.officialCoverUrl;
                // Default to official cover when found; keep captured photo as fallback (A2 choice)
                const choice: "official" | "captured" = officialUrl
                  ? "official"
                  : row.draft.captured_cover_url
                    ? "captured"
                    : "official";
                const resolvedCover =
                  choice === "official" ? officialUrl : row.draft.captured_cover_url;

                const nextDraft: ScannedBookDraft = {
                  ...row.draft,
                  isbn: nextIsbn,
                  pages: nextPages,
                  ano_pub: nextAno,
                  selo: nextSelo,
                  official_cover_url: officialUrl,
                  cover_choice: choice,
                  cover_url: resolvedCover,
                };

                // Re-run duplicate check in case an ISBN was newly discovered
                const refreshedDup =
                  row.duplicate ||
                  findMatchingBooksForForm(
                    { isbn: nextDraft.isbn, title: nextDraft.title, authors: nextDraft.authors },
                    allBooks
                  )[0] ||
                  null;

                return {
                  ...row,
                  draft: nextDraft,
                  duplicate: refreshedDup,
                  duplicateAction: refreshedDup ? row.duplicateAction || "merge" : "separate",
                  lookupDone: true,
                };
              })
            );
          }
        };

        await Promise.all([runWorker(), runWorker()]);
      } catch (err) {
        if (controller.signal.aborted) return;
        setErrorMsg((err as Error).message || "Não foi possível analisar a imagem.");
        setStage("capture");
      }
    },
    [mode, allowedGenres, allBooks]
  );

  // Support Ctrl+V image paste while capture screen is open on desktop
  useEffect(() => {
    if (!open || stage !== "capture") return;
    const onPaste = (e: ClipboardEvent) => {
      const files = e.clipboardData?.files;
      if (files && files.length > 0 && files[0].type.startsWith("image/")) {
        e.preventDefault();
        void processImageFile(files[0]);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, stage, processImageFile]);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processImageFile(file);
  };

  const updateItem = (key: string, updater: (row: ReviewedScanItem) => ReviewedScanItem) => {
    setItems((prev) => prev.map((row) => (row.key === key ? updater(row) : row)));
  };

  const toggleCoverChoice = (key: string, nextChoice: "official" | "captured") => {
    updateItem(key, (row) => {
      const url =
        nextChoice === "official"
          ? row.draft.official_cover_url || row.draft.captured_cover_url
          : row.draft.captured_cover_url || row.draft.official_cover_url;
      return {
        ...row,
        draft: {
          ...row.draft,
          cover_choice: nextChoice,
          cover_url: url,
        },
      };
    });
  };

  const selectedItems = useMemo(() => items.filter((i) => i.selected && i.draft.title.trim()), [items]);
  const isSingleReview = stage === "review" && items.length === 1;
  const singleItem = isSingleReview ? items[0] : null;

  const handleReviewSingleInForm = async (row: ReviewedScanItem) => {
    let finalCover = row.draft.cover_url;
    if (row.draft.cover_choice === "captured" && row.draft.captured_cover_url.startsWith("data:image/")) {
      setSaving(true);
      try {
        finalCover = await uploadCoverDataUrl(row.draft.captured_cover_url);
      } finally {
        setSaving(false);
      }
    }
    onReviewInForm({
      ...row.draft,
      cover_url: finalCover,
      merge_target_id:
        row.duplicate && row.duplicateAction === "merge" ? row.duplicate.book.id : null,
    });
  };

  const handleSaveSelected = async (targetItems: ReviewedScanItem[]) => {
    if (targetItems.length === 0) {
      onNotify("warning", "Nenhum livro selecionado", "Marque ao menos uma obra para cadastrar.");
      return;
    }
    setSaving(true);
    try {
      const prepared: Array<{
        draft: ScannedBookDraft;
        targetExistingBookId: string | null;
        aquisicao: "Adquirido" | "Desejo";
      }> = [];

      for (const row of targetItems) {
        let finalCover = row.draft.cover_url;
        if (
          row.draft.cover_choice === "captured" &&
          row.draft.captured_cover_url.startsWith("data:image/")
        ) {
          finalCover = await uploadCoverDataUrl(row.draft.captured_cover_url);
        }
        prepared.push({
          draft: { ...row.draft, cover_url: finalCover },
          targetExistingBookId:
            row.duplicate && row.duplicateAction === "merge" ? row.duplicate.book.id : null,
          aquisicao: defaultAquisicao,
        });
      }

      await onSaveBooks(prepared);
      onClose();
    } catch (err) {
      onNotify("error", "Erro ao salvar obras", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const confidenceBadge = (conf: "alta" | "media" | "baixa") => {
    if (conf === "alta") {
      return (
        <span className="rounded-md bg-[var(--accent-pine-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-pine)]">
          Alta confiança
        </span>
      );
    }
    if (conf === "media") {
      return (
        <span className="rounded-md bg-[var(--accent-gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-gold)]">
          Conferir edição
        </span>
      );
    }
    return (
      <span className="rounded-md bg-[var(--accent-terracotta-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-terracotta)]">
        Baixa confiança
      </span>
    );
  };

  return (
    <ModalShell
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      disableClose={saving}
      maxWidthClass={stage === "review" && items.length > 1 ? "max-w-4xl" : "max-w-2xl"}
      icon={<AppIcon name="cadastro" size="lg" />}
      title="Escanear Capa com IA"
      subtitle="Fotografe 1 capa ou uma pilha/prateleira inteira para cadastrar automaticamente."
      footer={
        stage === "review" ? (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={resetScanner}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Nova foto</span>
            </button>

            {isSingleReview && singleItem ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving || !singleItem.draft.title.trim()}
                  onClick={() => void handleSaveSelected([singleItem])}
                  className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-pine)] hover:text-[var(--accent-pine)] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {saving
                      ? "Salvando..."
                      : singleItem.duplicate && singleItem.duplicateAction === "merge"
                        ? "Atualizar existente"
                        : "Salvar direto"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={saving || !singleItem.draft.title.trim()}
                  onClick={() => void handleReviewSingleInForm(singleItem)}
                  className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Revisar no formulário</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={saving || selectedItems.length === 0}
                onClick={() => void handleSaveSelected(selectedItems)}
                className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {saving
                    ? "Salvando obras..."
                    : `Cadastrar ${selectedItems.length} obra${selectedItems.length === 1 ? "" : "s"}`}
                </span>
              </button>
            )}
          </>
        ) : stage === "analyzing" ? (
          <div className="flex w-full justify-end">
            <button
              type="button"
              onClick={resetScanner}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancelar análise
            </button>
          </div>
        ) : undefined
      }
    >
      {/* Hidden native camera & gallery pickers */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void processImageFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void processImageFile(f);
          e.target.value = "";
        }}
      />

      {/* STAGE 1: CAPTURE */}
      {stage === "capture" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">Modo de leitura</span>
            <SlidingTabs<CoverScanMode>
              ariaLabel="Modo de escaneamento de capa"
              size="sm"
              value={mode}
              onChange={setMode}
              items={[
                { value: "auto", label: "Automático" },
                { value: "single", label: "1 Capa" },
                { value: "shelf", label: "Pilha / Prateleira" },
              ]}
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-terracotta)]/45 bg-[var(--accent-terracotta-soft)] p-3 text-xs text-[var(--accent-terracotta)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
              dragOver
                ? "border-[var(--accent-pine)] bg-[var(--accent-pine-soft)]"
                : "border-[var(--border-strong)] bg-[var(--bg-canvas)]"
            }`}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-surface)] text-[var(--accent-pine)] shadow-[var(--shadow-card)] border border-[var(--border-hairline)]">
              {mode === "shelf" ? (
                <Layers className="h-6 w-6" />
              ) : (
                <ScanLine className="h-6 w-6" />
              )}
            </div>

            <h3 className="font-serif-editorial text-lg font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {mode === "single"
                ? "Fotografe a capa do livro"
                : mode === "shelf"
                  ? "Fotografe uma pilha ou prateleira"
                  : "Fotografe 1 capa ou vários livros juntos"}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--ink-muted)]">
              Funciona mesmo em livros antigos ou sem código de barras. Arraste uma imagem aqui,
              use a câmera do celular ou cole com <kbd className="font-mono-tech rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1 py-0.5 text-[10px]">Ctrl+V</kbd>.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="btn-press inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 text-xs font-bold text-white shadow-sm hover:bg-[var(--accent-pine-hover)] cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>Tirar Foto (Câmera)</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="btn-press inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[var(--accent-gold)]" />
                <span>Escolher Foto / Galeria</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px] text-[var(--ink-muted)]">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
              <strong className="text-[var(--ink-primary)]">Capa oficial automática</strong>
              <p className="mt-0.5">Busca a capa limpa da editora e mantém sua foto como opção.</p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
              <strong className="text-[var(--ink-primary)]">Proteção anti-duplicata</strong>
              <p className="mt-0.5">Detecta obras já cadastradas ou no Plano Herança 35 Anos.</p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
              <strong className="text-[var(--ink-primary)]">Dica de foto</strong>
              <p className="mt-0.5">Boa luz sem reflexo; em prateleiras, fotografe as lombadas de frente.</p>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: ANALYZING */}
      {stage === "analyzing" && (
        <div className="flex flex-col items-center py-6 text-center space-y-4">
          {previewUrl && (
            <div className="relative h-56 w-44 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-cover-stage)] shadow-lg">
              <img
                src={previewUrl}
                alt="Foto enviada para leitura"
                className="h-full w-full object-cover opacity-90"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[var(--accent-pine)]/10 via-transparent to-black/35" />
            </div>
          )}

          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)]">
            <Sparkles className="h-4 w-4 text-[var(--accent-gold)] shrink-0" />
            <ThinkingStatus
              states={mode === "shelf" ? SCAN_THINKING_SHELF : SCAN_THINKING_SINGLE}
              className="text-xs"
            />
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            A imagem já foi comprimida automaticamente para resposta rápida.
          </p>
        </div>
      )}

      {/* STAGE 3A: SINGLE BOOK REVIEW */}
      {isSingleReview && singleItem && (
        <div className="space-y-4">
          {sceneSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--ink-secondary)]">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)] shrink-0" />
                <span>{sceneSummary}</span>
              </span>
              {usedModel && (
                <span className="font-mono-tech text-[10px] text-[var(--ink-faint)]">
                  {usedModel}
                </span>
              )}
            </div>
          )}

          {/* Duplicate / Plano Herança match alert */}
          {singleItem.duplicate && (
            <div className="rounded-xl border border-[var(--accent-gold)]/55 bg-[var(--accent-gold-soft)] p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-[var(--ink-primary)]">
                  <GitMerge className="h-4 w-4 text-[var(--accent-pine)] shrink-0" />
                  <span>Obra já encontrada no acervo: &ldquo;{singleItem.duplicate.book.title}&rdquo;</span>
                </div>
                <div className="flex items-center gap-1">
                  {singleItem.duplicate.book.heranca_fase && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#14171A] px-2 py-0.5 text-[10px] font-bold text-[#F5D68B]">
                      <Hourglass className="h-2.5 w-2.5" />
                      {singleItem.duplicate.book.heranca_fase}
                    </span>
                  )}
                  <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
                    {singleItem.duplicate.book.aquisicao || "Desejo"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => updateItem(singleItem.key, (r) => ({ ...r, duplicateAction: "merge" }))}
                  className={`btn-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    singleItem.duplicateAction === "merge"
                      ? "bg-[var(--accent-pine)] text-white"
                      : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                  }`}
                >
                  <Check className="h-3 w-3" />
                  <span>Atualizar registro existente (sem duplicar)</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateItem(singleItem.key, (r) => ({ ...r, duplicateAction: "separate" }))}
                  className={`btn-press rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    singleItem.duplicateAction === "separate"
                      ? "bg-[var(--ink-primary)] text-[var(--bg-surface)]"
                      : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                  }`}
                >
                  Cadastrar edição separada
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:flex-row">
            {/* Cover column + Official vs Captured toggle */}
            <div className="flex shrink-0 flex-col items-center gap-2 sm:w-36">
              <div className="aspect-[2/3] w-32 sm:w-36 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-cover-stage)] shadow-[var(--shadow-book)]">
                {singleItem.draft.cover_url ? (
                  <img
                    src={singleItem.draft.cover_url}
                    alt={singleItem.draft.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <BookCover
                    book={{
                      id: singleItem.key,
                      title: singleItem.draft.title,
                      authors: singleItem.draft.authors,
                      isbn: singleItem.draft.isbn,
                      cover_url: "",
                    }}
                    className="h-full w-full"
                  />
                )}
              </div>

              {singleItem.draft.official_cover_url && singleItem.draft.captured_cover_url ? (
                <div className="flex w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[10.5px] font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleCoverChoice(singleItem.key, "official")}
                    className={`flex-1 rounded-md py-1 transition-colors cursor-pointer ${
                      singleItem.draft.cover_choice === "official"
                        ? "bg-[var(--accent-pine)] text-white"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    Oficial
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCoverChoice(singleItem.key, "captured")}
                    className={`flex-1 rounded-md py-1 transition-colors cursor-pointer ${
                      singleItem.draft.cover_choice === "captured"
                        ? "bg-[var(--accent-pine)] text-white"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    Foto tirada
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)]">
                  <ImageIcon className="h-3 w-3" />
                  {!singleItem.lookupDone
                    ? "Buscando capa oficial..."
                    : singleItem.draft.official_cover_url
                      ? "Capa oficial"
                      : "Usando foto tirada"}
                </span>
              )}
            </div>

            {/* Metadata & Quick Edit */}
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {confidenceBadge(singleItem.draft.confidence)}
                {singleItem.draft.genre && (
                  <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                    {formatDisplayGenre(singleItem.draft.genre)}
                  </span>
                )}
                {singleItem.draft.formato && (
                  <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-muted)]">
                    {singleItem.draft.formato}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <input
                  type="text"
                  aria-label="Título identificado"
                  value={singleItem.draft.title}
                  onChange={(e) =>
                    updateItem(singleItem.key, (r) => ({
                      ...r,
                      draft: { ...r.draft, title: e.target.value },
                    }))
                  }
                  className="font-serif-editorial w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-lg font-bold tracking-[-0.02em] text-[var(--ink-primary)] hover:border-[var(--border-hairline)] focus:border-[var(--accent-gold)] focus:bg-[var(--bg-surface)] focus:outline-none"
                />
                <input
                  type="text"
                  aria-label="Autor identificado"
                  value={singleItem.draft.authors}
                  onChange={(e) =>
                    updateItem(singleItem.key, (r) => ({
                      ...r,
                      draft: { ...r.draft, authors: e.target.value },
                    }))
                  }
                  placeholder="Autor(es)"
                  className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--border-hairline)] focus:border-[var(--accent-gold)] focus:bg-[var(--bg-surface)] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-[var(--ink-muted)]">
                {singleItem.draft.selo && (
                  <span>{formatDisplayPublisher(singleItem.draft.selo)}</span>
                )}
                {singleItem.draft.pais && <span>· {singleItem.draft.pais}</span>}
                {singleItem.draft.ano_pub && (
                  <span className="font-mono-tech">· {singleItem.draft.ano_pub}</span>
                )}
                {singleItem.draft.pages && (
                  <span className="font-mono-tech">· {singleItem.draft.pages}p</span>
                )}
                {singleItem.draft.isbn && (
                  <span className="font-mono-tech">· ISBN {singleItem.draft.isbn}</span>
                )}
              </div>

              {singleItem.draft.synopsis && (
                <p className="line-clamp-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {singleItem.draft.synopsis}
                </p>
              )}

              {singleItem.draft.visual_notes && (
                <p className="text-[11px] italic text-[var(--ink-faint)]">
                  Nota visual: {singleItem.draft.visual_notes}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1 text-xs">
                <span className="text-[var(--ink-muted)]">Situação:</span>
                <select
                  aria-label="Situação no acervo"
                  value={defaultAquisicao}
                  onChange={(e) => setDefaultAquisicao(e.target.value as "Adquirido" | "Desejo")}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)]"
                >
                  <option value="Adquirido">Adquirido</option>
                  <option value="Desejo">Lista de Desejos</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 3B: MULTIPLE BOOKS (STACK / SHELF REVIEW) */}
      {stage === "review" && items.length > 1 && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)] shrink-0" />
              <span className="font-semibold text-[var(--ink-primary)]">
                {items.length} livros identificados na foto
              </span>
              <span className="font-mono-tech rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-muted)]">
                {selectedItems.length} selecionados
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Situação padrão para o lote"
                value={defaultAquisicao}
                onChange={(e) => setDefaultAquisicao(e.target.value as "Adquirido" | "Desejo")}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <option value="Adquirido">Cadastrar como Adquirido</option>
                <option value="Desejo">Cadastrar como Desejo</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const allChecked = selectedItems.length === items.length;
                  setItems((prev) => prev.map((r) => ({ ...r, selected: !allChecked })));
                }}
                className="btn-press rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                {selectedItems.length === items.length ? "Desmarcar todos" : "Marcar todos"}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {items.map((row) => (
              <div
                key={row.key}
                className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                  row.selected
                    ? "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 opacity-75"
                }`}
              >
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(e) =>
                    updateItem(row.key, (r) => ({ ...r, selected: e.target.checked }))
                  }
                  aria-label={`Selecionar ${row.draft.title}`}
                  className="mt-2 h-4 w-4 shrink-0 accent-[var(--accent-pine)] cursor-pointer"
                />

                <div className="aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-cover-stage)] shadow-sm">
                  {row.draft.cover_url ? (
                    <img
                      src={row.draft.cover_url}
                      alt={row.draft.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <BookCover
                      book={{
                        id: row.key,
                        title: row.draft.title,
                        authors: row.draft.authors,
                        isbn: row.draft.isbn,
                        cover_url: "",
                      }}
                      className="h-full w-full"
                      compact
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={row.draft.title}
                      onChange={(e) =>
                        updateItem(row.key, (r) => ({
                          ...r,
                          draft: { ...r.draft, title: e.target.value },
                        }))
                      }
                      aria-label="Título"
                      className="font-serif-editorial min-w-[180px] flex-1 rounded-md border border-transparent bg-transparent px-1 text-[15px] font-bold text-[var(--ink-primary)] hover:border-[var(--border-hairline)] focus:border-[var(--accent-gold)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                    />
                    <div className="flex shrink-0 items-center gap-1.5">
                      {confidenceBadge(row.draft.confidence)}
                      <button
                        type="button"
                        title="Abrir este livro completo no formulário"
                        onClick={() => void handleReviewSingleInForm(row)}
                        className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                    <input
                      type="text"
                      value={row.draft.authors}
                      onChange={(e) =>
                        updateItem(row.key, (r) => ({
                          ...r,
                          draft: { ...r.draft, authors: e.target.value },
                        }))
                      }
                      aria-label="Autor"
                      placeholder="Autor"
                      className="min-w-[140px] max-w-[240px] rounded-md border border-transparent bg-transparent px-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-hairline)] focus:border-[var(--accent-gold)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                    />
                    {row.draft.selo && <span>· {formatDisplayPublisher(row.draft.selo)}</span>}
                    {row.draft.genre && <span>· {formatDisplayGenre(row.draft.genre)}</span>}
                    {row.draft.pages && <span className="font-mono-tech">· {row.draft.pages}p</span>}
                    {row.draft.isbn && <span className="font-mono-tech">· {row.draft.isbn}</span>}
                  </div>

                  {row.duplicate && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2.5 py-1.5 text-[11px]">
                      <GitMerge className="h-3.5 w-3.5 text-[var(--accent-pine)] shrink-0" />
                      <span className="font-semibold text-[var(--ink-primary)]">
                        Já no acervo ({row.duplicate.book.aquisicao || "Desejo"}
                        {row.duplicate.book.heranca_fase ? ` · ${row.duplicate.book.heranca_fase}` : ""})
                      </span>
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(row.key, (r) => ({
                              ...r,
                              selected: true,
                              duplicateAction: "merge",
                            }))
                          }
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold cursor-pointer ${
                            row.duplicateAction === "merge"
                              ? "bg-[var(--accent-pine)] text-white"
                              : "bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          Atualizar existente
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(row.key, (r) => ({
                              ...r,
                              duplicateAction: "separate",
                            }))
                          }
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold cursor-pointer ${
                            row.duplicateAction === "separate"
                              ? "bg-[var(--ink-primary)] text-[var(--bg-surface)]"
                              : "bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          Nova edição
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ModalShell>
  );
}
