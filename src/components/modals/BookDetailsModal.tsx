import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Lightbulb,
  NotebookPen,
  Pencil,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { ModalShell } from "../ui/ModalShell";
import { BookCover } from "../ui/BookCover";
import { CountryBadge } from "../ui/CountryBadge";
import { setCachedCover, uploadCoverImage } from "../../lib/coverService";
import {
  formatCurrencyBRL,
  getAmazonUrl,
  getTierMeta,
  parsePageNumber,
} from "../../lib/bookUtils";
import {
  computeBookDifficulty,
  getLevelMeta,
  resolveBookTrailCategory,
} from "../../lib/readingTrailEngine";
import type { Book } from "../../types/book";

interface BookDetailsModalProps {
  book: Book | null;
  onClose: () => void;
  onEdit: (book: Book, initialTab?: string) => void;
  onDelete: (book: Book) => void;
  onOpenJournal: (book: Book) => void;
  onUpdateBook: (bookId: string, patch: Record<string, unknown>) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

export function BookDetailsModal({
  book,
  onClose,
  onEdit,
  onDelete,
  onOpenJournal,
  onUpdateBook,
  onNotify,
}: BookDetailsModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [fetchingSynopsis, setFetchingSynopsis] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  if (!book) {
    return <ModalShell open={false} onClose={onClose} title="" children={null} />;
  }

  const tier = getTierMeta(book.nota);
  const totalPages = parsePageNumber(book.pages);
  const readPages = book.paginas_lidas || 0;
  const pct = totalPages > 0 ? Math.min(100, Math.round((readPages / totalPages) * 100)) : 0;
  const dica = book.heranca_dica_info;
  const difficulty = computeBookDifficulty(book);
  const trailCategory = resolveBookTrailCategory(book);
  const levelMeta = getLevelMeta(difficulty.effectiveLevel);

  const handleCoverUpload = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadCoverImage(file, book.id);
      await onUpdateBook(book.id, { cover_url: res.url });
      setCachedCover(book.id, res.url);
      onNotify(
        "success",
        "Capa atualizada",
        `${res.method === "storage" ? "Salva no Firebase Storage" : "Otimizada no banco"} (${res.sizeKb} KB)`
      );
    } catch (err) {
      onNotify("error", "Erro ao atualizar capa", (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleFetchSynopsis = async () => {
    setFetchingSynopsis(true);
    try {
      let synopsis = "";
      const cleanIsbn = (book.isbn || "").replace(/[^0-9X]/gi, "");
      if (cleanIsbn) {
        const [br, gb] = await Promise.all([
          fetch(`https://brasilapi.com.br/api/isbn/v1/${cleanIsbn}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${cleanIsbn}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        synopsis = br?.synopsis || gb?.items?.[0]?.volumeInfo?.description || "";
      }

      let aiErrorMsg = "";
      if (!synopsis) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 55_000);
        try {
          const resp = await fetch("/api/ai/enrich-book", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              isbn: book.isbn,
              title: book.title,
              authors: book.authors,
              selo: book.selo,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data.ok && data.fields?.synopsis) {
            synopsis = data.fields.synopsis;
          } else if (!resp.ok || !data.ok) {
            aiErrorMsg =
              data.error ||
              (resp.status === 504
                ? "A consulta à IA excedeu o tempo limite (504). Tente novamente."
                : `Não foi possível consultar a IA (HTTP ${resp.status}).`);
          }
        } catch (err) {
          aiErrorMsg =
            (err as Error).name === "AbortError"
              ? "A consulta à IA demorou mais do que o esperado. Tente novamente."
              : (err as Error).message;
        } finally {
          window.clearTimeout(timeoutId);
        }
      }

      if (!synopsis) {
        onNotify(
          "warning",
          aiErrorMsg ? "Não foi possível consultar a IA" : "Sinopse não encontrada",
          aiErrorMsg || "Tente editar a ficha ou consultar a IA no modal de edição."
        );
        return;
      }

      await onUpdateBook(book.id, { synopsis, "raw_data.Sinopse": synopsis });
      onNotify("success", "Sinopse salva no acervo");
    } catch (err) {
      onNotify("error", "Erro ao buscar sinopse", (err as Error).message);
    } finally {
      setFetchingSynopsis(false);
    }
  };

  const handleShare = () => {
    const url = `${window.location.origin}${window.location.pathname}?book=${encodeURIComponent(book.id)}`;
    navigator.clipboard
      .writeText(url)
      .then(() => onNotify("success", "Link da obra copiado", url))
      .catch(() => onNotify("info", "Link da obra", url));
  };

  const handleCopyIsbn = () => {
    if (!book.isbn) return;
    navigator.clipboard
      .writeText(book.isbn)
      .then(() => onNotify("success", `ISBN ${book.isbn} copiado`))
      .catch(() => {});
  };

  const metaItems = [
    { label: "ISBN", value: book.isbn, copyable: true },
    { label: "Tradutor(es)", value: book.tradutor },
    { label: "Selo / Editora", value: book.selo },
    { label: "Grupo Editorial", value: book.grupo },
    { label: "Coleção", value: book.colecao },
    { label: "Publicação", value: book.ano_pub },
    { label: "Formato", value: book.formato },
    { label: "Páginas", value: totalPages > 0 ? String(totalPages) : "" },
    { label: "Gênero do Autor", value: book.genero_autor },
    { label: "Situação", value: book.aquisicao },
    { label: "Preço Pago", value: formatCurrencyBRL(book.preco) },
    { label: "Ano de Compra", value: book.ano_compra ? String(book.ano_compra) : "" },
    { label: "Leitura", value: [book.mes_leitura, book.ano_leitura].filter(Boolean).join(" / ") },
    { label: "Como Adquiri", value: book.como_adquiri },
    { label: "Indicação", value: book.indicacao },
    { label: "Por que li?", value: book.porque_li },
  ].filter((m) => m.value);

  return (
    <ModalShell
      open={Boolean(book)}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      title={book.title}
      subtitle={book.authors || "Autor não informado"}
      headerExtra={
        <button
          type="button"
          onClick={handleShare}
          title="Copiar link direto desta obra"
          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Compartilhar</span>
        </button>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenJournal(book)}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-3.5 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] cursor-pointer"
            >
              <NotebookPen className="h-3.5 w-3.5" />
              Diário de Leitura
            </button>
            <a
              href={getAmazonUrl(book)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
            >
              <span>Amazon</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(book);
              }}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
            <button
              type="button"
              onClick={() => onDelete(book)}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-terracotta)]/40 bg-[var(--accent-terracotta-soft)] px-3.5 py-2 text-xs font-bold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)] hover:text-white cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir
            </button>
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[210px_1fr]">
        {/* Left: Enlarged Cover + Upload */}
        <div className="flex flex-col items-center gap-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleCoverUpload(f);
            }}
            className={`relative aspect-[2/3] w-48 overflow-hidden rounded-r-xl rounded-l-[4px] shadow-lg ${
              dragActive ? "ring-2 ring-[var(--accent-gold)] scale-[1.01]" : ""
            }`}
          >
            <BookCover book={book} className="h-full w-full" />
          </div>

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="btn-press inline-flex w-48 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--ink-primary)] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Enviando capa..." : "Alterar / Enviar capa"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleCoverUpload(f);
              e.target.value = "";
            }}
          />

          {/* Reading progress */}
          {totalPages > 0 && (
            <div className="w-48 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-3 text-xs">
              <div className="flex justify-between font-semibold text-[var(--ink-secondary)]">
                <span>Progresso</span>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-pine)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-[var(--ink-muted)] tabular-nums">
                {readPages} de {totalPages} páginas
              </div>
            </div>
          )}
        </div>

        {/* Right: Badges, Synopsis, Metadata, Herança */}
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {book.genre && (
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-bold text-[var(--ink-primary)]">
                {book.genre}
              </span>
            )}
            {book.pais && <CountryBadge country={book.pais} />}
            {book.status && (
              <span className="rounded-full bg-[var(--accent-pine-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-pine)]">
                {book.status}
              </span>
            )}
            {tier && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-gold)] px-3 py-1 text-xs font-bold text-[#181C20]">
                <Star className="h-3 w-3 fill-current" />
                {tier.label}
              </span>
            )}
          </div>

          {/* Synopsis */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Sinopse
              </h3>
              {!book.synopsis && (
                <button
                  type="button"
                  disabled={fetchingSynopsis}
                  onClick={handleFetchSynopsis}
                  className="btn-press inline-flex items-center gap-1 rounded-lg bg-[var(--accent-pine-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-pine)] hover:bg-[var(--accent-pine)] hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  {fetchingSynopsis ? <Sparkles className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
                  {fetchingSynopsis ? "Buscando..." : "Buscar sinopse online"}
                </button>
              )}
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink-secondary)]">
              {book.synopsis || "Sinopse ainda não cadastrada para esta obra."}
            </p>
          </div>

          {/* Trilha de Leitura Summary */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-pine)]">
                <Compass className="h-3.5 w-3.5" />
                Trilha de Leitura
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(book, "trilha");
                }}
                className="text-[11px] font-semibold text-[var(--accent-pine)] hover:underline cursor-pointer"
              >
                Ajustar pontuação
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {trailCategory === "trilha" ? (
                <span className="rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-pine)]">
                  {levelMeta.label}
                </span>
              ) : (
                <span className="rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold text-[var(--ink-secondary)]">
                  {trailCategory === "infantil"
                    ? "0 · Infantil (opcional)"
                    : "Consulta / fora da trilha"}
                </span>
              )}
              {difficulty.source === "calculated" && difficulty.totalPoints !== null && (
                <span className="tabular-nums rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)]">
                  {difficulty.totalPoints} pts (L{book.trilha_linguagem} · E{book.trilha_estrutura} · D
                  {book.trilha_densidade} · P{difficulty.extensionPoints})
                </span>
              )}
              {difficulty.source === "manual" && (
                <span className="rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-gold)]">
                  Nível manual
                </span>
              )}
              {difficulty.source === "unscored" && trailCategory === "trilha" && (
                <span className="rounded-full border border-dashed border-[var(--border-strong)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)]">
                  Estimativa (não pontuado)
                </span>
              )}
              {book.trilha_serie && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]">
                  Série: {book.trilha_serie}
                  {book.trilha_serie_ordem ? ` #${book.trilha_serie_ordem}` : ""}
                </span>
              )}
            </div>
            {book.trilha_porque_agora && (
              <p className="text-xs italic text-[var(--ink-secondary)]">
                “{book.trilha_porque_agora}”
              </p>
            )}
            {book.trilha_alertas.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-terracotta)]">
                  <AlertTriangle className="h-3 w-3" />
                  Maturidade:
                </span>
                {book.trilha_alertas.map((a) => (
                  <span
                    key={a}
                    className="rounded-full bg-[var(--accent-terracotta-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-terracotta)]"
                  >
                    {a}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Heritage Curation Tip */}
          {(dica || book.heranca_fase || book.heranca_motivo) && (
            <div className="rounded-xl border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                  <Lightbulb className="h-4 w-4" />
                  Biblioteca Herança {book.heranca_fase ? `· ${book.heranca_fase}` : ""}
                </span>
                {dica?.prioridade && (
                  <span className="tabular-nums rounded-full bg-[var(--accent-gold)] px-2.5 py-0.5 text-[11px] font-bold text-[#181C20]">
                    Prioridade #{dica.prioridade}
                  </span>
                )}
              </div>
              {book.heranca_ano && (
                <div className="text-xs font-semibold text-[var(--ink-primary)]">
                  {book.heranca_ano} {book.heranca_papel ? `· ${book.heranca_papel}` : ""}
                </div>
              )}
              {dica?.dica && (
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{dica.dica}</p>
              )}
              {dica?.editoras_sugeridas && dica.editoras_sugeridas.length > 0 && (
                <div className="text-xs text-[var(--ink-muted)]">
                  <strong>Editoras sugeridas:</strong> {dica.editoras_sugeridas.join(", ")}
                </div>
              )}
              {book.heranca_motivo && (
                <blockquote className="border-l-2 border-[var(--accent-gold)] pl-3 text-xs italic text-[var(--ink-primary)]">
                  “{book.heranca_motivo}”
                </blockquote>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { ok: book.heranca_capadura, label: "Capa Dura" },
                  { ok: book.heranca_costurado, label: "Miolo Costurado" },
                  { ok: book.heranca_papelalcalino, label: "Papel Alcalino" },
                  { ok: book.heranca_traducao, label: "Tradução Referência" },
                ]
                  .filter((s) => s.ok)
                  .map((s) => (
                    <span
                      key={s.label}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)]"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {s.label}
                    </span>
                  ))}
              </div>
            </div>
          )}

          {/* Technical Metadata Grid */}
          <div>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Ficha Técnica
            </h3>
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {metaItems.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
                >
                  <dt className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 flex items-center justify-between gap-1 text-xs font-semibold text-[var(--ink-primary)]">
                    <span className="truncate" title={item.value}>
                      {item.value}
                    </span>
                    {item.copyable && (
                      <button
                        type="button"
                        onClick={handleCopyIsbn}
                        title="Copiar ISBN"
                        className="shrink-0 text-[var(--ink-muted)] hover:text-[var(--accent-gold)] cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
