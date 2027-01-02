import { useCallback, useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, db } from "../lib/firebase";
import {
  getRaw,
  normalizeHerancaAno,
  STANDARD_LITERARY_GENRES,
} from "../lib/bookUtils";
import { normalizeCountryName, PRELOADED_BOOK_PAIS } from "../data/paises";
import { resolveBookHerancaDica } from "../data/herancaDicas";
import { createDefaultReadingTrailConfig } from "../lib/readingTrailEngine";
import type {
  Book,
  DropdownLists,
  HerancaDicaInfo,
  ReadingSession,
  ReadingTrailConfig,
  ToastMessage,
  TrailCategory,
} from "../types/book";

const TRAIL_LOCAL_STORAGE_KEY = "readingTrailConfig_v1";

function parseNullableInt(val: unknown, min?: number, max?: number): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = typeof val === "number" ? Math.round(val) : parseInt(String(val), 10);
  if (Number.isNaN(n)) return null;
  if (min !== undefined && n < min) return min;
  if (max !== undefined && n > max) return max;
  return n;
}

function parseAlertsArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((x) => String(x || "").trim()).filter(Boolean);
  }
  if (typeof val === "string" && val.trim()) {
    return val
      .split(/[,;|]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
}

function parseTrailCategory(val: unknown): TrailCategory {
  const s = String(val || "").trim().toLowerCase();
  if (s === "infantil") return "infantil";
  if (s === "consulta") return "consulta";
  return "trilha";
}

function readLocalTrailConfig(): ReadingTrailConfig {
  try {
    const raw = localStorage.getItem(TRAIL_LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReadingTrailConfig;
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore malformed localStorage
  }
  return createDefaultReadingTrailConfig();
}

function normalizeMatchText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Ensures each Top-100 purchase priority number (#1–#100) appears on at most
 * one canonical edition in the catalog (e.g., prevents two collector editions
 * of "Drácula" from both showing #23), while keeping editorial tips intact.
 */
function deduplicateComputedPriorities(list: Book[]): void {
  const byPrio = new Map<number, Book[]>();
  for (const book of list) {
    const p = book.heranca_prioridade_compra;
    if (typeof p === "number" && p > 0) {
      const bucket = byPrio.get(p);
      if (bucket) bucket.push(book);
      else byPrio.set(p, [book]);
    }
  }

  for (const [prio, candidates] of byPrio.entries()) {
    if (candidates.length <= 1) continue;

    const scoreCandidate = (b: Book): number => {
      let score = 0;
      const customRaw = String(b.heranca_prioridade_personalizada ?? "").trim();
      if (customRaw && parseInt(customRaw, 10) === prio) score += 1000;
      if (b.heranca_fase || b.heranca_ano || b.heranca_papel) score += 250;
      const tipTitle = b.heranca_dica_info?.titulo || "";
      if (tipTitle && normalizeMatchText(b.title) === normalizeMatchText(tipTitle)) score += 120;
      if ((b.aquisicao || "").trim().toLowerCase() === "desejo") score += 40;
      if (b.cover_url) score += 12;
      if (b.synopsis) score += 10;
      if (b.pages) score += 8;
      if (b.isbn) score += 6;
      return score;
    };

    candidates.sort((a, b) => {
      const diff = scoreCandidate(b) - scoreCandidate(a);
      if (diff !== 0) return diff;
      // Stable tiebreaker: newer / primary entry first
      return extractTimestampMs(b.addedAt) - extractTimestampMs(a.addedAt);
    });

    for (let i = 1; i < candidates.length; i++) {
      const secondary = candidates[i];
      secondary.heranca_prioridade_compra = null;
      if (secondary.heranca_dica_info) {
        secondary.heranca_dica_info = {
          ...secondary.heranca_dica_info,
          prioridade: null,
        };
      }
    }
  }
}

function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "object" && val !== null) {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  const parsed = new Date(String(val)).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function useToasts() {
  const [toasts, setToasts] = useState<Array<ToastMessage & { open: boolean }>>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: false } : t)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 280);
  }, []);

  const pushToast = useCallback(
    (msg: Omit<ToastMessage, "id">, durationMs = 4200) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...msg, id, open: false }]);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: true } : t)));
        });
      });
      if (durationMs > 0) {
        window.setTimeout(() => dismissToast(id), durationMs);
      }
      return id;
    },
    [dismissToast]
  );

  return { toasts, pushToast, dismissToast };
}

