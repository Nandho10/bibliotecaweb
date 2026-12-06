import type { Book } from "../types/book";

export interface Top100PriorityItem {
  prioridade: number;
  titulo: string;
  autor: string;
  aliases?: string[];
  authorKeywords?: string[];
  excludeTitleTokens?: string[];
  fixAuthorIf?: string;
  newBookMeta?: {
    pais: string;
    genre: string;
    genero_autor: string;
  };
}

export function normalizePriorityText(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Lista canônica das 100 prioridades de compra (#1 a #100)
 * Fonte: "100 livros prioritários.xlsx"
 */
export const TOP_100_PRIORITIES: Top100PriorityItem[] = [
  {
    "prioridade": 1,
    "titulo": "Ilíada",
    "autor": "Homero"
  },
  {
    "prioridade": 2,
    "titulo": "Odisseia",
    "autor": "Homero"
  },
  {
    "prioridade": 3,
    "titulo": "A Divina Comédia",
    "autor": "Dante Alighieri",
    "aliases": [
      "A DIVINA COMEDIA - Os três livros",
      "A Divina Comédia",
      "Divina Comédia"
    ],
    "authorKeywords": [
      "dante"
    ]
  },
  {
    "prioridade": 4,
    "titulo": "Dom Quixote",
    "autor": "Miguel de Cervantes"
  },
  {
    "prioridade": 5,
    "titulo": "Hamlet",
    "autor": "William Shakespeare"
  },
  {
    "prioridade": 6,
    "titulo": "Os Lusíadas",
    "autor": "Luís de Camões"
  },
  {
    "prioridade": 7,
    "titulo": "As Mil e Uma Noites",
    "autor": "Anônimo",
    "aliases": [
      "Livro Das Mil E Uma Noites - Vol 1",
      "Livro das Mil e Uma Noites, vol. 1",
      "O Livro das Mil e Uma Noites - Vol 1"
    ],
    "excludeTitleTokens": [
      "vol2",
      "vol3",
      "vol4",
      "volume2",
      "volume3",
      "volume4"
    ]
  },
  {
    "prioridade": 8,
    "titulo": "O Príncipe",
    "autor": "Nicolau Maquiavel",
    "authorKeywords": [
      "maquiavel"
    ],
    "excludeTitleTokens": [
      "pequeno"
    ]
  },
  {
    "prioridade": 9,
    "titulo": "Orgulho e Preconceito",
    "autor": "Jane Austen"
  },
  {
    "prioridade": 10,
    "titulo": "Crime e Castigo",
    "autor": "Fiódor Dostoiévski"
  },
  {
    "prioridade": 11,
    "titulo": "Os Irmãos Karamázov",
    "autor": "Fiódor Dostoiévski"
  },
  {
    "prioridade": 12,
    "titulo": "Guerra e Paz",
    "autor": "Liev Tolstói"
  },
  {
    "prioridade": 13,
    "titulo": "Anna Kariênina",
    "autor": "Liev Tolstói"
  },
  {
    "prioridade": 14,
    "titulo": "Madame Bovary",
    "autor": "Gustave Flaubert"
  },
  {
    "prioridade": 15,
    "titulo": "Moby Dick",
    "autor": "Herman Melville"
  },
  {
    "prioridade": 16,
    "titulo": "Os Miseráveis",
    "autor": "Victor Hugo"
  },
  {
    "prioridade": 17,
    "titulo": "O Conde de Monte Cristo",
    "autor": "Alexandre Dumas",
    "aliases": [
      "O conde de Monte Cristo: Edição comentada e ilustrada"
    ],
    "authorKeywords": [
      "dumas"
    ]
  },
  {
    "prioridade": 18,
    "titulo": "O Morro dos Ventos Uivantes",
    "autor": "Emily Brontë"
  },
  {
    "prioridade": 19,
    "titulo": "Jane Eyre",
    "autor": "Charlotte Brontë"
  },
  {
    "prioridade": 20,
    "titulo": "Grandes Esperanças",
    "autor": "Charles Dickens"
  },
  {
    "prioridade": 21,
    "titulo": "Frankenstein",
    "autor": "Mary Shelley",
    "aliases": [
      "Frankenstein: ou o Prometeu Moderno"
    ],
    "authorKeywords": [
      "shelley"
    ]
  },
  {
    "prioridade": 22,
    "titulo": "O Retrato de Dorian Gray",
    "autor": "Oscar Wilde"
  },
  {
    "prioridade": 23,
    "titulo": "Drácula",
    "autor": "Bram Stoker"
  },
  {
    "prioridade": 24,
    "titulo": "Alice no País das Maravilhas",
    "autor": "Lewis Carroll",
    "aliases": [
      "Alice no País das Maravilhas (Classic Edition)"
    ],
    "authorKeywords": [
      "carroll"
    ],
    "excludeTitleTokens": [
      "espelho"
    ]
  },
  {
    "prioridade": 25,
    "titulo": "Memórias Póstumas de Brás Cubas",
    "autor": "Machado de Assis"
  },
  {
    "prioridade": 26,
    "titulo": "Dom Casmurro",
    "autor": "Machado de Assis"
  },
  {
    "prioridade": 27,
    "titulo": "Grande Sertão: Veredas",
    "autor": "João Guimarães Rosa"
  },
  {
    "prioridade": 28,
    "titulo": "Vidas Secas",
    "autor": "Graciliano Ramos"
  },
  {
    "prioridade": 29,
    "titulo": "Capitães da Areia",
    "autor": "Jorge Amado"
  },
  {
    "prioridade": 30,
    "titulo": "A Hora da Estrela",
    "autor": "Clarice Lispector",
    "aliases": [
      "A hora da estrela: Edição comemorativa"
    ],
    "authorKeywords": [
      "lispector"
    ]
  },
  {
    "prioridade": 31,
    "titulo": "Os Maias",
    "autor": "Eça de Queirós"
  },
  {
    "prioridade": 32,
    "titulo": "Ensaio sobre a Cegueira",
    "autor": "José Saramago"
  },
  {
    "prioridade": 33,
    "titulo": "O Processo",
    "autor": "Franz Kafka"
  },
  {
    "prioridade": 34,
    "titulo": "A Metamorfose",
    "autor": "Franz Kafka",
    "authorKeywords": [
      "kafka"
    ]
  },
  {
    "prioridade": 35,
    "titulo": "1984",
    "autor": "George Orwell"
  },
  {
    "prioridade": 36,
    "titulo": "Admirável Mundo Novo",
    "autor": "Aldous Huxley"
  },
  {
    "prioridade": 37,
    "titulo": "O Grande Gatsby",
    "autor": "F. Scott Fitzgerald"
  },
  {
    "prioridade": 38,
    "titulo": "O Estrangeiro",
    "autor": "Albert Camus"
  },
  {
    "prioridade": 39,
    "titulo": "O Velho e o Mar",
    "autor": "Ernest Hemingway",
    "aliases": [
      "O velho e o mar (edição B2W)"
    ],
    "authorKeywords": [
      "hemingway"
    ]
  },
  {
    "prioridade": 40,
    "titulo": "Cem Anos de Solidão",
    "autor": "Gabriel García Márquez"
  },
  {
    "prioridade": 41,
    "titulo": "O Senhor dos Anéis",
    "autor": "J. R. R. Tolkien",
    "aliases": [
      "A Sociedade do Anel"
    ],
    "authorKeywords": [
      "tolkien"
    ]
  },
  {
    "prioridade": 42,
    "titulo": "O Pequeno Príncipe",
    "autor": "Antoine de Saint-Exupéry",
    "aliases": [
      "O Pequeno Príncipe – Edição de luxo com capa dura almofadada e aquarelas originais do autor"
    ],
    "authorKeywords": [
      "exupery",
      "saint"
    ]
  },
  {
    "prioridade": 43,
    "titulo": "O Apanhador no Campo de Centeio",
    "autor": "J. D. Salinger"
  },
  {
    "prioridade": 44,
    "titulo": "O Sol é para Todos",
    "autor": "Harper Lee"
  },
  {
    "prioridade": 45,
    "titulo": "Amada (Beloved)",
    "autor": "Toni Morrison",
    "aliases": [
      "Amada",
      "Beloved"
    ],
    "authorKeywords": [
      "morrison"
    ]
  },
  {
    "prioridade": 46,
    "titulo": "O Nome da Rosa",
    "autor": "Umberto Eco"
  },
  {
    "prioridade": 47,
    "titulo": "O Conto da Aia",
    "autor": "Margaret Atwood"
  },
  {
    "prioridade": 48,
    "titulo": "O Diário de Anne Frank",
    "autor": "Anne Frank"
  },
  {
    "prioridade": 49,
    "titulo": "A República",
    "autor": "Platão"
  },
  {
    "prioridade": 50,
    "titulo": "Ética a Nicômaco",
    "autor": "Aristóteles"
  },
  {
    "prioridade": 51,
    "titulo": "Édipo Rei",
    "autor": "Sófocles",
    "aliases": [
      "Trilogia Tebana (Édipo Rei, Édipo em Colono, Antígona)",
      "Trilogia Tebana"
    ],
    "authorKeywords": [
      "sofocles"
    ]
  },
  {
    "prioridade": 52,
    "titulo": "Meditações",
    "autor": "Marco Aurélio"
  },
  {
    "prioridade": 53,
    "titulo": "A Arte da Guerra",
    "autor": "Sun Tzu"
  },
  {
    "prioridade": 54,
    "titulo": "Decamerão (Decameron)",
    "autor": "Giovanni Boccaccio",
    "aliases": [
      "Decamerão",
      "Decameron"
    ],
    "authorKeywords": [
      "boccaccio"
    ]
  },
  {
    "prioridade": 55,
    "titulo": "Ensaios",
    "autor": "Michel de Montaigne",
    "aliases": [
      "Os Ensaios"
    ],
    "authorKeywords": [
      "montaigne"
    ]
  },
  {
    "prioridade": 56,
    "titulo": "Paraíso Perdido",
    "autor": "John Milton",
    "authorKeywords": [
      "milton"
    ]
  },
  {
    "prioridade": 57,
    "titulo": "Robinson Crusoé",
    "autor": "Daniel Defoe"
  },
  {
    "prioridade": 58,
    "titulo": "As Viagens de Gulliver",
    "autor": "Jonathan Swift"
  },
  {
    "prioridade": 59,
    "titulo": "Fausto",
    "autor": "Johann Wolfgang von Goethe"
  },
  {
    "prioridade": 60,
    "titulo": "O Vermelho e o Negro",
    "autor": "Stendhal"
  },
  {
    "prioridade": 61,
    "titulo": "Os Três Mosqueteiros",
    "autor": "Alexandre Dumas"
  },
  {
    "prioridade": 62,
    "titulo": "A Letra Escarlate",
    "autor": "Nathaniel Hawthorne"
  },
  {
    "prioridade": 63,
    "titulo": "Folhas de Relva",
    "autor": "Walt Whitman"
  },
  {
    "prioridade": 64,
    "titulo": "A Origem das Espécies",
    "autor": "Charles Darwin"
  },
  {
    "prioridade": 65,
    "titulo": "O Cortiço",
    "autor": "Aluísio Azevedo"
  },
  {
    "prioridade": 66,
    "titulo": "Macunaíma",
    "autor": "Mário de Andrade"
  },
  {
    "prioridade": 67,
    "titulo": "Livro do Desassossego",
    "autor": "Fernando Pessoa"
  },
  {
    "prioridade": 68,
    "titulo": "Coração das Trevas",
    "autor": "Joseph Conrad"
  },
  {
    "prioridade": 69,
    "titulo": "Em Busca do Tempo Perdido",
    "autor": "Marcel Proust",
    "aliases": [
      "No Caminho de Swann"
    ],
    "authorKeywords": [
      "proust"
    ]
  },
  {
    "prioridade": 70,
    "titulo": "Ulisses",
    "autor": "James Joyce"
  },
  {
    "prioridade": 71,
    "titulo": "A Montanha Mágica",
    "autor": "Thomas Mann"
  },
  {
    "prioridade": 72,
    "titulo": "Mrs. Dalloway",
    "autor": "Virginia Woolf"
  },
  {
    "prioridade": 73,
    "titulo": "O Lobo da Estepe",
    "autor": "Hermann Hesse"
  },
  {
    "prioridade": 74,
    "titulo": "As Vinhas da Ira",
    "autor": "John Steinbeck"
  },
  {
    "prioridade": 75,
    "titulo": "Ficções",
    "autor": "Jorge Luis Borges"
  },
  {
    "prioridade": 76,
    "titulo": "A Revolução dos Bichos",
    "autor": "George Orwell",
    "aliases": [
      "A revolução dos bichos: Um conto de fadas"
    ],
    "authorKeywords": [
      "orwell"
    ]
  },
  {
    "prioridade": 77,
    "titulo": "Fahrenheit 451",
    "autor": "Ray Bradbury"
  },
  {
    "prioridade": 78,
    "titulo": "Lolita",
    "autor": "Vladimir Nabokov"
  },
  {
    "prioridade": 79,
    "titulo": "Pedro Páramo",
    "autor": "Juan Rulfo"
  },
  {
    "prioridade": 80,
    "titulo": "Laranja Mecânica",
    "autor": "Anthony Burgess",
    "authorKeywords": [
      "burgess"
    ],
    "newBookMeta": {
      "pais": "Reino Unido",
      "genre": "Literatura de Ficção Científica",
      "genero_autor": "Masculino"
    }
  },
  {
    "prioridade": 81,
    "titulo": "O Mestre e Margarida",
    "autor": "Mikhail Bulgákov"
  },
  {
    "prioridade": 82,
    "titulo": "A Cor Púrpura",
    "autor": "Alice Walker",
    "authorKeywords": [
      "walker"
    ],
    "newBookMeta": {
      "pais": "Estados Unidos",
      "genre": "Romance",
      "genero_autor": "Feminino"
    }
  },
  {
    "prioridade": 83,
    "titulo": "A Insustentável Leveza do Ser",
    "autor": "Milan Kundera"
  },
  {
    "prioridade": 84,
    "titulo": "Em Busca de Sentido",
    "autor": "Viktor Frankl",
    "aliases": [
      "EM BUSCA DE SENTIDO: UM PSICOLOGO NO CAMPO DE CONCENTRACAO"
    ],
    "authorKeywords": [
      "frankl"
    ]
  },
  {
    "prioridade": 85,
    "titulo": "Bíblia",
    "autor": "Vários autores",
    "aliases": [
      "Bíblia Sagrada"
    ]
  },
  {
    "prioridade": 86,
    "titulo": "A Epopeia de Gilgamesh",
    "autor": "Anônimo",
    "aliases": [
      "Epopeia de Gilgámesh",
      "Epopeia de Gilgamesh"
    ]
  },
  {
    "prioridade": 87,
    "titulo": "Eneida",
    "autor": "Virgílio"
  },
  {
    "prioridade": 88,
    "titulo": "As Metamorfoses",
    "autor": "Ovídio",
    "aliases": [
      "Metamorfoses"
    ],
    "authorKeywords": [
      "ovidio"
    ]
  },
  {
    "prioridade": 89,
    "titulo": "O Banquete",
    "autor": "Platão"
  },
  {
    "prioridade": 90,
    "titulo": "Medeia",
    "autor": "Eurípides"
  },
  {
    "prioridade": 91,
    "titulo": "Os Contos de Cantuária",
    "autor": "Geoffrey Chaucer"
  },
  {
    "prioridade": 92,
    "titulo": "Discurso do Método",
    "autor": "René Descartes"
  },
  {
    "prioridade": 93,
    "titulo": "O Contrato Social",
    "autor": "Jean-Jacques Rousseau",
    "aliases": [
      "Jacques Rousseau — Do Contrato Social",
      "Do Contrato Social"
    ],
    "fixAuthorIf": "Jean"
  },
  {
    "prioridade": 94,
    "titulo": "Cândido, ou O Otimismo",
    "autor": "Voltaire",
    "aliases": [
      "Cândido"
    ],
    "authorKeywords": [
      "voltaire"
    ],
    "newBookMeta": {
      "pais": "França",
      "genre": "Romance",
      "genero_autor": "Masculino"
    }
  },
  {
    "prioridade": 95,
    "titulo": "O Pai Goriot",
    "autor": "Honoré de Balzac",
    "aliases": [
      "Pai Goriot"
    ],
    "authorKeywords": [
      "balzac"
    ]
  },
  {
    "prioridade": 96,
    "titulo": "As Flores do Mal",
    "autor": "Charles Baudelaire"
  },
  {
    "prioridade": 97,
    "titulo": "Histórias Extraordinárias",
    "autor": "Edgar Allan Poe",
    "aliases": [
      "Contos de Imaginação e Mistério (edição Darkside ou Zahar)",
      "Contos de Imaginação e Mistério"
    ],
    "authorKeywords": [
      "poe"
    ]
  },
  {
    "prioridade": 98,
    "titulo": "Almas Mortas",
    "autor": "Nikolai Gógol"
  },
  {
    "prioridade": 99,
    "titulo": "O Capital",
    "autor": "Karl Marx",
    "authorKeywords": [
      "marx"
    ],
    "newBookMeta": {
      "pais": "Alemanha",
      "genre": "Acadêmico & Ciências Humanas",
      "genero_autor": "Masculino"
    }
  },
  {
    "prioridade": 100,
    "titulo": "Os Sertões",
    "autor": "Euclides da Cunha"
  }
];

function matchesAuthorGuard(item: Top100PriorityItem, normAuthor: string): boolean {
  if (!item.authorKeywords || item.authorKeywords.length === 0) return true;
  if (!normAuthor) return true;
  return item.authorKeywords.some((kw) => normAuthor.includes(normalizePriorityText(kw)));
}

function hasExcludedToken(item: Top100PriorityItem, normTitle: string): boolean {
  if (!item.excludeTitleTokens || item.excludeTitleTokens.length === 0) return false;
  return item.excludeTitleTokens.some((tok) => normTitle.includes(normalizePriorityText(tok)));
}

function titlePrefixMatch(rawTitle: string, candidateTitle: string): boolean {
  const normBook = normalizePriorityText(rawTitle);
  const normCand = normalizePriorityText(candidateTitle);
  if (!normBook || !normCand || normCand.length < 6) return false;
  if (!normBook.startsWith(normCand)) return false;
  // Require a clear delimiter after the base title (subtitle, edition note, parenthetical, dash)
  const stripped = rawTitle
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  const baseStripped = candidateTitle
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  if (!stripped.startsWith(baseStripped)) return false;
  const nextChar = stripped.slice(baseStripped.length).trimStart().charAt(0);
  return nextChar === "" || [":", "(", "-", "–", "—", ",", "."].includes(nextChar);
}

/**
 * Pontua a correspondência entre um livro e um item do Top 100 (0 = sem match).
 * Prioriza correspondência exata de título + autor, depois aliases oficiais e por fim subtítulos.
 */
export function scoreBookMatchToTop100(
  book: { title?: string; authors?: string },
  item: Top100PriorityItem
): number {
  const rawTitle = String(book.title || "").trim();
  if (!rawTitle) return 0;
  const normT = normalizePriorityText(rawTitle);
  const normA = normalizePriorityText(book.authors || "");

  if (hasExcludedToken(item, normT)) return 0;
  if (!matchesAuthorGuard(item, normA)) return 0;

  const normItemT = normalizePriorityText(item.titulo);
  const aliases = item.aliases || [];

  // 1. Exact normalized match on canonical title
  if (normT === normItemT) return 100;

  // 2. Exact normalized match on explicit alias
  for (const alias of aliases) {
    if (normT === normalizePriorityText(alias)) return 90;
  }

  // 3. Prefix match with subtitle/edition delimiter (e.g., "Frankenstein: ou o Prometeu Moderno")
  if (titlePrefixMatch(rawTitle, item.titulo)) return 75;
  for (const alias of aliases) {
    if (titlePrefixMatch(rawTitle, alias)) return 70;
  }

  return 0;
}

/**
 * Encontra o item canônico do Top 100 correspondente a um livro (ou null).
 */
export function matchBookToTop100Item(book: {
  title?: string;
  authors?: string;
}): Top100PriorityItem | null {
  let best: Top100PriorityItem | null = null;
  let bestScore = 0;

  for (const item of TOP_100_PRIORITIES) {
    const score = scoreBookMatchToTop100(book, item);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

export interface PriorityUpdateEntry {
  item: Top100PriorityItem;
  book: Book;
  oldPriority: number | null;
  newPriority: number;
  fixAuthorTo?: string;
}

export interface PriorityClearEntry {
  book: Book;
  oldPriority: number | null;
}

export interface PrioritySyncPlan {
  toCreate: Top100PriorityItem[];
  toUpdate: PriorityUpdateEntry[];
  alreadySynced: Array<{ item: Top100PriorityItem; book: Book }>;
  toClear: PriorityClearEntry[];
  claimedBookIds: Set<string>;
  totalOps: number;
  audit: {
    targetCount: number;
    uniquePrioritiesAfterSync: number;
    duplicatePrioritiesAfterSync: number;
  };
}

function getStoredRawPriority(book: Book): number | null {
  const top = book.heranca_prioridade_personalizada;
  if (top !== undefined && top !== null && String(top).trim() !== "") {
    const n = parseInt(String(top).trim(), 10);
    if (!Number.isNaN(n) && n > 0) return n;
  }
  const raw = book.raw_data || {};
  for (const key of [
    "Prioridade na Fila de Compra",
    "Prioridade Personalizada",
    "heranca_prioridade_personalizada",
  ]) {
    const val = raw[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      const n = parseInt(String(val).trim(), 10);
      if (!Number.isNaN(n) && n > 0) return n;
    }
  }
  return null;
}

function hasAnyStoredPriorityField(book: Book): boolean {
  const top = book.heranca_prioridade_personalizada;
  if (top !== undefined && top !== null && String(top).trim() !== "") return true;
  const raw = book.raw_data || {};
  for (const key of [
    "Prioridade na Fila de Compra",
    "Prioridade Personalizada",
    "heranca_prioridade_personalizada",
  ]) {
    const val = raw[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") return true;
  }
  return false;
}

/**
 * Calcula o plano determinístico de sincronização em lote das 100 prioridades,
 * garantindo 1 livro único por prioridade (#1..#100), zero duplicidade de títulos
 * e limpeza de prioridades antigas fora do Top 100.
 */
export function computePrioritySyncPlan(allBooks: Book[]): PrioritySyncPlan {
  const claimedBookIds = new Set<string>();
  const toCreate: Top100PriorityItem[] = [];
  const toUpdate: PriorityUpdateEntry[] = [];
  const alreadySynced: Array<{ item: Top100PriorityItem; book: Book }> = [];

  for (const item of TOP_100_PRIORITIES) {
    let bestBook: Book | null = null;
    let bestScore = 0;

    for (const b of allBooks) {
      if (claimedBookIds.has(b.id)) continue;
      const sc = scoreBookMatchToTop100(b, item);
      if (sc > bestScore) {
        bestScore = sc;
        bestBook = b;
      }
    }

    if (!bestBook) {
      toCreate.push(item);
      continue;
    }

    claimedBookIds.add(bestBook.id);
    const oldPriority = getStoredRawPriority(bestBook);
    const rawFila = bestBook.raw_data?.["Prioridade na Fila de Compra"];
    const rawFilaMatches =
      rawFila !== undefined &&
      rawFila !== null &&
      parseInt(String(rawFila).trim(), 10) === item.prioridade;
    const topMatches =
      bestBook.heranca_prioridade_personalizada !== undefined &&
      bestBook.heranca_prioridade_personalizada !== null &&
      parseInt(String(bestBook.heranca_prioridade_personalizada).trim(), 10) === item.prioridade;

    const needsAuthorFix = Boolean(
      item.fixAuthorIf && bestBook.authors.trim().toLowerCase() === item.fixAuthorIf.toLowerCase()
    );

    if (topMatches && rawFilaMatches && !needsAuthorFix) {
      alreadySynced.push({ item, book: bestBook });
    } else {
      toUpdate.push({
        item,
        book: bestBook,
        oldPriority,
        newPriority: item.prioridade,
        fixAuthorTo: needsAuthorFix ? item.autor : undefined,
      });
    }
  }

  const toClear: PriorityClearEntry[] = [];
  for (const b of allBooks) {
    if (claimedBookIds.has(b.id)) continue;
    if (hasAnyStoredPriorityField(b)) {
      toClear.push({
        book: b,
        oldPriority: getStoredRawPriority(b),
      });
    }
  }

  // Sort toClear by old priority ascending for clean preview
  toClear.sort((a, b) => (a.oldPriority ?? 9999) - (b.oldPriority ?? 9999));

  const seenPrios = new Set<number>();
  TOP_100_PRIORITIES.forEach((it) => seenPrios.add(it.prioridade));

  return {
    toCreate,
    toUpdate,
    alreadySynced,
    toClear,
    claimedBookIds,
    totalOps: toCreate.length + toUpdate.length + toClear.length,
    audit: {
      targetCount: TOP_100_PRIORITIES.length,
      uniquePrioritiesAfterSync: seenPrios.size,
      duplicatePrioritiesAfterSync: TOP_100_PRIORITIES.length - seenPrios.size,
    },
  };
}
