import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  GitMerge,
  Globe2,
  Hourglass,
  RotateCcw,
  Save,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { ModalShell } from "../ui/ModalShell";
import { SlidingTabs } from "../ui/SlidingTabs";
import { TagCombobox } from "../ui/TagCombobox";
import { ThinkingStatus } from "../ui/ThinkingStatus";
import { resizeAndCompressImage } from "../../lib/coverService";
import {
  HERANCA_ANO_CANONICAL,
  HERANCA_PHASES_META,
  isHerancaBook,
  normalizeHerancaAno,
  STANDARD_LITERARY_GENRES,
} from "../../lib/bookUtils";
import { COUNTRY_FLAG_MAP, normalizeCountryName } from "../../data/paises";
import { getHerancaFase1Dica } from "../../data/herancaDicas";
import { findMatchingBooksForForm, normalizeIsbn } from "../../lib/duplicateDetector";
import {
  computeExtensionPoints,
  DENSIDADE_RUBRIC,
  ESTRUTURA_RUBRIC,
  getLevelMeta,
  LINGUAGEM_RUBRIC,
  pointsToLevel,
  STANDARD_MATURITY_ALERTS,
  TRAIL_LEVELS,
} from "../../lib/readingTrailEngine";
import type {
  AiEnrichResponse,
  AiRateDifficultyResponse,
  Book,
  DropdownLists,
  HerancaDicaInfo,
  ScannedBookDraft,
  TrailCategory,
} from "../../types/book";

type FormTab = "basico" | "editoracao" | "classificacao" | "trilha" | "heranca" | "avaliacao";

interface BookFormState {
  isbn: string;
  title: string;
  authors: string;
  tradutor: string;
  aquisicao: string;
  cover_url: string;
  synopsis: string;
  grupo: string;
  selo: string;
  colecao: string;
  ano_pub: string;
  pages: string;
  preco: string;
  ano_compra: string;
  genre: string;
  pais: string;
  formato: string;
  genero_autor: string;
  status: string;
  heranca_fase: string;
  heranca_ano: string;
  heranca_papel: string;
  heranca_ordem: string;
  heranca_motivo: string;
  heranca_capadura: boolean;
  heranca_costurado: boolean;
  heranca_papelalcalino: boolean;
  heranca_traducao: boolean;
  heranca_prioridade_personalizada: string;
  heranca_editoras_personalizadas: string;
  heranca_dica_personalizada: string;
  nota: string;
  mes_leitura: string;
  ano_leitura: string;
  indicacao: string;
  porque_li: string;
  como_adquiri: string;
  releitura: string;
  melhores: string;
  trilha_linguagem: string;
  trilha_estrutura: string;
  trilha_densidade: string;
  trilha_nivel_manual: string;
  trilha_alertas: string[];
  trilha_serie: string;
  trilha_serie_ordem: string;
  trilha_categoria: TrailCategory;
  trilha_porque_agora: string;
}

const EMPTY_FORM: BookFormState = {
  isbn: "",
  title: "",
  authors: "",
  tradutor: "",
  aquisicao: "Adquirido",
  cover_url: "",
  synopsis: "",
  grupo: "",
  selo: "",
  colecao: "",
  ano_pub: "",
  pages: "",
  preco: "",
  ano_compra: "",
  genre: "",
  pais: "",
  formato: "Brochura",
  genero_autor: "",
  status: "Aguardando",
  heranca_fase: "",
  heranca_ano: "",
  heranca_papel: "",
  heranca_ordem: "",
  heranca_motivo: "",
  heranca_capadura: false,
  heranca_costurado: false,
  heranca_papelalcalino: false,
  heranca_traducao: false,
  heranca_prioridade_personalizada: "",
  heranca_editoras_personalizadas: "",
  heranca_dica_personalizada: "",
  nota: "",
  mes_leitura: "",
  ano_leitura: "",
  indicacao: "",
  porque_li: "",
  como_adquiri: "",
  releitura: "",
  melhores: "",
  trilha_linguagem: "",
  trilha_estrutura: "",
  trilha_densidade: "",
  trilha_nivel_manual: "",
  trilha_alertas: [],
  trilha_serie: "",
  trilha_serie_ordem: "",
  trilha_categoria: "trilha",
  trilha_porque_agora: "",
};

const AI_THINKING_STEPS = [
  "Pesquisando ficha editorial brasileira na web...",
  "Conferindo autor original, tradutor e país...",
  "Classificando gênero literário e sinopse...",
  "Validando editora, páginas e ano da edição...",
];

interface BookFormModalProps {
  open: boolean;
  editingBook: Book | null;
  initialTab?: FormTab;
  scannedIsbn?: string | null;
  onClearScannedIsbn?: () => void;
  scannedDraft?: ScannedBookDraft | null;
  onClearScannedDraft?: () => void;
  allBooks: Book[];
  dropdownLists: DropdownLists;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, editingId: string | null) => Promise<void>;
  onDelete?: (book: Book) => void;
  onCreateDropdownOption: (category: string, value: string) => void;
  onOpenBarcodeScanner: () => void;
  onOpenCoverScanner?: () => void;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

