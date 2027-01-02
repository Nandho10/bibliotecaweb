export interface ReadingSession {
  date: string;
  page_reached: number;
  pages_read: number;
  notes?: string;
  timestamp?: string;
}

export interface HerancaDicaInfo {
  prioridade: number | null;
  titulo: string;
  autor: string;
  grupo: string;
  dica: string;
  editoras_sugeridas: string[];
  candidato_luxo: boolean;
  ja_possui_ou_verificar: boolean;
  integral: boolean;
  is_custom?: boolean;
  default_dica?: string;
  default_prioridade?: number | null;
  default_editoras?: string;
}

export interface Book {
  id: string;
  title: string;
  isbn: string;
  authors: string;
  tradutor: string;
  pais: string;
  ano_pub: string;
  selo: string;
  grupo: string;
  publisher?: string;
  colecao: string;
  genre: string;
  formato: string;
  status: string;
  pages: string;
  genero_autor: string;
  indicacao: string;
  porque_li: string;
  como_adquiri: string;
  mes_leitura: string;
  ano_leitura: string;
  releitura: string;
  melhores: string;
  nota: string;
  synopsis: string;
  aquisicao: string;
  preco: number | string;
  ano_compra: number | string;
  paginas_lidas: number;
  reading_sessions: ReadingSession[];
  cover_url: string;
  heranca_fase: string;
  heranca_ano: string;
  heranca_papel: string;
  heranca_ordem: number | string;
  heranca_motivo: string;
  heranca_capadura: boolean;
  heranca_costurado: boolean;
  heranca_papelalcalino: boolean;
  heranca_traducao: boolean;
  heranca_dica_personalizada: string;
  heranca_prioridade_personalizada: number | string;
  heranca_editoras_personalizadas: string | string[];
  heranca_dica_info: HerancaDicaInfo | null;
  heranca_prioridade_compra: number | null;
  // Trilha de Leitura (4-step difficulty & progression fields)
  trilha_linguagem: number | null; // 0..4
  trilha_estrutura: number | null; // 0..3
  trilha_densidade: number | null; // 0..3
  trilha_nivel_manual: number | null; // 1..6 (overrides calculated level)
  trilha_alertas: string[]; // maturity warnings (e.g., violência, sexo, suicídio)
  trilha_serie: string;
  trilha_serie_ordem: number | null;
  trilha_categoria: TrailCategory;
  trilha_porque_agora: string;
  addedAt: unknown;
  raw_data?: Record<string, unknown>;
}

export type TrailCategory = "trilha" | "infantil" | "consulta";
export type StageBookRole = "respiro" | "atual" | "desafio" | "curado";
export type ProfileBookStatus = "pendente" | "lendo" | "lido" | "abandonado";

export interface TrailStageBook {
  bookId: string;
  role: StageBookRole;
  targetLevel: number;
  reason?: string;
}

export interface TrailStageAdjustment {
  previousLevel: number;
  nextLevel: number;
  direction: "up" | "down" | "same";
  reason: string;
  goodCount: number;
  finishedCount: number;
  abandonedCount: number;
}

export interface TrailStage {
  stageNumber: number;
  readerLevel: number;
  startedAt: string; // YYYY-MM-DD
  completedAt?: string; // YYYY-MM-DD
  source?: "auto" | "planilha" | "manual";
  books: TrailStageBook[];
  levelAdjustment?: TrailStageAdjustment;
}

export interface ReaderProfile {
  id: string;
  name: string;
  isPrimary: boolean;
  nivelAtual: number; // 1..6
  paginasPorDia: number;
  dataInicio: string; // YYYY-MM-DD
  idade: number | null;
  alertMode: "alerta" | "bloquear";
  blockedAlerts: string[];
  onlyOwnedInStage: boolean;
  activeStage: TrailStage | null;
  completedStages: TrailStage[];
  profileBookStates: Record<string, { status: ProfileBookStatus; nota?: string }>;
}

export interface ReadingTrailConfig {
  activeProfileId: string;
  profiles: ReaderProfile[];
  updatedAt?: string;
}

