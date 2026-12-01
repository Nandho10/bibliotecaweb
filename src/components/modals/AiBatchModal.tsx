import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Play, Sparkles, Square, XCircle } from "lucide-react";
import { ModalShell } from "../ui/ModalShell";
import { ThinkingStatus } from "../ui/ThinkingStatus";
import { isBookFieldEmpty, isForeignBook, STANDARD_LITERARY_GENRES } from "../../lib/bookUtils";
import { normalizeCountryName } from "../../data/paises";
import type { AiEnrichResponse, Book, DropdownLists } from "../../types/book";

interface AiBatchModalProps {
  open: boolean;
  onClose: () => void;
  allBooks: Book[];
  filteredBooks: Book[];
  dropdownLists: DropdownLists;
  isSignedIn: boolean;
  onMergeBook: (bookId: string, patch: Record<string, unknown>) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

const BATCH_FIELDS = [
  { id: "synopsis", label: "Sinopse" },
  { id: "genre", label: "Classificação Literária" },
  { id: "tradutor", label: "Tradutor (estrangeiros)" },
  { id: "authors", label: "Autor" },
  { id: "pais", label: "País de Origem" },
  { id: "genero_autor", label: "Gênero do Autor" },
  { id: "editora", label: "Selo / Grupo / Coleção" },
  { id: "pub", label: "Ano & Páginas" },
];

export function AiBatchModal({
  open,
  onClose,
  allBooks,
  filteredBooks,
  dropdownLists,
  isSignedIn,
  onMergeBook,
  onNotify,
}: AiBatchModalProps) {
  const [scope, setScope] = useState("missing_any");
  const [limit, setLimit] = useState("25");
  const [selectedFields, setSelectedFields] = useState<Set<string>>(
    () => new Set(["synopsis", "genre", "tradutor", "pais", "genero_autor"])
  );
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState({ pct: 0, status: "", updated: 0, skipped: 0, errors: 0 });
  const [logs, setLogs] = useState<Array<{ id: string; tone: "ok" | "skip" | "err"; text: string }>>([]);

  useEffect(() => {
    return () => {
      stopRef.current = true;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const diagnosis = useMemo(
    () => ({
      noSynopsis: allBooks.filter((b) => isBookFieldEmpty(b.synopsis)).length,
      noGenre: allBooks.filter((b) => isBookFieldEmpty(b.genre)).length,
      noTradutor: allBooks.filter((b) => isBookFieldEmpty(b.tradutor) && isForeignBook(b)).length,
      noPais: allBooks.filter((b) => isBookFieldEmpty(b.pais)).length,
      noGenAutor: allBooks.filter((b) => isBookFieldEmpty(b.genero_autor)).length,
    }),
    [allBooks]
  );

  const candidates = useMemo(() => {
    const base = scope === "filtered_missing" ? filteredBooks : allBooks;
    const needs = (b: Book) => {
      if (!b.title && !b.isbn) return false;
      if (selectedFields.has("synopsis") && isBookFieldEmpty(b.synopsis)) return true;
      if (selectedFields.has("genre") && isBookFieldEmpty(b.genre)) return true;
      if (selectedFields.has("tradutor") && isBookFieldEmpty(b.tradutor) && isForeignBook(b)) return true;
      if (selectedFields.has("authors") && isBookFieldEmpty(b.authors)) return true;
      if (selectedFields.has("pais") && isBookFieldEmpty(b.pais)) return true;
      if (selectedFields.has("genero_autor") && isBookFieldEmpty(b.genero_autor)) return true;
      if (selectedFields.has("editora") && (isBookFieldEmpty(b.selo) || isBookFieldEmpty(b.grupo))) return true;
      if (selectedFields.has("pub") && (isBookFieldEmpty(b.ano_pub) || isBookFieldEmpty(b.pages))) return true;
      return false;
    };

    const matched = base.filter((b) => {
      if (!b.title && !b.isbn) return false;
      if (scope === "missing_synopsis") return isBookFieldEmpty(b.synopsis);
      if (scope === "missing_genre") return isBookFieldEmpty(b.genre);
      if (scope === "missing_tradutor") return isBookFieldEmpty(b.tradutor) && isForeignBook(b);
      if (scope === "missing_pais_autor") return isBookFieldEmpty(b.pais) || isBookFieldEmpty(b.genero_autor);
      return needs(b);
    });

    const queue = limit === "all" ? matched : matched.slice(0, parseInt(limit, 10) || 25);
    return { totalMatched: matched.length, queue };
  }, [allBooks, filteredBooks, scope, limit, selectedFields]);

  const toggleField = (id: string) => {
    setSelectedFields((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startBatch = async () => {
    if (running) return;
    if (!isSignedIn) {
      onNotify("warning", "Login necessário", "Conecte-se com sua conta Google de administrador para gravar em lote no Firestore.");
      return;
    }
    if (selectedFields.size === 0 || candidates.queue.length === 0) return;

    setRunning(true);
    stopRef.current = false;
    setLogs([]);
    let updated = 0;
    let skipped = 0;
    let errors = 0;
    const queue = candidates.queue;
    const allowedGenres = [...new Set([...STANDARD_LITERARY_GENRES, ...(dropdownLists.generos_literarios || [])])];

    for (let i = 0; i < queue.length; i++) {
      if (stopRef.current) {
        setLogs((prev) => [
          { id: `stop_${i}`, tone: "skip", text: "Interrompido pelo usuário. Livros anteriores já foram salvos." },
          ...prev,
        ]);
        break;
      }

      const book = queue[i];
      setProgress({
        pct: Math.round((i / queue.length) * 100),
        status: `${i + 1}/${queue.length}: ${book.title}`,
        updated,
        skipped,
        errors,
      });

      const controller = new AbortController();
      abortRef.current = controller;
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 55_000);

      try {
        const resp = await fetch("/api/ai/enrich-book", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            isbn: book.isbn,
            title: book.title,
            authors: book.authors,
            tradutor: book.tradutor,
            pais: book.pais,
            ano_pub: book.ano_pub,
            selo: book.selo,
            grupo: book.grupo,
            colecao: book.colecao,
            pages: book.pages,
            genre: book.genre,
            genero_autor: book.genero_autor,
            formato: book.formato,
            synopsis: book.synopsis,
            allowed_genres: allowedGenres,
            overwrite: false,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as AiEnrichResponse;
        if (!resp.ok || !data.ok || !data.fields) {
          errors++;
          const errText =
            data.error ||
            (resp.status === 504
              ? "Tempo limite excedido no servidor (504)."
              : `HTTP ${resp.status}`);
          setLogs((prev) => [
            { id: `${book.id}_${i}`, tone: "err", text: `${book.title}: ${errText}` },
            ...prev,
          ]);
          if (
            data.code === "AI_NOT_CONFIGURED" ||
            data.code === "AI_AUTH_ERROR" ||
            data.code === "AI_QUOTA_EXCEEDED" ||
            resp.status === 401 ||
            resp.status === 429
          ) {
            break;
          }
          continue;
        }

        const f = data.fields;
        const patch: Record<string, unknown> = {};
        const rawPatch: Record<string, unknown> = {};
        const labels: string[] = [];

        if (selectedFields.has("synopsis") && isBookFieldEmpty(book.synopsis) && !isBookFieldEmpty(f.synopsis)) {
          patch.synopsis = f.synopsis;
          rawPatch["Sinopse"] = f.synopsis;
          labels.push("Sinopse");
        }
        if (selectedFields.has("genre") && isBookFieldEmpty(book.genre) && !isBookFieldEmpty(f.genre)) {
          patch.genre = f.genre;
          rawPatch["Classificação literária"] = f.genre;
          rawPatch["Gênero"] = f.genre;
          labels.push(`Classificação (${f.genre})`);
        }
        if (selectedFields.has("tradutor") && isBookFieldEmpty(book.tradutor) && !isBookFieldEmpty(f.tradutor)) {
          rawPatch["Tradutor"] = f.tradutor;
          labels.push(`Tradutor (${f.tradutor})`);
        }
        if (selectedFields.has("authors") && isBookFieldEmpty(book.authors) && !isBookFieldEmpty(f.authors)) {
          patch.authors = f.authors;
          labels.push("Autor");
        }
        if (selectedFields.has("pais") && isBookFieldEmpty(book.pais) && !isBookFieldEmpty(f.pais)) {
          const norm = (normalizeCountryName(f.pais) as string) || f.pais;
          patch.pais = norm;
          rawPatch["País"] = norm;
          labels.push(`País (${norm})`);
        }
        if (selectedFields.has("genero_autor") && isBookFieldEmpty(book.genero_autor) && !isBookFieldEmpty(f.genero_autor)) {
          rawPatch["Gênero do autor"] = f.genero_autor;
          labels.push("Gênero autor");
        }
        if (selectedFields.has("editora")) {
          if (isBookFieldEmpty(book.selo) && !isBookFieldEmpty(f.selo)) {
            rawPatch["Selo"] = f.selo;
            labels.push("Selo");
          }
          if (isBookFieldEmpty(book.grupo) && !isBookFieldEmpty(f.grupo)) {
            rawPatch["Grupo editorial"] = f.grupo;
            patch.publisher = f.grupo;
            labels.push("Grupo");
          }
          if (isBookFieldEmpty(book.colecao) && !isBookFieldEmpty(f.colecao)) {
            patch.colecao = f.colecao;
            rawPatch["Coleção"] = f.colecao;
            labels.push("Coleção");
          }
        }
        if (selectedFields.has("pub")) {
          if (isBookFieldEmpty(book.ano_pub) && !isBookFieldEmpty(f.ano_pub)) {
            rawPatch["Ano de Publicação"] = f.ano_pub;
            labels.push("Ano");
          }
          if (isBookFieldEmpty(book.pages) && Number(f.pages) > 0) {
            patch.pages = String(Number(f.pages));
            labels.push("Páginas");
          }
        }

        if (Object.keys(rawPatch).length > 0) patch.raw_data = rawPatch;

        if (Object.keys(patch).length > 0) {
          await onMergeBook(book.id, patch);
          updated++;
          setLogs((prev) => [
            { id: `${book.id}_${i}`, tone: "ok", text: `${book.title} → ${labels.join(", ")}` },
            ...prev,
          ]);
        } else {
          skipped++;
          setLogs((prev) => [
            { id: `${book.id}_${i}`, tone: "skip", text: `${book.title}: sem novos dados para adicionar.` },
            ...prev,
          ]);
        }
      } catch (err) {
        if (controller.signal.aborted && !timedOut) {
          setLogs((prev) => [
            { id: `stop_${i}`, tone: "skip", text: "Interrompido pelo usuário. Livros anteriores já foram salvos." },
            ...prev,
          ]);
          break;
        }
        errors++;
        setLogs((prev) => [
          {
            id: `${book.id}_${i}`,
            tone: "err",
            text: `${book.title}: ${timedOut ? "Tempo limite excedido (55s)." : (err as Error).message}`,
          },
          ...prev,
        ]);
      } finally {
        window.clearTimeout(timeoutId);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }

      if (i < queue.length - 1 && !stopRef.current) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    setProgress({
      pct: 100,
      status: stopRef.current ? "Lote pausado" : "Lote concluído",
      updated,
      skipped,
      errors,
    });
    setRunning(false);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      disableClose={running}
      maxWidthClass="max-w-3xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[var(--accent-gold)]" />
          Enriquecimento em Lote com IA (Gemini)
        </span>
      }
      subtitle="Preenche automaticamente campos vazios no Firestore sem sobrescrever o que você já cadastrou."
      footer={
        <>
          <span className="tabular-nums text-xs font-semibold text-[var(--ink-muted)]">
            {candidates.queue.length < candidates.totalMatched
              ? `${candidates.queue.length} neste lote (de ${candidates.totalMatched} pendentes)`
              : `${candidates.queue.length} livro(s) na fila`}
          </span>
          <div className="flex items-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={() => {
                  stopRef.current = true;
                  abortRef.current?.abort();
                }}
                className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-terracotta)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                Parar após livro atual
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={candidates.queue.length === 0 || selectedFields.size === 0}
                  onClick={() => void startBatch()}
                  className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#181C20] px-4 py-2 text-xs font-bold text-[#F5D68B] hover:bg-[#232930] disabled:opacity-40 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  Iniciar Enriquecimento
                </button>
              </>
            )}
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {/* Diagnosis Strip */}
        <div className="flex flex-wrap gap-2 text-xs tabular-nums">
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-semibold">
            {diagnosis.noSynopsis} sem sinopse
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-semibold">
            {diagnosis.noGenre} sem classificação
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-semibold">
            {diagnosis.noTradutor} estrangeiros sem tradutor
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-semibold">
            {diagnosis.noPais} sem país
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-semibold">
            {diagnosis.noGenAutor} sem gênero do autor
          </span>
        </div>

        {/* Scope + Limit */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Escopo da fila
            </label>
            <select
              disabled={running}
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]"
            >
              <option value="missing_any">Todos os livros com campos pendentes</option>
              <option value="filtered_missing">Apenas os livros filtrados atualmente</option>
              <option value="missing_synopsis">Apenas livros sem sinopse</option>
              <option value="missing_genre">Apenas livros sem classificação literária</option>
              <option value="missing_tradutor">Apenas estrangeiros sem tradutor</option>
              <option value="missing_pais_autor">Sem país ou gênero do autor</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Tamanho máximo do lote
            </label>
            <select
              disabled={running}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)]"
            >
              <option value="10">Até 10 livros</option>
              <option value="25">Até 25 livros</option>
              <option value="50">Até 50 livros</option>
              <option value="100">Até 100 livros</option>
              <option value="all">Todos os pendentes</option>
            </select>
          </div>
        </div>

        {/* Fields */}
        <div>
          <label className="mb-2 block text-xs font-semibold text-[var(--ink-secondary)]">
            Campos que a IA pode preencher quando estiverem vazios
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BATCH_FIELDS.map((f) => (
              <label
                key={f.id}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={running}
                  checked={selectedFields.has(f.id)}
                  onChange={() => toggleField(f.id)}
                  className="h-3.5 w-3.5 accent-[var(--accent-pine)]"
                />
                <span className="truncate">{f.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Live Progress & Logs */}
        {(running || logs.length > 0) && (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {running ? (
                <ThinkingStatus
                  states={[progress.status || "Consultando IA Gemini...", "Validando ficha bibliográfica..."]}
                  className="text-xs font-semibold"
                />
              ) : (
                <span className="font-bold text-[var(--accent-pine)]">{progress.status}</span>
              )}
              <span className="tabular-nums font-bold text-[var(--ink-primary)]">{progress.pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="progress-fill h-full rounded-full bg-[var(--accent-pine)]"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
            <div className="flex gap-4 text-[11px] font-semibold tabular-nums">
              <span className="text-[var(--accent-pine)]">Atualizados: {progress.updated}</span>
              <span className="text-[var(--ink-muted)]">Mantidos: {progress.skipped}</span>
              <span className="text-[var(--accent-terracotta)]">Erros: {progress.errors}</span>
            </div>

            <div className="thin-scroll max-h-44 space-y-1.5 overflow-y-auto border-t border-[var(--border-hairline)] pt-2.5 text-xs">
              {logs.map((entry) => (
                <div key={entry.id} className="flex items-start gap-1.5">
                  {entry.tone === "ok" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                  ) : entry.tone === "err" ? (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-terracotta)]" />
                  ) : null}
                  <span
                    className={
                      entry.tone === "err"
                        ? "text-[var(--accent-terracotta)]"
                        : entry.tone === "ok"
                          ? "text-[var(--ink-primary)]"
                          : "text-[var(--ink-muted)]"
                    }
                  >
                    {entry.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