export function BookFormModal({
  open,
  editingBook,
  initialTab = "basico",
  scannedIsbn,
  onClearScannedIsbn,
  scannedDraft,
  onClearScannedDraft,
  allBooks,
  dropdownLists,
  onClose,
  onSave,
  onDelete,
  onCreateDropdownOption,
  onOpenBarcodeScanner,
  onOpenCoverScanner,
  onNotify,
}: BookFormModalProps) {
  const [tab, setTab] = useState<FormTab>(initialTab);
  const [form, setForm] = useState<BookFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [isbnLoading, setIsbnLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [trailAiLoading, setTrailAiLoading] = useState(false);
  const [customAlertInput, setCustomAlertInput] = useState("");
  const [mergeTarget, setMergeTarget] = useState<Book | null>(null);
  const [ignoredMatchIds, setIgnoredMatchIds] = useState<string[]>([]);
  const [pendingDupPrompt, setPendingDupPrompt] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    tone: "success" | "info" | "warning" | "error";
    text: string;
    usedSearch?: boolean;
    notes?: string;
    sources?: Array<{ title: string; url: string }>;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<BookFormState>(form);
  formRef.current = form;
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
      setAiLoading(false);
      return;
    }
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiLoading(false);
    setMergeTarget(null);
    setIgnoredMatchIds([]);
    setPendingDupPrompt(false);
    setTab(initialTab);
    setAiFeedback(null);
    if (editingBook) {
      const notaRaw = String(editingBook.nota || "").trim().toUpperCase();
      const notaChar = ["S", "A", "B", "C", "D", "E", "1", "2", "3", "4", "5"].includes(notaRaw.charAt(0))
        ? notaRaw.charAt(0)
        : "";
      const defaultDica = getHerancaFase1Dica(editingBook.title, editingBook.authors) as HerancaDicaInfo | null;
      const activeDica = editingBook.heranca_dica_info || defaultDica;

      setForm({
        isbn: editingBook.isbn || "",
        title: editingBook.title || "",
        authors: editingBook.authors || "",
        tradutor: editingBook.tradutor || "",
        aquisicao: editingBook.aquisicao || "Adquirido",
        cover_url: editingBook.cover_url || "",
        synopsis: editingBook.synopsis || "",
        grupo: editingBook.grupo || "",
        selo: editingBook.selo || "",
        colecao: editingBook.colecao || "",
        ano_pub: editingBook.ano_pub || "",
        pages: editingBook.pages || "",
        preco:
          editingBook.preco !== undefined && editingBook.preco !== null && editingBook.preco !== ""
            ? String(editingBook.preco).replace("R$", "").trim()
            : "",
        ano_compra: editingBook.ano_compra ? String(editingBook.ano_compra) : "",
        genre: editingBook.genre || "",
        pais: editingBook.pais || "",
        formato: editingBook.formato || "",
        genero_autor: editingBook.genero_autor || "",
        status: editingBook.status || "",
        heranca_fase: editingBook.heranca_fase || "",
        heranca_ano: normalizeHerancaAno(editingBook.heranca_ano),
        heranca_papel: editingBook.heranca_papel || "",
        heranca_ordem: editingBook.heranca_ordem ? String(editingBook.heranca_ordem) : "",
        heranca_motivo: editingBook.heranca_motivo || "",
        heranca_capadura: Boolean(editingBook.heranca_capadura),
        heranca_costurado: Boolean(editingBook.heranca_costurado),
        heranca_papelalcalino: Boolean(editingBook.heranca_papelalcalino),
        heranca_traducao: Boolean(editingBook.heranca_traducao),
        heranca_prioridade_personalizada:
          editingBook.heranca_prioridade_personalizada !== "" &&
          editingBook.heranca_prioridade_personalizada !== undefined
            ? String(editingBook.heranca_prioridade_personalizada)
            : activeDica?.prioridade
              ? String(activeDica.prioridade)
              : "",
        heranca_editoras_personalizadas: Array.isArray(editingBook.heranca_editoras_personalizadas)
          ? editingBook.heranca_editoras_personalizadas.join(", ")
          : editingBook.heranca_editoras_personalizadas ||
            (activeDica?.editoras_sugeridas || []).join(", "),
        heranca_dica_personalizada:
          editingBook.heranca_dica_personalizada || activeDica?.dica || "",
        nota: notaChar,
        mes_leitura: editingBook.mes_leitura || "",
        ano_leitura: editingBook.ano_leitura || "",
        indicacao: editingBook.indicacao || "",
        porque_li: editingBook.porque_li || "",
        como_adquiri: editingBook.como_adquiri || "",
        releitura: editingBook.releitura || "",
        melhores: editingBook.melhores || "",
        trilha_linguagem:
          editingBook.trilha_linguagem !== null && editingBook.trilha_linguagem !== undefined
            ? String(editingBook.trilha_linguagem)
            : "",
        trilha_estrutura:
          editingBook.trilha_estrutura !== null && editingBook.trilha_estrutura !== undefined
            ? String(editingBook.trilha_estrutura)
            : "",
        trilha_densidade:
          editingBook.trilha_densidade !== null && editingBook.trilha_densidade !== undefined
            ? String(editingBook.trilha_densidade)
            : "",
        trilha_nivel_manual:
          editingBook.trilha_nivel_manual !== null && editingBook.trilha_nivel_manual !== undefined
            ? String(editingBook.trilha_nivel_manual)
            : "",
        trilha_alertas: Array.isArray(editingBook.trilha_alertas) ? [...editingBook.trilha_alertas] : [],
        trilha_serie: editingBook.trilha_serie || "",
        trilha_serie_ordem:
          editingBook.trilha_serie_ordem !== null && editingBook.trilha_serie_ordem !== undefined
            ? String(editingBook.trilha_serie_ordem)
            : "",
        trilha_categoria: editingBook.trilha_categoria || "trilha",
        trilha_porque_agora: editingBook.trilha_porque_agora || "",
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, editingBook, initialTab]);

  // Trigger ISBN fetch if coming from barcode scanner
  useEffect(() => {
    if (open && scannedIsbn) {
      setForm((prev) => ({ ...prev, isbn: scannedIsbn }));
      onClearScannedIsbn?.();
      void handleFetchIsbn(scannedIsbn);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scannedIsbn]);

  // Apply prefilled book metadata if coming from CoverScannerModal
  useEffect(() => {
    if (open && scannedDraft) {
      setForm((prev) => ({
        ...prev,
        isbn: scannedDraft.isbn || prev.isbn,
        title: scannedDraft.title || prev.title,
        authors: scannedDraft.authors || prev.authors,
        tradutor: scannedDraft.tradutor || prev.tradutor,
        pais: scannedDraft.pais || prev.pais,
        ano_pub: scannedDraft.ano_pub || prev.ano_pub,
        selo: scannedDraft.selo || prev.selo,
        grupo: scannedDraft.grupo || prev.grupo,
        colecao: scannedDraft.colecao || prev.colecao,
        pages: scannedDraft.pages || prev.pages,
        genre: scannedDraft.genre || prev.genre,
        genero_autor: scannedDraft.genero_autor || prev.genero_autor,
        formato: scannedDraft.formato || prev.formato || "Brochura",
        synopsis: scannedDraft.synopsis || prev.synopsis,
        cover_url: scannedDraft.cover_url || prev.cover_url,
        aquisicao: prev.aquisicao || "Adquirido",
        status: prev.status || "Aguardando",
      }));

      if (scannedDraft.merge_target_id) {
        const existing = allBooks.find((b) => b.id === scannedDraft.merge_target_id);
        if (existing) {
          adoptExistingBook(existing);
        }
      }

      setAiFeedback({
        tone: "success",
        text: "Metadados preenchidos pela leitura visual da capa (IA).",
        notes:
          scannedDraft.visual_notes ||
          (scannedDraft.official_cover_url
            ? "Capa oficial carregada automaticamente. Confira os campos antes de salvar."
            : "Foto tirada usada como capa. Confira os campos antes de salvar."),
      });
      onClearScannedDraft?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scannedDraft]);

  const setField = <K extends keyof BookFormState>(key: K, val: BookFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  // Dynamic options + cascading Grupo -> Selo -> Coleção
  const allowedGenres = useMemo(
    () => [...new Set([...STANDARD_LITERARY_GENRES, ...(dropdownLists.generos_literarios || [])])],
    [dropdownLists.generos_literarios]
  );

  const countryOptions = useMemo(
    () =>
      [...new Set([...Object.keys(COUNTRY_FLAG_MAP as Record<string, unknown>), ...(dropdownLists.paises || [])])].sort(
        (a, b) => a.localeCompare(b, "pt-BR")
      ),
    [dropdownLists.paises]
  );

  const authorOptions = useMemo(() => {
    const s = new Set<string>(dropdownLists.autores || []);
    allBooks.forEach((b) =>
      b.authors
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => s.add(x))
    );
    return [...s];
  }, [dropdownLists.autores, allBooks]);

  const tradutorOptions = useMemo(() => {
    const s = new Set<string>(dropdownLists.tradutores || []);
    allBooks.forEach((b) =>
      b.tradutor
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => s.add(x))
    );
    return [...s];
  }, [dropdownLists.tradutores, allBooks]);

  const grupoOptions = useMemo(() => {
    const s = new Set<string>(dropdownLists.grupos || []);
    allBooks.forEach((b) => b.grupo && s.add(b.grupo));
    return [...s];
  }, [dropdownLists.grupos, allBooks]);

  const seloOptions = useMemo(() => {
    if (form.grupo) {
      const scoped = new Set<string>();
      allBooks.forEach((b) => {
        if (b.grupo === form.grupo && b.selo) scoped.add(b.selo);
      });
      if (scoped.size > 0) return [...scoped];
    }
    const s = new Set<string>(dropdownLists.selos || []);
    allBooks.forEach((b) => b.selo && s.add(b.selo));
    return [...s];
  }, [form.grupo, dropdownLists.selos, allBooks]);

  const colecaoOptions = useMemo(() => {
    if (form.selo) {
      const scoped = new Set<string>();
      allBooks.forEach((b) => {
        if (b.selo === form.selo && b.colecao) scoped.add(b.colecao);
      });
      if (scoped.size > 0) return [...scoped];
    }
    const s = new Set<string>(dropdownLists.colecoes || []);
    allBooks.forEach((b) => b.colecao && s.add(b.colecao));
    return [...s];
  }, [form.selo, dropdownLists.colecoes, allBooks]);

  const defaultFase1Dica = useMemo(
    () => (form.title ? (getHerancaFase1Dica(form.title, form.authors) as HerancaDicaInfo | null) : null),
    [form.title, form.authors]
  );

  const effectiveTargetBook = editingBook ?? mergeTarget;

  const duplicateCandidates = useMemo(() => {
    if (effectiveTargetBook) return [];
    const ignored = new Set(ignoredMatchIds);
    return findMatchingBooksForForm(
      { isbn: form.isbn, title: form.title, authors: form.authors },
      allBooks,
      null
    ).filter((c) => !ignored.has(c.book.id));
  }, [effectiveTargetBook, ignoredMatchIds, form.isbn, form.title, form.authors, allBooks]);

  const adoptExistingBook = (target: Book) => {
    const defaultDica = getHerancaFase1Dica(target.title, target.authors) as HerancaDicaInfo | null;
    const activeDica = target.heranca_dica_info || defaultDica;
    const targetPrio =
      target.heranca_prioridade_personalizada !== "" && target.heranca_prioridade_personalizada !== undefined
        ? String(target.heranca_prioridade_personalizada)
        : activeDica?.prioridade
          ? String(activeDica.prioridade)
          : "";
    const targetEditoras = Array.isArray(target.heranca_editoras_personalizadas)
      ? target.heranca_editoras_personalizadas.join(", ")
      : target.heranca_editoras_personalizadas || (activeDica?.editoras_sugeridas || []).join(", ");
    const targetDicaText = target.heranca_dica_personalizada || activeDica?.dica || "";

    setMergeTarget(target);
    setPendingDupPrompt(false);
    setForm((prev) => ({
      ...prev,
      title: prev.title.trim() || target.title,
      authors: prev.authors.trim() || target.authors,
      isbn: prev.isbn.trim() || target.isbn,
      tradutor: prev.tradutor.trim() || target.tradutor,
      aquisicao: prev.aquisicao.trim() || target.aquisicao || "Adquirido",
      cover_url: prev.cover_url.trim() || target.cover_url,
      synopsis: prev.synopsis.trim() || target.synopsis,
      grupo: prev.grupo.trim() || target.grupo,
      selo: prev.selo.trim() || target.selo,
      colecao: prev.colecao.trim() || target.colecao,
      ano_pub: prev.ano_pub.trim() || target.ano_pub,
      pages: prev.pages.trim() || target.pages,
      preco:
        prev.preco.trim() ||
        (target.preco !== undefined && target.preco !== null && target.preco !== ""
          ? String(target.preco).replace("R$", "").trim()
          : ""),
      ano_compra: prev.ano_compra.trim() || (target.ano_compra ? String(target.ano_compra) : ""),
      genre: prev.genre.trim() || target.genre,
      pais: prev.pais.trim() || target.pais,
      formato: prev.formato.trim() || target.formato,
      genero_autor: prev.genero_autor.trim() || target.genero_autor,
      status:
        target.status === "Lido" || target.status === "Lendo"
          ? target.status
          : prev.status.trim() || target.status || "Aguardando",
      // Preserve Plano Herança & curadoria from existing record!
      heranca_fase: target.heranca_fase || prev.heranca_fase,
      heranca_ano: normalizeHerancaAno(target.heranca_ano) || prev.heranca_ano,
      heranca_papel: target.heranca_papel || prev.heranca_papel,
      heranca_ordem: target.heranca_ordem ? String(target.heranca_ordem) : prev.heranca_ordem,
      heranca_motivo: target.heranca_motivo || prev.heranca_motivo,
      heranca_capadura: Boolean(target.heranca_capadura || prev.heranca_capadura),
      heranca_costurado: Boolean(target.heranca_costurado || prev.heranca_costurado),
      heranca_papelalcalino: Boolean(target.heranca_papelalcalino || prev.heranca_papelalcalino),
      heranca_traducao: Boolean(target.heranca_traducao || prev.heranca_traducao),
      heranca_prioridade_personalizada: targetPrio || prev.heranca_prioridade_personalizada,
      heranca_editoras_personalizadas: targetEditoras || prev.heranca_editoras_personalizadas,
      heranca_dica_personalizada: targetDicaText || prev.heranca_dica_personalizada,
      nota: prev.nota || target.nota,
      mes_leitura: prev.mes_leitura || target.mes_leitura,
      ano_leitura: prev.ano_leitura || target.ano_leitura,
      indicacao: prev.indicacao || target.indicacao,
      porque_li: prev.porque_li || target.porque_li,
      como_adquiri: prev.como_adquiri || target.como_adquiri,
      releitura: prev.releitura || target.releitura,
      melhores: prev.melhores || target.melhores,
      trilha_linguagem:
        prev.trilha_linguagem ||
        (target.trilha_linguagem !== null && target.trilha_linguagem !== undefined
          ? String(target.trilha_linguagem)
          : ""),
      trilha_estrutura:
        prev.trilha_estrutura ||
        (target.trilha_estrutura !== null && target.trilha_estrutura !== undefined
          ? String(target.trilha_estrutura)
          : ""),
      trilha_densidade:
        prev.trilha_densidade ||
        (target.trilha_densidade !== null && target.trilha_densidade !== undefined
          ? String(target.trilha_densidade)
          : ""),
      trilha_nivel_manual:
        prev.trilha_nivel_manual ||
        (target.trilha_nivel_manual !== null && target.trilha_nivel_manual !== undefined
          ? String(target.trilha_nivel_manual)
          : ""),
      trilha_alertas:
        prev.trilha_alertas.length > 0 ? prev.trilha_alertas : [...(target.trilha_alertas || [])],
      trilha_serie: prev.trilha_serie || target.trilha_serie || "",
      trilha_serie_ordem:
        prev.trilha_serie_ordem ||
        (target.trilha_serie_ordem !== null && target.trilha_serie_ordem !== undefined
          ? String(target.trilha_serie_ordem)
          : ""),
      trilha_categoria:
        prev.trilha_categoria !== "trilha"
          ? prev.trilha_categoria
          : target.trilha_categoria || "trilha",
      trilha_porque_agora: prev.trilha_porque_agora || target.trilha_porque_agora || "",
    }));

    onNotify(
      "info",
      "Vinculado ao cadastro existente",
      `Plano Herança e curadoria de "${target.title}" preservados. Clique em Atualizar Obra para salvar sem duplicar.`
    );
  };

  // Enrich with Gemini AI
  const runAiEnrichment = async (opts: {
    overwrite?: boolean;
    snapshot?: BookFormState;
    apiContext?: Record<string, unknown>;
    allowFixGuessedPais?: boolean;
    allowFixRawGenre?: boolean;
    autoTriggered?: boolean;
  } = {}) => {
    const snap = opts.snapshot || form;
    if (!snap.isbn.trim() && !snap.title.trim()) {
      if (!opts.autoTriggered) {
        setAiFeedback({
          tone: "warning",
          text: "Informe ao menos o ISBN ou o Título antes de consultar a IA.",
        });
      }
      return;
    }

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 55_000);

    setAiLoading(true);
    setAiFeedback(null);
    try {
      const resp = await fetch("/api/ai/enrich-book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          isbn: snap.isbn,
          title: snap.title,
          authors: snap.authors,
          tradutor: snap.tradutor,
          pais: snap.pais,
          ano_pub: snap.ano_pub,
          selo: snap.selo,
          grupo: snap.grupo,
          colecao: snap.colecao,
          pages: snap.pages,
          genre: snap.genre,
          genero_autor: snap.genero_autor,
          formato: snap.formato,
          synopsis: snap.synopsis,
          api_raw: opts.apiContext,
          allowed_genres: allowedGenres,
          overwrite: Boolean(opts.overwrite),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as AiEnrichResponse;
      if (controller.signal.aborted) return;

      if (!resp.ok || !data.ok || !data.fields) {
        const isWarn =
          data.code === "AI_NOT_CONFIGURED" ||
          data.code === "AI_QUOTA_EXCEEDED" ||
          data.code === "AI_OVERLOADED" ||
          resp.status === 429 ||
          resp.status === 503;
        const fallbackMsg =
          resp.status === 504
            ? "A consulta à IA excedeu o tempo limite no servidor (504). Tente novamente em instantes."
            : `Não foi possível consultar a IA no momento (HTTP ${resp.status}).`;
        setAiFeedback({
          tone: isWarn ? "warning" : "error",
          text: data.error || fallbackMsg,
        });
        return;
      }

      const f = data.fields;
      const base = opts.snapshot || formRef.current;
      const patch: Partial<BookFormState> = {};
      const filled: string[] = [];
      const isEmpty = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
      const shouldFill = (cur: string, extra = false) => Boolean(opts.overwrite) || isEmpty(cur) || extra;

      if (!isEmpty(f.title) && shouldFill(base.title)) {
        patch.title = String(f.title);
        filled.push("Título");
      }
      const tradMixed =
        !isEmpty(f.tradutor) &&
        !isEmpty(base.authors) &&
        String(f.tradutor)
          .split(",")
          .some((t) => t.trim() && base.authors.toLowerCase().includes(t.trim().toLowerCase()));
      if (
        !isEmpty(f.authors) &&
        shouldFill(base.authors, tradMixed && String(f.authors).toLowerCase() !== base.authors.toLowerCase())
      ) {
        patch.authors = String(f.authors);
        filled.push("Autor(es)");
      }
      if (!isEmpty(f.tradutor) && shouldFill(base.tradutor)) {
        patch.tradutor = String(f.tradutor);
        filled.push("Tradutor(es)");
      }
      if (!isEmpty(f.pais) && shouldFill(base.pais, Boolean(opts.allowFixGuessedPais))) {
        patch.pais = (normalizeCountryName(f.pais) as string) || String(f.pais);
        filled.push("País");
      }
      if (!isEmpty(f.ano_pub) && shouldFill(base.ano_pub)) {
        patch.ano_pub = String(f.ano_pub);
        filled.push("Ano");
      }
      if (!isEmpty(f.selo) && shouldFill(base.selo)) {
        patch.selo = String(f.selo);
        filled.push("Selo");
      }
      if (!isEmpty(f.grupo) && shouldFill(base.grupo)) {
        patch.grupo = String(f.grupo);
        filled.push("Grupo");
      }
      if (!isEmpty(f.colecao) && shouldFill(base.colecao)) {
        patch.colecao = String(f.colecao);
        filled.push("Coleção");
      }
      if (!isEmpty(f.pages) && Number(f.pages) > 0 && shouldFill(base.pages)) {
        patch.pages = String(Number(f.pages));
        filled.push("Páginas");
      }
      if (!isEmpty(f.genre) && shouldFill(base.genre, Boolean(opts.allowFixRawGenre))) {
        patch.genre = String(f.genre);
        filled.push("Classificação");
      }
      if (!isEmpty(f.genero_autor) && shouldFill(base.genero_autor)) {
        patch.genero_autor = String(f.genero_autor);
        filled.push("Gênero do autor");
      }
      if (!isEmpty(f.formato) && shouldFill(base.formato)) {
        patch.formato = String(f.formato);
        filled.push("Formato");
      }
      if (!isEmpty(f.synopsis) && shouldFill(base.synopsis)) {
        patch.synopsis = String(f.synopsis);
        filled.push("Sinopse");
      }

      if (Object.keys(patch).length > 0) {
        setForm((prev) => ({ ...prev, ...patch }));
      }

      setAiFeedback({
        tone: filled.length > 0 ? "success" : "info",
        text:
          filled.length > 0
            ? `IA (${data.model || "Gemini"}) preencheu ${filled.length} campo(s): ${filled.join(", ")}.`
            : "Todos os campos disponíveis já estavam preenchidos.",
        usedSearch: data.used_search,
        notes: data.notes,
        sources: data.sources,
      });
    } catch (err) {
      if (controller.signal.aborted && !timedOut) return;
      setAiFeedback({
        tone: timedOut ? "warning" : "error",
        text: timedOut
          ? "A consulta à IA demorou mais do que o esperado e foi cancelada. Tente novamente."
          : `Erro de comunicação com a IA: ${(err as Error).message}`,
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  // ISBN lookup (BrasilAPI + Google Books + OpenLibrary -> auto Gemini)
  const handleFetchIsbn = async (overrideIsbn?: string) => {
    const raw = String(overrideIsbn ?? formRef.current.isbn ?? "");
    const cleanIsbn = raw.replace(/[^0-9X]/gi, "").trim();
    if (cleanIsbn.length !== 10 && cleanIsbn.length !== 13) {
      onNotify("warning", "ISBN inválido", "Informe um ISBN com 10 ou 13 dígitos.");
      return;
    }

    setIsbnLoading(true);
    setAiFeedback(null);
    let allowFixGuessedPais = false;
    let allowFixRawGenre = false;
    const nextSnap: BookFormState = { ...formRef.current, isbn: cleanIsbn };

    try {
      const [resBrasil, resGoogle, resOL] = await Promise.all([
        fetch(`https://brasilapi.com.br/api/isbn/v1/${cleanIsbn}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${cleanIsbn}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${cleanIsbn}&jscmd=data&format=json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      const googleInfo = resGoogle?.items?.[0]?.volumeInfo || null;
      const olInfo = resOL?.[`ISBN:${cleanIsbn}`] || null;
      const apiContext = {
        brasilapi: resBrasil || null,
        google_books: googleInfo || null,
        open_library: olInfo || null,
      };

      if (!resBrasil && !googleInfo && !olInfo) {
        setIsbnLoading(false);
        await runAiEnrichment({
          snapshot: nextSnap,
          autoTriggered: true,
          apiContext: { note: "ISBN não localizado nas APIs públicas." },
        });
        return;
      }

      const rawTitle = String(resBrasil?.title || googleInfo?.title || olInfo?.title || "").trim();
      if (rawTitle) {
        const sub = String(resBrasil?.subtitle || googleInfo?.subtitle || "").trim();
        nextSnap.title = sub && !rawTitle.toLowerCase().includes(sub.toLowerCase()) ? `${rawTitle}: ${sub}` : rawTitle;
      }

      const toCleanStrings = (arr: unknown): string[] =>
        Array.isArray(arr)
          ? arr
              .map((item) =>
                typeof item === "string"
                  ? item.trim()
                  : item && typeof item === "object" && "name" in item
                    ? String((item as { name?: unknown }).name || "").trim()
                    : ""
              )
              .filter(Boolean)
          : [];

      const googleAuthors = toCleanStrings(googleInfo?.authors);
      const brasilAuthors = toCleanStrings(resBrasil?.authors);
      const olAuthors = toCleanStrings(olInfo?.authors);

      let authors: string[] = [];
      let translators: string[] = [];
      if (googleAuthors.length) {
        authors = googleAuthors;
        if (brasilAuthors.length > authors.length) {
          translators = brasilAuthors.filter(
            (a) =>
              !authors.some(
                (ga) => ga.toLowerCase().includes(a.toLowerCase()) || a.toLowerCase().includes(ga.toLowerCase())
              )
          );
        }
      } else if (brasilAuthors.length) {
        authors = brasilAuthors;
      } else if (olAuthors.length) {
        authors = olAuthors;
      }
      if (authors.length) nextSnap.authors = authors.join(", ");
      if (translators.length) nextSnap.tradutor = translators.join(", ");

      const pub = String(resBrasil?.publisher || googleInfo?.publisher || olInfo?.publishers?.[0]?.name || "").trim();
      if (pub) {
        nextSnap.selo = pub;
        if (!nextSnap.grupo) nextSnap.grupo = pub;
      }

      const pgs = resBrasil?.page_count || googleInfo?.pageCount || olInfo?.number_of_pages;
      if (pgs && Number(pgs) > 0) nextSnap.pages = String(pgs);

      const year =
        resBrasil?.year ||
        String(googleInfo?.publishedDate || "").match(/\d{4}/)?.[0] ||
        String(olInfo?.publish_date || "").match(/\d{4}/)?.[0];
      if (year) nextSnap.ano_pub = String(year);

      const brasilSubjects = toCleanStrings(resBrasil?.subjects);
      const googleCategories = toCleanStrings(googleInfo?.categories);
      const olSubjects = toCleanStrings(olInfo?.subjects);
      const genres = brasilSubjects.length ? brasilSubjects : googleCategories.length ? googleCategories : olSubjects;
      if (genres.length > 0) {
        nextSnap.genre = genres[0];
        if (!allowedGenres.some((g) => g.toLowerCase() === genres[0].toLowerCase())) {
          allowFixRawGenre = true;
        }
      }

      const rawFmt = String(resBrasil?.format || "").toUpperCase();
      const rawDesc = String(resBrasil?.synopsis || googleInfo?.description || "").toLowerCase();
      if (rawFmt === "DIGITAL" || rawDesc.includes("e-book")) nextSnap.formato = "E-book";
      else if (rawFmt.includes("HARDCOVER") || rawDesc.includes("capa dura")) nextSnap.formato = "Capa Dura";
      else nextSnap.formato = "Brochura";

      if ((resBrasil || googleInfo?.language === "pt") && !nextSnap.pais) {
        nextSnap.pais = "Brasil";
        allowFixGuessedPais = true;
      }

      const syn = String(resBrasil?.synopsis || googleInfo?.description || "").trim();
      if (syn && !nextSnap.synopsis) nextSnap.synopsis = syn;

      const cover =
        googleInfo?.imageLinks?.thumbnail ||
        googleInfo?.imageLinks?.smallThumbnail ||
        olInfo?.cover?.large ||
        olInfo?.cover?.medium;
      if (cover && !nextSnap.cover_url) {
        nextSnap.cover_url = String(cover).replace(/^http:/i, "https:");
      }

      setForm(nextSnap);
      setIsbnLoading(false);

      const needsAi =
        !nextSnap.synopsis ||
        !nextSnap.tradutor ||
        !nextSnap.genre ||
        allowFixRawGenre ||
        !nextSnap.authors ||
        !nextSnap.pais ||
        allowFixGuessedPais ||
        !nextSnap.genero_autor ||
        !nextSnap.selo ||
        !nextSnap.pages ||
        !nextSnap.ano_pub;

      if (needsAi) {
        await runAiEnrichment({
          snapshot: nextSnap,
          autoTriggered: true,
          apiContext,
          allowFixGuessedPais,
          allowFixRawGenre,
        });
      }
    } catch (err) {
      setIsbnLoading(false);
      onNotify("error", "Erro na consulta do ISBN", (err as Error).message);
    }
  };

  const handleSuggestTrailWithAi = async () => {
    if (!form.title.trim()) {
      onNotify("warning", "Informe o título", "Preencha o título da obra antes de pedir sugestão à IA.");
      return;
    }
    setTrailAiLoading(true);
    try {
      const resp = await fetch("/api/ai/rate-difficulty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          books: [
            {
              bookId: editingBook?.id || "draft",
              title: form.title,
              authors: form.authors,
              pages: form.pages,
              genre: form.genre,
              synopsis: form.synopsis,
            },
          ],
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as AiRateDifficultyResponse;
      if (!resp.ok || !data.ok || !data.ratings?.length) {
        onNotify(
          "warning",
          "Não foi possível sugerir notas",
          data.error || `Erro ao consultar IA (HTTP ${resp.status}).`
        );
        return;
      }
      const r = data.ratings[0];
      setForm((prev) => ({
        ...prev,
        trilha_linguagem: String(r.linguagem),
        trilha_estrutura: String(r.estrutura),
        trilha_densidade: String(r.densidade),
        trilha_alertas: r.alertas || [],
        trilha_serie: r.serie || prev.trilha_serie,
        trilha_serie_ordem: r.serie_ordem ? String(r.serie_ordem) : prev.trilha_serie_ordem,
        trilha_categoria: r.categoria || "trilha",
        trilha_porque_agora: r.porque_agora || prev.trilha_porque_agora,
      }));
      onNotify(
        "success",
        "Sugestão da IA aplicada",
        "Confira as notas de linguagem, estrutura, densidade e alertas antes de salvar."
      );
    } catch (err) {
      onNotify("error", "Erro na consulta à IA", (err as Error).message);
    } finally {
      setTrailAiLoading(false);
    }
  };

  const toggleTrailAlert = (alertName: string) => {
    setForm((prev) => {
      const exists = prev.trilha_alertas.some((a) => a.toLowerCase() === alertName.toLowerCase());
      return {
        ...prev,
        trilha_alertas: exists
          ? prev.trilha_alertas.filter((a) => a.toLowerCase() !== alertName.toLowerCase())
          : [...prev.trilha_alertas, alertName],
      };
    });
  };

  const trailPreview = useMemo(() => {
    const ext = computeExtensionPoints(form.pages);
    const l = form.trilha_linguagem !== "" ? parseInt(form.trilha_linguagem, 10) : null;
    const e = form.trilha_estrutura !== "" ? parseInt(form.trilha_estrutura, 10) : null;
    const d = form.trilha_densidade !== "" ? parseInt(form.trilha_densidade, 10) : null;
    const manual = form.trilha_nivel_manual !== "" ? parseInt(form.trilha_nivel_manual, 10) : null;
    const hasAll = l !== null && e !== null && d !== null && !Number.isNaN(l) && !Number.isNaN(e) && !Number.isNaN(d);
    const total = hasAll ? l + e + d + ext.points : null;
    const calcLevel = total !== null ? pointsToLevel(total) : null;
    const effective = manual && manual >= 1 && manual <= 6 ? manual : calcLevel;
    return { ext, total, calcLevel, manual, effective };
  }, [
    form.pages,
    form.trilha_linguagem,
    form.trilha_estrutura,
    form.trilha_densidade,
    form.trilha_nivel_manual,
  ]);

  const seriesOptions = useMemo(() => {
    const s = new Set<string>();
    allBooks.forEach((b) => {
      if (b.trilha_serie) s.add(b.trilha_serie);
    });
    return [...s].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [allBooks]);

  const handleCoverLocalFile = async (file: File) => {
    try {
      const res = await resizeAndCompressImage(file, 600, 900, 0.82);
      setField("cover_url", res.dataUrl);
      onNotify("success", "Capa pronta para salvar", `${file.name} (~${Math.round(res.dataUrl.length / 1024)} KB)`);
    } catch (err) {
      onNotify("error", "Erro ao carregar imagem", (err as Error).message);
    }
  };

  const handleSubmit = async () => {
    const effectiveId = editingBook?.id ?? mergeTarget?.id ?? null;

    const isHerancaOrWish = Boolean(
      form.heranca_fase ||
        form.heranca_ano ||
        form.heranca_papel ||
        form.aquisicao === "Desejo" ||
        form.aquisicao === "Wishlist" ||
        (effectiveTargetBook && isHerancaBook(effectiveTargetBook as unknown as Record<string, unknown>))
    );

    if (!form.title.trim() || !form.authors.trim() || !form.aquisicao.trim()) {
      setTab("basico");
      onNotify("warning", "Campos obrigatórios", "Preencha Título, Autor(es) e Situação no Acervo.");
      return;
    }

    if (!isHerancaOrWish) {
      if (!form.isbn.trim()) {
        setTab("basico");
        onNotify("warning", "ISBN obrigatório", "Preencha o ISBN na aba Básico (ou marque como Desejo / Herança).");
        return;
      }
      if (!form.selo.trim() || !form.pages.trim()) {
        setTab("editoracao");
        onNotify("warning", "Editoração incompleta", "Preencha Selo e Número de Páginas.");
        return;
      }
    }

    const isbnCheck = normalizeIsbn(form.isbn);
    if (isbnCheck) {
      const dup = allBooks.find((b) => normalizeIsbn(b.isbn) === isbnCheck && b.id !== effectiveId);
      if (dup) {
        setTab("basico");
        setPendingDupPrompt(true);
        onNotify(
          "error",
          "ISBN já cadastrado",
          `Já existe "${dup.title}" com este ISBN. Clique em "Atualizar este registro" no aviso acima para mesclar sem duplicar.`
        );
        return;
      }
    }

    if (!effectiveId && duplicateCandidates.length > 0) {
      setTab("basico");
      setPendingDupPrompt(true);
      onNotify(
        "warning",
        "Obra já cadastrada no acervo",
        "Escolha no alerta acima se deseja atualizar o registro existente (mantendo o Plano Herança) ou cadastrar como nova edição."
      );
      return;
    }

    let precoNum: number | string = "";
    if (form.preco.trim() !== "") {
      const parsed = parseFloat(form.preco.replace("R$", "").replace(/\s/g, "").replace(",", "."));
      precoNum = Number.isNaN(parsed) ? form.preco.trim() : parsed;
    }

    const prioParsed = parseInt(form.heranca_prioridade_personalizada.trim(), 10);
    const prioVal: number | string = Number.isNaN(prioParsed) ? "" : prioParsed;
    const normPais = (normalizeCountryName(form.pais) as string) || form.pais.trim();
    const normHerancaAno = normalizeHerancaAno(form.heranca_ano);
    const anoCompraParsed = parseInt(form.ano_compra.trim(), 10);
    const anoCompraVal: number | string = form.ano_compra.trim()
      ? Number.isNaN(anoCompraParsed)
        ? form.ano_compra.trim()
        : anoCompraParsed
      : "";

    const raw_data: Record<string, unknown> = {
      "Melhores do ano?": form.melhores,
      Tradutor: form.tradutor,
      País: normPais,
      "País de publicação da obra original": normPais,
      "Ano de Publicação": form.ano_pub,
      Selo: form.selo,
      "Grupo editorial": form.grupo,
      Coleção: form.colecao,
      Formato: form.formato,
      Status: form.status,
      Aquisição: form.aquisicao,
      "Preço Pago": precoNum,
      "Ano de Compra": anoCompraVal,
      "Gênero do autor": form.genero_autor,
      Indicação: form.indicacao,
      "Por que li?": form.porque_li,
      "Como adquiri": form.como_adquiri,
      "Mês de leitura": form.mes_leitura,
      "Ano de Leitura": form.ano_leitura,
      "Releitura?": form.releitura,
      Nota: form.nota,
      Sinopse: form.synopsis,
      "Classificação literária": form.genre,
      "Categoria literária": form.genre,
      Gênero: form.genre,
      "Fase do Plano": form.heranca_fase,
      "Ano do Plano": normHerancaAno,
      "Papel no Plano": form.heranca_papel,
      "Ordem no Ano": form.heranca_ordem,
      "Por que entrou na herança?": form.heranca_motivo,
      "Capa Dura Herança": form.heranca_capadura,
      "Costurado Herança": form.heranca_costurado,
      "Papel Alcalino Herança": form.heranca_papelalcalino,
      "Tradução Referência Herança": form.heranca_traducao,
      "Dica de Edição & Curadoria": form.heranca_dica_personalizada.trim(),
      "Prioridade na Fila de Compra": prioVal,
      "Editoras Recomendadas": form.heranca_editoras_personalizadas.trim(),
      "Trilha Linguagem": form.trilha_linguagem !== "" ? parseInt(form.trilha_linguagem, 10) : null,
      "Trilha Estrutura": form.trilha_estrutura !== "" ? parseInt(form.trilha_estrutura, 10) : null,
      "Trilha Densidade": form.trilha_densidade !== "" ? parseInt(form.trilha_densidade, 10) : null,
      "Trilha Nível Manual":
        form.trilha_nivel_manual !== "" ? parseInt(form.trilha_nivel_manual, 10) : null,
      "Trilha Alertas": form.trilha_alertas,
      "Trilha Série": form.trilha_serie.trim(),
      "Trilha Ordem na Série":
        form.trilha_serie_ordem !== "" ? parseInt(form.trilha_serie_ordem, 10) : null,
      "Trilha Categoria": form.trilha_categoria,
      "Trilha Por que agora": form.trilha_porque_agora.trim(),
    };

    const parseOptNum = (v: string): number | null => {
      if (!v.trim()) return null;
      const n = parseInt(v, 10);
      return Number.isNaN(n) ? null : n;
    };

    const payload: Record<string, unknown> = {
      title: form.title.trim(),
      isbn: form.isbn.trim(),
      pais: normPais,
      authors: form.authors.trim(),
      genre: form.genre.trim(),
      publisher: form.grupo.trim() || form.selo.trim(),
      colecao: form.colecao.trim(),
      pages: form.pages.trim(),
      cover_url: form.cover_url.trim(),
      status: form.status.trim(),
      aquisicao: form.aquisicao.trim(),
      preco: precoNum,
      ano_compra: anoCompraVal,
      nota: form.nota,
      synopsis: form.synopsis.trim(),
      heranca_fase: form.heranca_fase,
      heranca_ano: normHerancaAno,
      heranca_papel: form.heranca_papel,
      heranca_ordem: form.heranca_ordem,
      heranca_motivo: form.heranca_motivo.trim(),
      heranca_capadura: form.heranca_capadura,
      heranca_costurado: form.heranca_costurado,
      heranca_papelalcalino: form.heranca_papelalcalino,
      heranca_traducao: form.heranca_traducao,
      heranca_dica_personalizada: form.heranca_dica_personalizada.trim(),
      heranca_prioridade_personalizada: prioVal,
      heranca_editoras_personalizadas: form.heranca_editoras_personalizadas.trim(),
      trilha_linguagem: parseOptNum(form.trilha_linguagem),
      trilha_estrutura: parseOptNum(form.trilha_estrutura),
      trilha_densidade: parseOptNum(form.trilha_densidade),
      trilha_nivel_manual: parseOptNum(form.trilha_nivel_manual),
      trilha_alertas: form.trilha_alertas,
      trilha_serie: form.trilha_serie.trim(),
      trilha_serie_ordem: parseOptNum(form.trilha_serie_ordem),
      trilha_categoria: form.trilha_categoria,
      trilha_porque_agora: form.trilha_porque_agora.trim(),
      raw_data,
    };

    setSaving(true);
    try {
      await onSave(payload, effectiveId);
      onClose();
    } catch (err) {
      onNotify("error", "Erro ao salvar livro", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent-gold)] focus:outline-none";

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      icon={<AppIcon name="cadastro" size="lg" />}
      title={editingBook ? "Editar Livro" : mergeTarget ? "Atualizar Livro Existente" : "Novo Livro"}
      subtitle={
        editingBook
          ? editingBook.title
          : mergeTarget
            ? `Mesclando nova compra em "${mergeTarget.title}" (sem duplicar)`
            : "Cadastre por ISBN, código de barras ou preenchimento com IA Gemini"
      }
      footer={
        <>
          <div>
            {editingBook && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(editingBook)}
                className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-terracotta)]/40 bg-[var(--accent-terracotta-soft)] px-3.5 py-2 text-xs font-bold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)] hover:text-white cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-5 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Salvando..." : mergeTarget ? "Atualizar Obra Existente" : "Salvar Obra"}
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {/* Smart Duplicate Detection / Merge-in-Place Banner */}
        {mergeTarget && !editingBook && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--accent-pine)]/45 bg-[var(--accent-pine-soft)] p-3.5 text-xs">
            <div className="flex min-w-0 items-start gap-2.5">
              <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
              <div className="min-w-0">
                <div className="font-bold text-[var(--accent-pine)]">
                  Atualizando cadastro existente: &ldquo;{mergeTarget.title}&rdquo;
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                  {mergeTarget.heranca_fase
                    ? `Plano Herança preservado (${mergeTarget.heranca_fase}${mergeTarget.heranca_ano ? ` · ${mergeTarget.heranca_ano}` : ""}). `
                    : ""}
                  Ao salvar, o registro original será atualizado com os dados da sua compra, sem gerar duplicata.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMergeTarget(null)}
              className="btn-press shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              Desvincular
            </button>
          </div>
        )}

        {!effectiveTargetBook && duplicateCandidates.length > 0 && (
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
              pendingDupPrompt
                ? "border-[var(--accent-terracotta)] bg-[var(--accent-terracotta-soft)] ring-2 ring-[var(--accent-terracotta)]/30"
                : "border-[var(--accent-gold)]/60 bg-[var(--accent-gold-soft)]"
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  pendingDupPrompt ? "text-[var(--accent-terracotta)]" : "text-[var(--accent-gold)]"
                }`}
              />
              <div className="min-w-0">
                <div className="font-bold text-[var(--ink-primary)]">
                  {duplicateCandidates[0].reason === "same_isbn"
                    ? "Este ISBN já está cadastrado na sua biblioteca!"
                    : "Esta obra já existe no seu cadastro!"}
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                  Para não criar duplicata nem perder o vínculo do Plano Herança e a prioridade, atualize o registro já existente:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {duplicateCandidates.slice(0, 3).map((cand) => (
                <div
                  key={cand.book.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)]">
                        {cand.book.title}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          cand.isWishlist
                            ? "bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                            : "bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                        }`}
                      >
                        {cand.book.aquisicao || "Desejo"}
                      </span>
                      {cand.book.heranca_fase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#181C20] px-2 py-0.5 text-[10px] font-bold text-[#F5D68B]">
                          <Hourglass className="h-2.5 w-2.5" />
                          {cand.book.heranca_fase}
                        </span>
                      )}
                      {cand.book.heranca_prioridade_compra && (
                        <span className="tabular-nums rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-gold)]">
                          #{cand.book.heranca_prioridade_compra}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      {cand.book.authors}
                      {cand.book.isbn ? ` · ISBN ${cand.book.isbn}` : " · sem ISBN"}
                      {cand.book.heranca_ano ? ` · ${cand.book.heranca_ano}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => adoptExistingBook(cand.book)}
                      className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-pine)] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[var(--accent-pine-hover)] cursor-pointer"
                    >
                      <GitMerge className="h-3.5 w-3.5" />
                      Atualizar este registro
                    </button>
                    {cand.reason !== "same_isbn" && (
                      <button
                        type="button"
                        onClick={() => {
                          setIgnoredMatchIds((prev) => [...prev, cand.book.id]);
                          setPendingDupPrompt(false);
                        }}
                        className="btn-press rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        Nova edição separada
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Gemini AI Action Bar */}
        <div className="rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)] shrink-0" />
              {aiLoading ? (
                <ThinkingStatus states={AI_THINKING_STEPS} className="text-xs" />
              ) : (
                <span>Assistente Bibliográfico IA (Gemini + Busca Web)</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenCoverScanner && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={onOpenCoverScanner}
                  className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-pine)]/40 bg-[var(--accent-pine-soft)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pine)] hover:bg-[var(--accent-pine)] hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  Ler Capa (IA)
                </button>
              )}
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => runAiEnrichment({ overwrite: false })}
                className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-[#181C20] px-3 py-1.5 text-xs font-bold text-[#F5D68B] hover:bg-[#242A30] disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                Completar Faltantes (IA)
              </button>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => runAiEnrichment({ overwrite: true })}
                className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] disabled:opacity-50 cursor-pointer"
              >
                Reavaliar Tudo
              </button>
            </div>
          </div>

          {aiFeedback && (
            <div
              className={`mt-2.5 rounded-lg border px-3 py-2 text-xs ${
                aiFeedback.tone === "success"
                  ? "border-[var(--accent-pine)]/40 bg-[var(--accent-pine-soft)] text-[var(--ink-primary)]"
                  : aiFeedback.tone === "error"
                    ? "border-[var(--accent-terracotta)]/40 bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5 font-medium">
                <span>{aiFeedback.text}</span>
                {aiFeedback.usedSearch !== undefined && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
                    <Globe2 className="h-3 w-3 text-[var(--accent-pine)]" />
                    {aiFeedback.usedSearch ? "Busca na web" : "Conhecimento IA"}
                  </span>
                )}
              </div>
              {aiFeedback.notes && (
                <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{aiFeedback.notes}</p>
              )}
              {aiFeedback.sources && aiFeedback.sources.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {aiFeedback.sources.slice(0, 4).map((s) => (
                    <a
                      key={s.url}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--accent-pine)] hover:underline"
                    >
                      <span className="max-w-[160px] truncate">{s.title || s.url}</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6 Tabs (Transitions.dev 16-tabs-sliding) */}
        <div className="overflow-x-auto pb-1">
          <SlidingTabs<FormTab>
            ariaLabel="Abas do formulário de livro"
            size="sm"
            value={tab}
            onChange={setTab}
            items={[
              { value: "basico", label: "Básico" },
              { value: "editoracao", label: "Editoração" },
              { value: "classificacao", label: "Classificação" },
              { value: "trilha", label: "Trilha" },
              { value: "heranca", label: "Herança 35 Anos" },
              { value: "avaliacao", label: "Avaliação & Leitura" },
            ]}
          />
        </div>

        {/* Tab 1: Básico */}
        {tab === "basico" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                ISBN-10 / ISBN-13
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={form.isbn}
                  onChange={(e) => setField("isbn", e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleFetchIsbn();
                    }
                  }}
                  placeholder="9788535914849"
                  className={inputClass}
                />
                <button
                  type="button"
                  disabled={isbnLoading}
                  onClick={() => void handleFetchIsbn()}
                  title="Buscar metadados pelo ISBN"
                  className="btn-press inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent-pine)] px-3 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>{isbnLoading ? "..." : "Buscar"}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenBarcodeScanner}
                  title="Escanear código de barras pela câmera"
                  className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>
            </div>

            <TagCombobox
              label="Situação no Acervo"
              required
              value={form.aquisicao}
              onChange={(v) => setField("aquisicao", v)}
              options={dropdownLists.aquisicoes?.length ? dropdownLists.aquisicoes : ["Adquirido", "Desejo"]}
              onCreateOption={(v) => onCreateDropdownOption("aquisicoes", v)}
            />

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Título da Obra *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                placeholder="Ex: Grande Sertão: Veredas"
                className={inputClass}
              />
            </div>

            <TagCombobox
              label="Autor(es)"
              required
              multiple
              value={form.authors}
              onChange={(v) => setField("authors", v)}
              options={authorOptions}
              onCreateOption={(v) => onCreateDropdownOption("autores", v)}
            />

            <TagCombobox
              label="Tradutor(es)"
              multiple
              value={form.tradutor}
              onChange={(v) => setField("tradutor", v)}
              options={tradutorOptions}
              onCreateOption={(v) => onCreateDropdownOption("tradutores", v)}
            />

            {/* Cover URL + Upload */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Capa (URL ou envio do computador)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={form.cover_url}
                  onChange={(e) => setField("cover_url", e.target.value)}
                  placeholder="https://... ou clique em Do PC"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Do PC
                </button>
                {form.cover_url && (
                  <button
                    type="button"
                    onClick={() => setField("cover_url", "")}
                    title="Remover capa"
                    className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--accent-terracotta)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleCoverLocalFile(f);
                  e.target.value = "";
                }}
              />
              {form.cover_url && (
                <div className="mt-2 flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
                  <img
                    src={form.cover_url}
                    alt="Prévia da capa"
                    className="h-16 w-11 rounded object-cover shadow-sm"
                  />
                  <div className="text-xs text-[var(--ink-muted)]">
                    <div className="inline-flex items-center gap-1 font-semibold text-[var(--accent-pine)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Capa carregada e pronta para salvar
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Sinopse
              </label>
              <textarea
                rows={4}
                value={form.synopsis}
                onChange={(e) => setField("synopsis", e.target.value)}
                placeholder="Resumo editorial da obra..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Tab 2: Editoração */}
        {tab === "editoracao" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TagCombobox
              label="Grupo Editorial"
              value={form.grupo}
              onChange={(v) => setField("grupo", v)}
              options={grupoOptions}
              onCreateOption={(v) => onCreateDropdownOption("grupos", v)}
            />
            <TagCombobox
              label="Selo / Editora"
              required
              value={form.selo}
              onChange={(v) => setField("selo", v)}
              options={seloOptions}
              onCreateOption={(v) => onCreateDropdownOption("selos", v)}
            />
            <TagCombobox
              label="Coleção"
              value={form.colecao}
              onChange={(v) => setField("colecao", v)}
              options={colecaoOptions}
              onCreateOption={(v) => onCreateDropdownOption("colecoes", v)}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Ano de Publicação
              </label>
              <input
                type="text"
                value={form.ano_pub}
                onChange={(e) => setField("ano_pub", e.target.value)}
                placeholder="Ex: 2023"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Número de Páginas *
              </label>
              <input
                type="number"
                min={1}
                value={form.pages}
                onChange={(e) => setField("pages", e.target.value)}
                placeholder="Ex: 352"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Preço Pago (R$)
                </label>
                <input
                  type="text"
                  value={form.preco}
                  onChange={(e) => setField("preco", e.target.value)}
                  placeholder="Ex: 79,90"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Ano de Compra
                </label>
                <input
                  type="number"
                  value={form.ano_compra}
                  onChange={(e) => setField("ano_compra", e.target.value)}
                  placeholder="2026"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Classificação */}
        {tab === "classificacao" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TagCombobox
              label="Classificação Literária"
              value={form.genre}
              onChange={(v) => setField("genre", v)}
              options={allowedGenres}
              onCreateOption={(v) => onCreateDropdownOption("generos_literarios", v)}
            />
            <TagCombobox
              label="País de Origem da Obra"
              value={form.pais}
              onChange={(v) => setField("pais", v)}
              options={countryOptions}
              onCreateOption={(v) => onCreateDropdownOption("paises", v)}
            />
            <TagCombobox
              label="Formato"
              required
              value={form.formato}
              onChange={(v) => setField("formato", v)}
              options={
                dropdownLists.formatos?.length
                  ? dropdownLists.formatos
                  : ["Brochura", "Capa Dura", "E-book", "Box Brochura", "Box Capa Dura"]
              }
              onCreateOption={(v) => onCreateDropdownOption("formatos", v)}
            />
            <TagCombobox
              label="Gênero do Autor"
              value={form.genero_autor}
              onChange={(v) => setField("genero_autor", v)}
              options={
                dropdownLists.generos_autor?.length
                  ? dropdownLists.generos_autor
                  : ["Masculino", "Feminino", "Misto"]
              }
              onCreateOption={(v) => onCreateDropdownOption("generos_autor", v)}
            />
            <TagCombobox
              label="Status de Leitura"
              value={form.status}
              onChange={(v) => setField("status", v)}
              options={
                dropdownLists.status?.length
                  ? dropdownLists.status
                  : ["Aguardando", "Lendo", "Lido", "Abandonado", "Wishlist"]
              }
              onCreateOption={(v) => onCreateDropdownOption("status", v)}
            />
          </div>
        )}

        {/* Tab 4: Trilha de Leitura */}
        {tab === "trilha" && (
          <div className="space-y-4">
            {/* Live summary & AI suggestion bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-pine)]/35 bg-[var(--accent-pine-soft)] p-3.5">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-pine)]">
                  Nivelamento na Trilha de Leitura
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
                  {trailPreview.effective ? (
                    <>
                      <span>{getLevelMeta(trailPreview.effective).label}</span>
                      {trailPreview.manual ? (
                        <span className="rounded-full bg-[var(--accent-gold)] px-2 py-0.5 text-[10px] font-bold text-[#181C20]">
                          Nível manual
                        </span>
                      ) : (
                        <span className="tabular-nums rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                          {trailPreview.total} / 13 pts (extensão: +{trailPreview.ext.points})
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-xs font-medium text-[var(--ink-muted)]">
                      Responda os 3 critérios abaixo (extensão automática: +{trailPreview.ext.points} pt
                      {trailPreview.ext.estimated ? " estim." : `, ${trailPreview.ext.pagesNum}p`}) ou use a IA.
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={trailAiLoading}
                onClick={() => void handleSuggestTrailWithAi()}
                className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-[#181C20] px-3 py-1.5 text-xs font-bold text-[#F5D68B] hover:bg-[#242A30] disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className={`h-3.5 w-3.5 text-[var(--accent-gold)] ${trailAiLoading ? "animate-spin" : ""}`} />
                {trailAiLoading ? "Avaliando..." : "Sugerir notas com IA"}
              </button>
            </div>

            {/* 3 Difficulty Criteria */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Linguagem (0–4)
                </label>
                <select
                  value={form.trilha_linguagem}
                  onChange={(e) => setField("trilha_linguagem", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Não pontuado</option>
                  {LINGUAGEM_RUBRIC.map((item) => (
                    <option key={item.score} value={String(item.score)}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                  0 atual e simples até 4 arcaica/em verso.
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Estrutura (0–3)
                </label>
                <select
                  value={form.trilha_estrutura}
                  onChange={(e) => setField("trilha_estrutura", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Não pontuado</option>
                  {ESTRUTURA_RUBRIC.map((item) => (
                    <option key={item.score} value={String(item.score)}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                  0 linear até 3 fragmentada ou experimental.
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Densidade dos Temas (0–3)
                </label>
                <select
                  value={form.trilha_densidade}
                  onChange={(e) => setField("trilha_densidade", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Não pontuado</option>
                  {DENSIDADE_RUBRIC.map((item) => (
                    <option key={item.score} value={String(item.score)}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                  0 entretenimento até 3 filosófica/densa.
                </p>
              </div>
            </div>

            {/* Category, Manual Override & Series */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Categoria na Trilha
                </label>
                <select
                  value={form.trilha_categoria}
                  onChange={(e) => setField("trilha_categoria", e.target.value as TrailCategory)}
                  className={inputClass}
                >
                  <option value="trilha">Entra na Trilha (padrão)</option>
                  <option value="infantil">0 · Infantil (separado, opcional)</option>
                  <option value="consulta">Consulta / fora da trilha</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Nível Manual (sobrepõe o cálculo)
                </label>
                <select
                  value={form.trilha_nivel_manual}
                  onChange={(e) => setField("trilha_nivel_manual", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Automático (pela soma dos pontos)</option>
                  {TRAIL_LEVELS.map((lvl) => (
                    <option key={lvl.level} value={String(lvl.level)}>
                      {lvl.label}
                    </option>
                  ))}
                </select>
              </div>
              <TagCombobox
                label="Série (se pertencer a uma)"
                value={form.trilha_serie}
                onChange={(v) => setField("trilha_serie", v)}
                options={seriesOptions}
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Ordem na Série
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.trilha_serie_ordem}
                  onChange={(e) => setField("trilha_serie_ordem", e.target.value)}
                  placeholder="Ex: 1, 2, 3..."
                  className={inputClass}
                />
              </div>
            </div>

            {/* Por que agora */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Por que agora? (nota breve para a trilha)
              </label>
              <input
                type="text"
                value={form.trilha_porque_agora}
                onChange={(e) => setField("trilha_porque_agora", e.target.value)}
                placeholder="Ex: Porta de entrada para García Márquez; leitura em comum com meu filho..."
                className={inputClass}
              />
            </div>

            {/* Maturity Alerts */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
              <div>
                <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Maturidade do Conteúdo (não soma pontos)
                </div>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Serve de alerta ou bloqueio conforme o perfil do leitor e a idade configurada.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ...STANDARD_MATURITY_ALERTS,
                  ...form.trilha_alertas.filter(
                    (a) => !STANDARD_MATURITY_ALERTS.some((s) => s.toLowerCase() === a.toLowerCase())
                  ),
                ].map((alert) => {
                  const active = form.trilha_alertas.some(
                    (a) => a.toLowerCase() === alert.toLowerCase()
                  );
                  return (
                    <button
                      key={alert}
                      type="button"
                      onClick={() => toggleTrailAlert(alert)}
                      className={`btn-press rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        active
                          ? "border-[var(--accent-terracotta)] bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {active ? `✓ ${alert}` : `+ ${alert}`}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customAlertInput}
                  onChange={(e) => setCustomAlertInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && customAlertInput.trim()) {
                      e.preventDefault();
                      toggleTrailAlert(customAlertInput.trim());
                      setCustomAlertInput("");
                    }
                  }}
                  placeholder="Adicionar outro alerta (ex: Luto, Abuso)..."
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!customAlertInput.trim()) return;
                    toggleTrailAlert(customAlertInput.trim());
                    setCustomAlertInput("");
                  }}
                  className="btn-press shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  Adicionar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Herança 35 Anos */}
        {tab === "heranca" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Fase do Plano
                </label>
                <select
                  value={form.heranca_fase}
                  onChange={(e) => setField("heranca_fase", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Não faz parte do plano</option>
                  {HERANCA_PHASES_META.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Ano do Plano (1 a 35)
                </label>
                <select
                  value={form.heranca_ano}
                  onChange={(e) => setField("heranca_ano", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Selecione...</option>
                  {Object.values(HERANCA_ANO_CANONICAL).map((ano) => (
                    <option key={ano} value={ano}>
                      {ano}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Papel na Herança
                </label>
                <select
                  value={form.heranca_papel}
                  onChange={(e) => setField("heranca_papel", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Selecione...</option>
                  <option value="Pilar">Pilar</option>
                  <option value="Prazer">Prazer</option>
                  <option value="Livro de Luxo">Livro de Luxo</option>
                  <option value="Aposta Recente">Aposta Recente</option>
                  <option value="Vaga Livre">Vaga Livre</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Ordem no Ano (1–24)
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={form.heranca_ordem}
                  onChange={(e) => setField("heranca_ordem", e.target.value)}
                  placeholder="Ex: 1"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Livro-Tombo — Por que esta obra entrou na herança da família?
              </label>
              <textarea
                rows={2}
                value={form.heranca_motivo}
                onChange={(e) => setField("heranca_motivo", e.target.value)}
                placeholder="Dedicatória ou motivo afetivo/literário para as próximas gerações..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { key: "heranca_capadura" as const, label: "Capa Dura" },
                { key: "heranca_costurado" as const, label: "Miolo Costurado" },
                { key: "heranca_papelalcalino" as const, label: "Papel Alcalino" },
                { key: "heranca_traducao" as const, label: "Tradução Referência" },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={form[item.key]}
                    onChange={(e) => setField(item.key, e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent-pine)]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            {/* Editorial Tip & Priority Customization */}
            <div className="rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                  Curadoria &amp; Prioridade de Compra
                </span>
                {defaultFase1Dica && (
                  <button
                    type="button"
                    onClick={() => {
                      setField("heranca_prioridade_personalizada", String(defaultFase1Dica.prioridade || ""));
                      setField(
                        "heranca_editoras_personalizadas",
                        (defaultFase1Dica.editoras_sugeridas || []).join(", ")
                      );
                      setField("heranca_dica_personalizada", defaultFase1Dica.dica || "");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-primary)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {defaultFase1Dica.prioridade
                      ? `Restaurar padrão (#${defaultFase1Dica.prioridade})`
                      : "Restaurar dica padrão"}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                    Prioridade (#)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.heranca_prioridade_personalizada}
                    onChange={(e) => setField("heranca_prioridade_personalizada", e.target.value)}
                    placeholder="Ex: 14"
                    className={inputClass}
                  />
                  {(() => {
                    const pNum = parseInt(form.heranca_prioridade_personalizada.trim(), 10);
                    if (Number.isNaN(pNum) || pNum <= 0) return null;
                    const dup = allBooks.find(
                      (b) =>
                        b.id !== (editingBook?.id ?? mergeTarget?.id) &&
                        b.heranca_prioridade_compra === pNum
                    );
                    if (!dup) return null;
                    return (
                      <p className="mt-1 text-[11px] font-semibold text-[var(--accent-terracotta)]">
                        Prioridade #{pNum} já usada em &ldquo;{dup.title}&rdquo;.
                      </p>
                    );
                  })()}
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-secondary)]">
                    Editoras Recomendadas
                  </label>
                  <input
                    type="text"
                    value={form.heranca_editoras_personalizadas}
                    onChange={(e) => setField("heranca_editoras_personalizadas", e.target.value)}
                    placeholder="Ex: Editora 34, Companhia das Letras"
                    className={inputClass}
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={form.heranca_dica_personalizada}
                onChange={(e) => setField("heranca_dica_personalizada", e.target.value)}
                placeholder="Orientações de tradução, acabamento ou edição especial..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Tab 5: Avaliação & Leitura */}
        {tab === "avaliacao" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Avaliação / Tier
              </label>
              <select
                value={form.nota}
                onChange={(e) => setField("nota", e.target.value)}
                className={inputClass}
              >
                <option value="">Sem nota</option>
                <option value="S">S — Livros da Vida (★★★★★)</option>
                <option value="A">A — Essenciais (★★★★)</option>
                <option value="B">B — Boas Leituras (★★★)</option>
                <option value="C">C — Passatempo (★★)</option>
                <option value="D">D — Fracos (★)</option>
                <option value="E">E — Esquecíveis</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TagCombobox
                label="Mês de Leitura"
                value={form.mes_leitura}
                onChange={(v) => setField("mes_leitura", v)}
                options={
                  dropdownLists.meses?.length
                    ? dropdownLists.meses
                    : [
                        "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
                        "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
                      ]
                }
                onCreateOption={(v) => onCreateDropdownOption("meses", v)}
              />
              <TagCombobox
                label="Ano de Leitura"
                value={form.ano_leitura}
                onChange={(v) => setField("ano_leitura", v)}
                options={dropdownLists.anos || ["2026", "2025", "2024", "2023"]}
                onCreateOption={(v) => onCreateDropdownOption("anos", v)}
              />
            </div>
            <TagCombobox
              label="Por que li?"
              value={form.porque_li}
              onChange={(v) => setField("porque_li", v)}
              options={dropdownLists.motivos_leitura || []}
              onCreateOption={(v) => onCreateDropdownOption("motivos_leitura", v)}
            />
            <TagCombobox
              label="Como adquiri"
              value={form.como_adquiri}
              onChange={(v) => setField("como_adquiri", v)}
              options={dropdownLists.como_adquiri || ["Compra própria", "Presente", "Clube de Leitura", "Sebo"]}
              onCreateOption={(v) => onCreateDropdownOption("como_adquiri", v)}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Indicação
              </label>
              <input
                type="text"
                value={form.indicacao}
                onChange={(e) => setField("indicacao", e.target.value)}
                placeholder="Quem indicou esta obra?"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Releitura?
                </label>
                <select
                  value={form.releitura}
                  onChange={(e) => setField("releitura", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Não informado</option>
                  <option value="Sim">Sim</option>
                  <option value="Não">Não</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Melhores do Ano?
                </label>
                <select
                  value={form.melhores}
                  onChange={(e) => setField("melhores", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Não</option>
                  <option value="Sim">Sim</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