export interface AiDifficultyRatingItem {
  bookId?: string;
  linguagem: number;
  estrutura: number;
  densidade: number;
  alertas: string[];
  serie: string;
  serie_ordem: number | null;
  categoria: TrailCategory;
  porque_agora: string;
}

export interface AiRateDifficultyResponse {
  ok: boolean;
  model?: string;
  ratings?: AiDifficultyRatingItem[];
  error?: string;
  code?: string;
}

export interface DropdownLists {
  autores?: string[];
  tradutores?: string[];
  paises?: string[];
  selos?: string[];
  grupos?: string[];
  colecoes?: string[];
  generos_literarios?: string[];
  formatos?: string[];
  generos_autor?: string[];
  motivos_leitura?: string[];
  aquisicoes?: string[];
  meses?: string[];
  anos?: string[];
  status?: string[];
  como_adquiri?: string[];
  [key: string]: string[] | undefined;
}

export interface SidebarFilterState {
  status: string[];
  aquisicao: string[];
  formatos: string[];
  anos_compra: string[];
  heranca_fases: string[];
  heranca_papeis: string[];
  paises: string[];
  generos: string[];
  selos: string[];
  autores: string[];
}

export type QuickStatusFilter = "all" | "adquirido" | "desejo" | "lendo" | "lido";
export type FormatFilter = "all" | "Brochura" | "Capa Dura" | "E-book";
export type ViewMode = "cards" | "covers" | "table" | "stats" | "trilha" | "heranca";
export type SortOption =
  | "recentes"
  | "antigos"
  | "prioridade_compra"
  | "heranca_ordem"
  | "melhor_nota"
  | "ano_compra"
  | "ano_leitura"
  | "pub_nova"
  | "pub_antiga"
  | "az"
  | "za"
  | "pais"
  | "mais_paginas"
  | "menos_paginas";

export type GroupOption =
  | "none"
  | "pais"
  | "heranca_fase"
  | "heranca_ano"
  | "heranca_papel"
  | "authors"
  | "selo"
  | "colecao"
  | "genre"
  | "formato";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
  action?: ToastAction;
}

export interface AiEnrichResponse {
  ok: boolean;
  model?: string;
  used_search?: boolean;
  fields?: {
    title?: string;
    authors?: string;
    tradutor?: string;
    pais?: string;
    ano_pub?: string;
    selo?: string;
    grupo?: string;
    colecao?: string;
    pages?: number | string;
    genre?: string;
    genero_autor?: string;
    formato?: string;
    synopsis?: string;
  };
  sources?: Array<{ title: string; url: string }>;
  notes?: string;
  error?: string;
  code?: string;
}

export type CoverScanMode = "auto" | "single" | "shelf";

export interface ScannedBookDraft {
  title: string;
  authors: string;
  isbn: string;
  tradutor: string;
  pais: string;
  ano_pub: string;
  selo: string;
  grupo: string;
  colecao: string;
  pages: string;
  genre: string;
  genero_autor: string;
  formato: string;
  synopsis: string;
  confidence: "alta" | "media" | "baixa";
  visual_notes: string;
  official_cover_url: string;
  captured_cover_url: string;
  cover_choice: "official" | "captured";
  cover_url: string;
  /** Optional existing book ID when user confirmed updating a duplicate/wishlist record */
  merge_target_id?: string | null;
}

export interface CoverScanResponse {
  ok: boolean;
  model?: string;
  detected_mode?: "single" | "shelf";
  scene_summary?: string;
  books?: Array<{
    title?: string;
    authors?: string;
    isbn?: string;
    tradutor?: string;
    pais?: string;
    ano_pub?: string;
    selo?: string;
    grupo?: string;
    colecao?: string;
    pages?: number | string;
    genre?: string;
    genero_autor?: string;
    formato?: string;
    synopsis?: string;
    confidence?: "alta" | "media" | "baixa";
    visual_notes?: string;
  }>;
  error?: string;
  code?: string;
}