export function useLibraryData() {
  const [user, setUser] = useState<User | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [dropdownLists, setDropdownLists] = useState<DropdownLists>({
    generos_literarios: [...STANDARD_LITERARY_GENRES],
  });
  const [readingTrailConfig, setReadingTrailConfig] = useState<ReadingTrailConfig>(() =>
    readLocalTrailConfig()
  );

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => setUser(u));
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "books"),
      (snapshot) => {
        const list: Book[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          const raw = (data.raw_data as Record<string, unknown>) || {};
          const rawAuthors = data.authors;
          const authors = Array.isArray(rawAuthors)
            ? rawAuthors.join(", ")
            : String(rawAuthors || "");

          const bookGenre =
            String(data.genre || "") ||
            getRaw(raw, [
              "Classificação literária",
              "Classificação",
              "Categoria literária",
              "Categoria literaria",
              "Categoria",
              "Gênero",
              "Genero",
              "genre",
            ]);

          const preloadedPais = (PRELOADED_BOOK_PAIS as Record<string, string>)[docSnap.id] || "";
          const rawPais =
            String(data.pais || "") ||
            getRaw(raw, ["País de publicação da obra original", "País", "pais", "Pais"]) ||
            preloadedPais;
          const normalizedPais = (normalizeCountryName(rawPais) as string) || "";

          const paginasLidasRaw =
            data.paginas_lidas !== undefined
              ? data.paginas_lidas
              : getRaw(raw, ["Páginas Lidas", "Paginas Lidas"]) || 0;

          const sessionsRaw = Array.isArray(data.reading_sessions)
            ? data.reading_sessions
            : Array.isArray(raw["reading_sessions"])
              ? raw["reading_sessions"]
              : [];

          const bookObj: Book = {
            id: docSnap.id,
            melhores: getRaw(raw, ["Melhores do ano?", "Melhores do ano"]),
            title: String(data.title || "Sem Título"),
            isbn: String(data.isbn || ""),
            authors,
            tradutor: getRaw(raw, ["Tradutor", "Tradutor(e)"]),
            pais: normalizedPais,
            ano_pub: getRaw(raw, ["Ano de Publicação", "Ano"]),
            selo: getRaw(raw, ["Selo"]),
            grupo: getRaw(raw, ["Grupo editorial", "Grupo"]),
            publisher: String(data.publisher || ""),
            colecao: String(data.colecao || "") || getRaw(raw, ["Coleção", "Colecao", "Coleções"]),
            genre: bookGenre,
            formato: getRaw(raw, ["Formato"]),
            status: String(data.status || "") || getRaw(raw, ["Status"]),
            pages: String(data.pages ?? ""),
            genero_autor: getRaw(raw, ["Gênero do autor", "Gênero d(e) autor(e)"]),
            indicacao: getRaw(raw, ["Indicação"]),
            porque_li: getRaw(raw, ["Por que li?"]),
            como_adquiri: getRaw(raw, ["Como adquiri"]),
            mes_leitura: getRaw(raw, ["Mês de leitura"]),
            ano_leitura: getRaw(raw, ["Ano de Leitura"]),
            releitura: getRaw(raw, ["Releitura?"]),
            nota: String(data.nota || "") || getRaw(raw, ["Nota"]),
            synopsis:
              String(data.synopsis || "") ||
              getRaw(raw, ["Sinopse", "Synopsis", "Descricao", "Descrição"]),
            aquisicao:
              String(data.aquisicao || "") ||
              getRaw(raw, ["Aquisição", "Aquisicao", "Situação"]),
            preco:
              data.preco !== undefined && data.preco !== null && data.preco !== ""
                ? (data.preco as number | string)
                : getRaw(raw, ["Preço Pago", "Preço", "Preco", "Valor", "Preço pago"]),
            ano_compra:
              (data.ano_compra as number | string) ||
              getRaw(raw, ["Ano de Compra", "Ano Compra", "Ano de Aquisição", "Ano Aquisição"]),
            paginas_lidas: parseInt(String(paginasLidasRaw), 10) || 0,
            reading_sessions: sessionsRaw as ReadingSession[],
            cover_url: String(data.cover_url || ""),
            heranca_fase:
              String(data.heranca_fase || "") || getRaw(raw, ["Fase do Plano", "Herança Fase"]),
            heranca_ano: normalizeHerancaAno(
              data.heranca_ano || getRaw(raw, ["Ano do Plano", "Herança Ano"])
            ),
            heranca_papel:
              String(data.heranca_papel || "") || getRaw(raw, ["Papel no Plano", "Herança Papel"]),
            heranca_ordem:
              (data.heranca_ordem as number | string) ||
              getRaw(raw, ["Ordem no Ano", "Herança Ordem"]),
            heranca_motivo:
              String(data.heranca_motivo || "") ||
              getRaw(raw, ["Livro-Tombo", "Motivo Herança", "Por que entrou na herança?"]),
            heranca_capadura: Boolean(data.heranca_capadura || raw["Capa Dura Herança"]),
            heranca_costurado: Boolean(data.heranca_costurado || raw["Costurado Herança"]),
            heranca_papelalcalino: Boolean(
              data.heranca_papelalcalino || raw["Papel Alcalino Herança"]
            ),
            heranca_traducao: Boolean(
              data.heranca_traducao || raw["Tradução Referência Herança"]
            ),
            heranca_dica_personalizada:
              data.heranca_dica_personalizada !== undefined
                ? String(data.heranca_dica_personalizada)
                : getRaw(raw, [
                    "Dica de Edição & Curadoria",
                    "Dica Personalizada",
                    "heranca_dica_personalizada",
                  ]),
            heranca_prioridade_personalizada:
              data.heranca_prioridade_personalizada !== undefined
                ? (data.heranca_prioridade_personalizada as number | string)
                : getRaw(raw, [
                    "Prioridade Personalizada",
                    "Prioridade na Fila de Compra",
                    "heranca_prioridade_personalizada",
                  ]),
            heranca_editoras_personalizadas:
              data.heranca_editoras_personalizadas !== undefined
                ? (data.heranca_editoras_personalizadas as string | string[])
                : getRaw(raw, [
                    "Editoras Personalizadas",
                    "Editoras Recomendadas",
                    "heranca_editoras_personalizadas",
                  ]),
            heranca_dica_info: null,
            heranca_prioridade_compra: null,
            trilha_linguagem: parseNullableInt(
              data.trilha_linguagem ?? raw["Trilha Linguagem"],
              0,
              4
            ),
            trilha_estrutura: parseNullableInt(
              data.trilha_estrutura ?? raw["Trilha Estrutura"],
              0,
              3
            ),
            trilha_densidade: parseNullableInt(
              data.trilha_densidade ?? raw["Trilha Densidade"],
              0,
              3
            ),
            trilha_nivel_manual: parseNullableInt(
              data.trilha_nivel_manual ?? raw["Trilha Nível Manual"],
              1,
              6
            ),
            trilha_alertas: parseAlertsArray(data.trilha_alertas ?? raw["Trilha Alertas"]),
            trilha_serie:
              String(data.trilha_serie || "") || getRaw(raw, ["Trilha Série", "Série", "Serie"]),
            trilha_serie_ordem: parseNullableInt(
              data.trilha_serie_ordem ?? raw["Trilha Ordem na Série"],
              1,
              999
            ),
            trilha_categoria: parseTrailCategory(
              data.trilha_categoria ?? raw["Trilha Categoria"]
            ),
            trilha_porque_agora:
              String(data.trilha_porque_agora || "") || getRaw(raw, ["Trilha Por que agora"]),
            addedAt: data.addedAt || null,
            raw_data: raw,
          };

          const dica = resolveBookHerancaDica(bookObj) as HerancaDicaInfo | null;
          bookObj.heranca_dica_info = dica;
          bookObj.heranca_prioridade_compra = dica?.prioridade ?? null;
          list.push(bookObj);
        });

        deduplicateComputedPriorities(list);
        list.sort((a, b) => extractTimestampMs(b.addedAt) - extractTimestampMs(a.addedAt));
        setBooks(list);
        setLoading(false);
      },
      (err) => {
        console.error("Erro Firestore books:", err);
        setLoading(false);
      }
    );

    return unsub;
  }, []);

  useEffect(() => {
    const settingsRef = doc(db, "settings", "dropdown_lists");
    getDoc(settingsRef)
      .then((snap) => {
        if (!snap.exists()) {
          setDoc(settingsRef, {
            autores: [],
            tradutores: [],
            paises: [],
            selos: [],
            grupos: [],
            colecoes: [],
            generos_literarios: [...STANDARD_LITERARY_GENRES],
            formatos: ["Brochura", "Capa Dura", "E-book", "Box Brochura", "Box Capa Dura"],
            generos_autor: ["Masculino", "Feminino", "Misto"],
            motivos_leitura: [],
            aquisicoes: ["Adquirido", "Desejo"],
            meses: [],
            anos: [],
            status: ["Lido", "Lendo", "Aguardando", "Abandonado", "Wishlist"],
          }).catch(() => {});
        }
      })
      .catch(() => {});

    return onSnapshot(
      settingsRef,
      (snap) => {
        const data = (snap.exists() ? snap.data() : {}) as DropdownLists;
        const mergedGenres = [
          ...new Set([...STANDARD_LITERARY_GENRES, ...(data.generos_literarios || [])]),
        ].filter(Boolean);
        const mergedStatus = [
          ...new Set([
            ...(data.status?.length ? data.status : ["Lido", "Lendo", "Aguardando", "Wishlist"]),
            "Abandonado",
          ]),
        ].filter(Boolean);
        setDropdownLists({
          ...data,
          generos_literarios: mergedGenres,
          status: mergedStatus,
        });
      },
      () => {}
    );
  }, []);

  useEffect(() => {
    const trailRef = doc(db, "settings", "reading_trail");
    return onSnapshot(
      trailRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as ReadingTrailConfig;
        if (data && Array.isArray(data.profiles) && data.profiles.length > 0) {
          setReadingTrailConfig(data);
          try {
            localStorage.setItem(TRAIL_LOCAL_STORAGE_KEY, JSON.stringify(data));
          } catch {
            // ignore storage quota
          }
        }
      },
      () => {}
    );
  }, []);

  const saveReadingTrailConfig = useCallback(async (next: ReadingTrailConfig) => {
    // Strip any undefined values recursively before writing to Firestore (setDoc rejects undefined)
    const payload = JSON.parse(
      JSON.stringify({
        ...next,
        updatedAt: new Date().toISOString(),
      })
    ) as ReadingTrailConfig;
    setReadingTrailConfig(payload);
    try {
      localStorage.setItem(TRAIL_LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota
    }
    if (auth.currentUser) {
      await setDoc(doc(db, "settings", "reading_trail"), payload);
    }
  }, []);

  const saveDropdownOption = useCallback(
    async (category: string, value: string) => {
      const clean = value.trim();
      if (!clean) return;
      const current = dropdownLists[category] || [];
      if (current.includes(clean)) return;
      const next = [...current, clean];
      try {
        await updateDoc(doc(db, "settings", "dropdown_lists"), { [category]: next });
      } catch {
        // Ignore if not signed in
      }
    },
    [dropdownLists]
  );

  const updateDropdownCategory = useCallback(async (category: string, values: string[]) => {
    await updateDoc(doc(db, "settings", "dropdown_lists"), { [category]: values });
  }, []);

  const saveBookRecord = useCallback(
    async (payload: Record<string, unknown>, editingId: string | null) => {
      if (editingId) {
        await updateDoc(doc(db, "books", editingId), payload);
      } else {
        await addDoc(collection(db, "books"), {
          ...payload,
          addedAt: serverTimestamp(),
        });
      }
    },
    []
  );

  const updateBookFields = useCallback(async (bookId: string, patch: Record<string, unknown>) => {
    await updateDoc(doc(db, "books", bookId), patch);
  }, []);

  const mergeBookFields = useCallback(async (bookId: string, patch: Record<string, unknown>) => {
    await setDoc(doc(db, "books", bookId), patch, { merge: true });
  }, []);

  const deleteBookRecord = useCallback(async (bookId: string) => {
    await deleteDoc(doc(db, "books", bookId));
  }, []);

  return {
    user,
    books,
    loading,
    dropdownLists,
    readingTrailConfig,
    saveReadingTrailConfig,
    saveDropdownOption,
    updateDropdownCategory,
    saveBookRecord,
    updateBookFields,
    mergeBookFields,
    deleteBookRecord,
  };
}
