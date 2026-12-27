import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { Html5Qrcode, Html5QrcodeScannerState, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, CheckCircle2, Hourglass, Image as ImageIcon, Lightbulb, Plus, Trash2 } from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { ModalShell } from "../ui/ModalShell";
import { TABLE_COLUMNS } from "../views/TableView";
import { HERANCA_PLAN_DATA } from "../../data/herancaPlan";
import { normalizeHerancaAno } from "../../lib/bookUtils";
import { db } from "../../lib/firebase";
import type { Book, DropdownLists } from "../../types/book";

/* ── 1. Barcode Scanner Modal ─────────────────────────────────── */
const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
];

async function safeStopHtml5Qrcode(instance: Html5Qrcode | null): Promise<void> {
  if (!instance) return;
  try {
    const state = instance.getState();
    if (
      state === Html5QrcodeScannerState.SCANNING ||
      state === Html5QrcodeScannerState.PAUSED
    ) {
      await instance.stop();
    }
  } catch {
    // html5-qrcode throws synchronously if already stopped/transitioning; ignore safely
  }
  try {
    instance.clear();
  } catch {
    // Ignore if target DOM element was already removed
  }
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (isbn: string) => void;
}) {
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Iniciando câmera...");
  const [photoLoading, setPhotoLoading] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);
  onDetectedRef.current = onDetected;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    handledRef.current = false;
    setError("");
    setStatus("Iniciando câmera...");

    const finishWithIsbn = (cleanIsbn: string) => {
      if (handledRef.current || cancelled) return;
      handledRef.current = true;
      setStatus(`ISBN ${cleanIsbn} detectado!`);
      const active = scannerRef.current;
      scannerRef.current = null;
      void safeStopHtml5Qrcode(active).finally(() => {
        onDetectedRef.current(cleanIsbn);
        onCloseRef.current();
      });
    };

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      const container = document.getElementById("react-barcode-reader");
      if (!container) return;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus("");
        setError(
          "A câmera ao vivo não está disponível neste navegador (verifique se o site está em HTTPS). Use o botão 'Ler de uma foto' abaixo."
        );
        return;
      }

      const scanner = new Html5Qrcode("react-barcode-reader", {
        formatsToSupport: BARCODE_FORMATS,
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });
      scannerRef.current = scanner;

      const scanConfig = {
        fps: 10,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const maxW = Math.max(50, viewfinderWidth - 16);
          const maxH = Math.max(50, viewfinderHeight - 16);
          return {
            width: Math.max(50, Math.min(280, Math.floor(viewfinderWidth * 0.85), maxW)),
            height: Math.max(50, Math.min(140, Math.floor(viewfinderHeight * 0.45), maxH)),
          };
        },
      };

      const onScanSuccess = (decoded: string) => {
        if (handledRef.current || cancelled) return;
        const clean = String(decoded || "").replace(/[^0-9X]/gi, "");
        if (clean.length === 10 || clean.length === 13) {
          finishWithIsbn(clean);
        }
      };

      const tryStart = async (cameraIdOrConfig: string | MediaTrackConstraints) => {
        await scanner.start(cameraIdOrConfig, scanConfig, onScanSuccess, () => {});
      };

      try {
        try {
          await tryStart({ facingMode: "environment" });
        } catch (primaryErr) {
          if (cancelled) {
            await safeStopHtml5Qrcode(scanner);
            return;
          }
          // Fallback: enumerate cameras and pick rear/back camera or first available
          const cameras = await Html5Qrcode.getCameras().catch(() => []);
          if (cameras.length > 0 && !cancelled) {
            const backCam =
              cameras.find((c) => /back|rear|traseira|environment/i.test(c.label)) ||
              cameras[cameras.length - 1];
            await tryStart(backCam.id);
          } else {
            throw primaryErr;
          }
        }

        if (cancelled) {
          if (scannerRef.current === scanner) scannerRef.current = null;
          await safeStopHtml5Qrcode(scanner);
          return;
        }
        setStatus("Aponte a câmera traseira para o código de barras ISBN.");
      } catch (err) {
        if (scannerRef.current === scanner) scannerRef.current = null;
        await safeStopHtml5Qrcode(scanner);
        if (!cancelled) {
          setStatus("");
          const msg = err instanceof Error ? err.message : String(err || "erro desconhecido");
          setError(
            `Não foi possível iniciar a câmera (${msg}). Verifique a permissão da câmera ou use 'Ler de uma foto' abaixo.`
          );
        }
      }
    }, 240);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      const active = scannerRef.current;
      scannerRef.current = null;
      void safeStopHtml5Qrcode(active);
    };
  }, [open]);

  const handlePhotoScan = async (file: File) => {
    setPhotoLoading(true);
    setError("");
    const active = scannerRef.current;
    scannerRef.current = null;
    await safeStopHtml5Qrcode(active);

    try {
      const fileScanner = new Html5Qrcode("react-barcode-photo-reader", {
        formatsToSupport: BARCODE_FORMATS,
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });
      try {
        const decoded = await fileScanner.scanFile(file, false);
        const clean = String(decoded || "").replace(/[^0-9X]/gi, "");
        if (clean.length === 10 || clean.length === 13) {
          handledRef.current = true;
          onDetectedRef.current(clean);
          onCloseRef.current();
        } else {
          setError(`Código lido (${decoded}), mas não parece um ISBN de 10 ou 13 dígitos.`);
        }
      } finally {
        await safeStopHtml5Qrcode(fileScanner);
      }
    } catch {
      setError("Não foi possível identificar o código de barras nessa foto. Tente aproximar com boa luz.");
    } finally {
      setPhotoLoading(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-md"
      icon={<AppIcon name="cadastro" size="lg" />}
      title="Leitor de Código de Barras (ISBN)"
      subtitle="Aponte a câmera para o código EAN-13 no verso do livro."
    >
      <div className="space-y-3">
        <div
          id="react-barcode-reader"
          className="min-h-[240px] w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-black/90"
        />
        <div id="react-barcode-photo-reader" className="hidden" aria-hidden="true" />

        {status && !error && (
          <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <Camera className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
            <span>{status}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[var(--accent-terracotta)]/40 bg-[var(--accent-terracotta-soft)] p-3 text-xs text-[var(--accent-terracotta)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
          <span className="text-[11px] text-[var(--ink-muted)]">
            Câmera sem foco? Tire uma foto nítida:
          </span>
          <button
            type="button"
            disabled={photoLoading}
            onClick={() => photoInputRef.current?.click()}
            className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] disabled:opacity-50 cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
            {photoLoading ? "Lendo foto..." : "Ler de uma foto"}
          </button>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePhotoScan(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>
    </ModalShell>
  );
}

/* ── 2. Lists Manager Modal ───────────────────────────────────── */
const LIST_CATEGORIES = [
  { key: "generos_literarios", label: "Classificações Literárias" },
  { key: "autores", label: "Autores" },
  { key: "tradutores", label: "Tradutores" },
  { key: "selos", label: "Selos / Editoras" },
  { key: "grupos", label: "Grupos Editoriais" },
  { key: "colecoes", label: "Coleções" },
  { key: "paises", label: "Países" },
  { key: "formatos", label: "Formatos" },
  { key: "status", label: "Status de Leitura" },
  { key: "aquisicoes", label: "Situações de Acervo" },
];

export function ListsManagerModal({
  open,
  onClose,
  dropdownLists,
  onUpdateCategory,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  dropdownLists: DropdownLists;
  onUpdateCategory: (category: string, values: string[]) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}) {
  const [cat, setCat] = useState("generos_literarios");
  const [newVal, setNewVal] = useState("");
  const items = useMemo(
    () => [...(dropdownLists[cat] || [])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [dropdownLists, cat]
  );

  const handleAdd = async () => {
    const clean = newVal.trim();
    if (!clean || items.includes(clean)) return;
    try {
      await onUpdateCategory(cat, [...items, clean]);
      setNewVal("");
      onNotify("success", `"${clean}" adicionado à lista`);
    } catch (err) {
      onNotify("error", "Erro ao atualizar lista", (err as Error).message);
    }
  };

  const handleRemove = async (val: string) => {
    try {
      await onUpdateCategory(
        cat,
        items.filter((i) => i !== val)
      );
      onNotify("info", `"${val}" removido`);
    } catch (err) {
      onNotify("error", "Erro ao remover item", (err as Error).message);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      title="Gerenciar Listas de Opções"
      subtitle="Personalize os catálogos de preenchimento rápido salvos no Firestore."
    >
      <div className="space-y-4">
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
        >
          {LIST_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <input
            type="text"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleAdd()}
            placeholder="Novo item..."
            className="h-9 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--ink-primary)]"
          />
          <button
            type="button"
            onClick={() => void handleAdd()}
            className="btn-press inline-flex items-center gap-1 rounded-xl bg-[var(--accent-pine)] px-4 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar
          </button>
        </div>

        <div className="thin-scroll max-h-72 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-xl border border-[var(--border-hairline)]">
          {items.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--ink-muted)]">Lista vazia.</div>
          ) : (
            items.map((item) => (
              <div key={item} className="flex items-center justify-between px-3.5 py-2 text-xs">
                <span className="font-medium text-[var(--ink-primary)]">{item}</span>
                <button
                  type="button"
                  onClick={() => void handleRemove(item)}
                  aria-label={`Remover ${item}`}
                  className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--accent-terracotta)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </ModalShell>
  );
}

/* ── 3. Columns Config Modal ──────────────────────────────────── */
export function ColumnsModal({
  open,
  onClose,
  visibleCols,
  onToggleCol,
}: {
  open: boolean;
  onClose: () => void;
  visibleCols: Record<string, boolean>;
  onToggleCol: (colId: string) => void;
}) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title="Colunas da Tabela"
      subtitle="Escolha quais colunas ficam visíveis na visualização em tabela."
    >
      <div className="grid grid-cols-2 gap-2">
        {TABLE_COLUMNS.map((col) => {
          const checked = visibleCols[col.id] ?? col.defaultVisible;
          return (
            <label
              key={col.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleCol(col.id)}
                className="h-3.5 w-3.5 accent-[var(--accent-pine)]"
              />
              <span>{col.label}</span>
            </label>
          );
        })}
      </div>
    </ModalShell>
  );
}

/* ── 4. Herança Plan Import Modal ─────────────────────────────── */
export function HerancaImportModal({
  open,
  onClose,
  allBooks,
  isSignedIn,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  allBooks: Book[];
  isSignedIn: boolean;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}) {
  const [scope, setScope] = useState("Ano 1");
  const [running, setRunning] = useState(false);
  const [pct, setPct] = useState(0);

  const selected = useMemo(() => {
    if (scope === "all") return HERANCA_PLAN_DATA;
    if (scope === "Ano 1") return HERANCA_PLAN_DATA.filter((b) => b.ano.includes("Ano 1 "));
    return HERANCA_PLAN_DATA.filter((b) => b.fase === scope);
  }, [scope]);

  const preview = useMemo(() => {
    const existingTitles = new Set(allBooks.map((b) => b.title.trim().toLowerCase()));
    let linked = 0;
    let fresh = 0;
    selected.forEach((b) => {
      if (existingTitles.has(b.titulo.trim().toLowerCase())) linked++;
      else fresh++;
    });
    return { linked, fresh };
  }, [selected, allBooks]);

  const handleImport = async () => {
    if (!isSignedIn) {
      onNotify("warning", "Login necessário", "Conecte-se com sua conta Google de administrador para importar.");
      return;
    }
    setRunning(true);
    setPct(0);
    const existingMap = new Map(allBooks.map((b) => [b.title.trim().toLowerCase(), b]));
    let batch = writeBatch(db);
    let ops = 0;
    let created = 0;
    let linked = 0;

    try {
      for (let i = 0; i < selected.length; i++) {
        const item = selected[i];
        const cleanTitle = item.titulo.trim();
        const match = existingMap.get(cleanTitle.toLowerCase());
        const normAno = normalizeHerancaAno(item.ano);

        if (match) {
          batch.update(doc(db, "books", match.id), {
            heranca_fase: item.fase,
            heranca_ano: normAno,
            heranca_papel: item.papel,
            heranca_ordem: item.ordem,
            "raw_data.Fase do Plano": item.fase,
            "raw_data.Ano do Plano": normAno,
            "raw_data.Papel no Plano": item.papel,
            "raw_data.Ordem no Ano": item.ordem,
          });
          linked++;
        } else {
          const ref = doc(collection(db, "books"));
          batch.set(ref, {
            title: cleanTitle,
            isbn: "",
            authors: item.autor || "Autor Clássico",
            genre: "",
            publisher: "",
            colecao: "",
            pages: "",
            cover_url: "",
            status: "Aguardando",
            aquisicao: "Desejo",
            nota: "",
            synopsis: "",
            heranca_fase: item.fase,
            heranca_ano: normAno,
            heranca_papel: item.papel,
            heranca_ordem: item.ordem,
            heranca_capadura: true,
            heranca_costurado: true,
            heranca_papelalcalino: true,
            heranca_traducao: true,
            heranca_motivo: "",
            raw_data: {
              Formato: "Capa Dura",
              Status: "Aguardando",
              Aquisição: "Desejo",
              "Fase do Plano": item.fase,
              "Ano do Plano": normAno,
              "Papel no Plano": item.papel,
              "Ordem no Ano": item.ordem,
            },
            addedAt: serverTimestamp(),
          });
          created++;
        }

        ops++;
        if (ops >= 400 || i === selected.length - 1) {
          await batch.commit();
          setPct(Math.round(((i + 1) / selected.length) * 100));
          batch = writeBatch(db);
          ops = 0;
        }
      }
      onNotify(
        "success",
        "Plano Herança importado",
        `${created} novos livros adicionados aos Desejos e ${linked} existentes vinculados.`
      );
      onClose();
    } catch (err) {
      onNotify("error", "Erro na importação", (err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      disableClose={running}
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Hourglass className="h-5 w-5 text-[var(--accent-gold)]" />
          Importar Plano Biblioteca Herança
        </span>
      }
      subtitle="Vincule obras já existentes e adicione as faltantes na Lista de Desejos."
      footer={
        <>
          <span className="tabular-nums text-xs font-semibold text-[var(--ink-muted)]">
            {selected.length} livros selecionados
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={running}
              onClick={onClose}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={running || selected.length === 0}
              onClick={() => void handleImport()}
              className="btn-press rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#181C20] disabled:opacity-50 cursor-pointer"
            >
              {running ? `Importando (${pct}%)...` : "Iniciar Importação"}
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <select
          disabled={running}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
        >
          <option value="Ano 1">Apenas Ano 1 (2026 — 24 obras)</option>
          <option value="Fase I">Fase I (120 obras)</option>
          <option value="Fase II">Fase II (120 obras)</option>
          <option value="Fase III">Fase III (120 obras)</option>
          <option value="Fase IV">Fase IV (120 obras)</option>
          <option value="Fase V">Fase V (120 obras)</option>
          <option value="Fase VI">Fase VI (120 obras)</option>
          <option value="Fase VII">Fase VII (120 obras)</option>
          <option value="all">Plano Completo (840 obras · 35 anos)</option>
        </select>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Novos para adicionar aos Desejos</span>
            <strong className="tabular-nums text-[var(--accent-pine)]">{preview.fresh}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--ink-muted)]">Já no acervo (receberão Fase/Ano)</span>
            <strong className="tabular-nums text-[var(--accent-gold)]">{preview.linked}</strong>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ── 5. Herança Editorial Tip Quick Modal ─────────────────────── */
export function HerancaDicaModal({
  book,
  onClose,
  onEditHeranca,
}: {
  book: Book | null;
  onClose: () => void;
  onEditHeranca: (book: Book) => void;
}) {
  const dica = book?.heranca_dica_info;
  return (
    <ModalShell
      open={Boolean(book && dica)}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Lightbulb className="h-5 w-5 text-[var(--accent-gold)]" />
          Curadoria &amp; Prioridade
        </span>
      }
      subtitle={book ? `${book.title} — ${book.authors}` : ""}
      footer={
        book ? (
          <>
            <span className="text-xs text-[var(--ink-muted)]">{dica?.grupo}</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditHeranca(book);
              }}
              className="btn-press rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Personalizar dica
            </button>
          </>
        ) : undefined
      }
    >
      {dica && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            {dica.prioridade && (
              <span className="tabular-nums rounded-full bg-[var(--accent-gold)] px-3 py-0.5 text-xs font-bold text-[#181C20]">
                Prioridade #{dica.prioridade} na fila de compra
              </span>
            )}
            {dica.candidato_luxo && (
              <span className="rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-gold)]">
                Candidato a edição de luxo
              </span>
            )}
            {dica.integral && (
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold">
                Preferir edição integral
              </span>
            )}
          </div>
          <p className="leading-relaxed text-[var(--ink-secondary)]">
            {dica.dica ||
              "Obra integrante da sua fila Top 100 de prioridades de compra. Clique em Personalizar dica para registrar preferências de tradução ou editora."}
          </p>
          {dica.editoras_sugeridas?.length > 0 && (
            <div className="rounded-xl bg-[var(--bg-canvas)] p-3 text-xs">
              <strong className="text-[var(--ink-primary)]">Editoras sugeridas:</strong>{" "}
              <span className="text-[var(--ink-secondary)]">{dica.editoras_sugeridas.join(", ")}</span>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}

/* ── 6. Quick Mark Acquired Modal (replaces native prompt) ────── */
export function MarkAcquiredModal({
  book,
  onClose,
  onConfirm,
}: {
  book: Book | null;
  onClose: () => void;
  onConfirm: (bookId: string, data: { preco: string; anoCompra: string; motivo: string }) => Promise<void>;
}) {
  const [preco, setPreco] = useState("");
  const [anoCompra, setAnoCompra] = useState(String(new Date().getFullYear()));
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (book) {
      setPreco(book.preco ? String(book.preco) : "");
      setAnoCompra(book.ano_compra ? String(book.ano_compra) : String(new Date().getFullYear()));
      setMotivo(book.heranca_motivo || "");
    }
  }, [book]);

  const handleConfirm = async () => {
    if (!book) return;
    setSaving(true);
    try {
      await onConfirm(book.id, { preco, anoCompra, motivo });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={Boolean(book)}
      onClose={onClose}
      maxWidthClass="max-w-md"
      title={
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-[var(--accent-pine)]" />
          Registrar Aquisição na Herança
        </span>
      }
      subtitle={book?.title}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirm()}
            className="btn-press rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Salvando..." : "Confirmar no Acervo"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Preço Pago (R$)
            </label>
            <input
              type="text"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              placeholder="Ex: 89,90"
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Ano de Compra
            </label>
            <input
              type="number"
              value={anoCompra}
              onChange={(e) => setAnoCompra(e.target.value)}
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            Frase do Livro-Tombo (opcional)
          </label>
          <textarea
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Por que este livro entrou na herança da família?"
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm"
          />
        </div>
      </div>
    </ModalShell>
  );
}
