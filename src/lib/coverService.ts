import { doc, updateDoc } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, db, storage } from "./firebase";
import type { Book } from "../types/book";

const coverCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

// Rate-limit protection: limit concurrent Google Books fetches + circuit-breaker on HTTP 429
const MAX_CONCURRENT_FETCHES = 2;
const MIN_REQUEST_SPACING_MS = 180;
const RATE_LIMIT_COOLDOWN_MS = 60_000;

let activeFetches = 0;
let lastFetchStartedAt = 0;
let rateLimitedUntil = 0;
const fetchQueue: Array<() => void> = [];

function enqueueSlot(): Promise<void> {
  if (activeFetches < MAX_CONCURRENT_FETCHES) {
    activeFetches++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    fetchQueue.push(() => {
      activeFetches++;
      resolve();
    });
  });
}

function releaseSlot() {
  activeFetches = Math.max(0, activeFetches - 1);
  const next = fetchQueue.shift();
  if (next) next();
}

export function getCachedCover(bookId: string): string | undefined {
  return coverCache.get(bookId);
}

export function setCachedCover(bookId: string, url: string) {
  coverCache.set(bookId, url);
}

export async function fetchCoverForBook(
  book: Pick<Book, "id" | "cover_url" | "isbn" | "title" | "authors">
): Promise<string> {
  if (book.cover_url) return book.cover_url;
  const cached = coverCache.get(book.id);
  if (cached) return cached;

  // Circuit breaker open after a 429 — use Folio Classics fallback immediately without network noise
  if (Date.now() < rateLimitedUntil) {
    return "fallback";
  }

  const existing = inFlight.get(book.id);
  if (existing) return existing;

  const promise = (async () => {
    await enqueueSlot();
    try {
      if (Date.now() < rateLimitedUntil) {
        return "fallback";
      }

      const elapsed = Date.now() - lastFetchStartedAt;
      if (elapsed < MIN_REQUEST_SPACING_MS) {
        await new Promise((r) => setTimeout(r, MIN_REQUEST_SPACING_MS - elapsed));
      }
      if (Date.now() < rateLimitedUntil) {
        return "fallback";
      }
      lastFetchStartedAt = Date.now();

      const cleanIsbn = (book.isbn || "").replace(/\D/g, "");
      const query = cleanIsbn
        ? `isbn:${cleanIsbn}`
        : `intitle:${encodeURIComponent(book.title)}+inauthor:${encodeURIComponent((book.authors || "").split(",")[0] || "")}`;

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(
          `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=1`,
          { signal: controller.signal }
        );
        if (res.status === 429 || res.status === 403) {
          rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          return "fallback";
        }
        if (res.ok) {
          const data = await res.json();
          const links = data?.items?.[0]?.volumeInfo?.imageLinks;
          const imgRaw: string | undefined = links?.thumbnail || links?.smallThumbnail;
          if (imgRaw) {
            const img = imgRaw.replace("http:", "https:");
            coverCache.set(book.id, img);
            if (book.id && auth.currentUser) {
              updateDoc(doc(db, "books", book.id), { cover_url: img }).catch(() => {});
            }
            return img;
          }
        }
      } catch {
        // Fallback gracefully to Folio Classics cover
      } finally {
        window.clearTimeout(timeoutId);
      }

      coverCache.set(book.id, "fallback");
      return "fallback";
    } finally {
      releaseSlot();
    }
  })();

  inFlight.set(book.id, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(book.id);
  }
}

export function resizeAndCompressImage(
  file: File,
  maxWidth = 600,
  maxHeight = 900,
  quality = 0.82
): Promise<{ blob: Blob | null; dataUrl: string; width: number; height: number; size: number }> {
  return new Promise((resolve, reject) => {
    const isImage =
      (file.type && file.type.startsWith("image/")) ||
      /\.(jpe?g|png|webp|gif|bmp|jfif)$/i.test(file.name || "");
    if (!isImage) {
      reject(new Error("Selecione um arquivo de imagem válido (PNG, JPG, JPEG ou WebP)."));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Não foi possível inicializar o processador de imagem."));
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (canvas.toBlob) {
          canvas.toBlob(
            (blob) => {
              resolve({ blob, dataUrl, width, height, size: blob ? blob.size : dataUrl.length });
            },
            "image/jpeg",
            quality
          );
        } else {
          resolve({ blob: null, dataUrl, width, height, size: dataUrl.length });
        }
      };
      img.onerror = () => reject(new Error("Falha ao decodificar a imagem selecionada."));
      img.src = String(e.target?.result || "");
    };
    reader.onerror = () => reject(new Error("Erro ao ler o arquivo local."));
    reader.readAsDataURL(file);
  });
}

export async function uploadCoverImage(
  file: File,
  bookId: string | null = null
): Promise<{ url: string; method: "storage" | "base64"; sizeKb: number }> {
  const processed = await resizeAndCompressImage(file, 600, 900, 0.82);

  if (auth.currentUser && processed.blob) {
    try {
      const cleanId = (bookId || `novo_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, "");
      const storageRef = ref(storage, `covers/${cleanId}_${Date.now()}.jpg`);
      const uploadPromise = uploadBytes(storageRef, processed.blob, { contentType: "image/jpeg" });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Firebase Storage timeout")), 2500)
      );
      const snap = await Promise.race([uploadPromise, timeoutPromise]);
      const downloadUrl = await getDownloadURL(snap.ref);
      return {
        url: downloadUrl,
        method: "storage",
        sizeKb: Math.round(processed.size / 1024),
      };
    } catch {
      // Fallback cleanly to optimized Base64
    }
  }

  return {
    url: processed.dataUrl,
    method: "base64",
    sizeKb: Math.round(processed.dataUrl.length / 1024),
  };
}

export interface OfficialBookLookupResult {
  officialCoverUrl: string;
  isbn: string;
  pages: string;
  ano_pub: string;
  publisher: string;
}

function normalizeGoogleCoverUrl(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/^http:/i, "https:")
    .replace(/&edge=curl/gi, "")
    .trim();
}

function pickBestIsbn(identifiers?: Array<{ type?: string; identifier?: string }>): string {
  if (!Array.isArray(identifiers)) return "";
  const isbn13 = identifiers.find((i) => i.type === "ISBN_13" && i.identifier)?.identifier;
  if (isbn13) return isbn13.replace(/[^0-9X]/gi, "");
  const isbn10 = identifiers.find((i) => i.type === "ISBN_10" && i.identifier)?.identifier;
  if (isbn10) return isbn10.replace(/[^0-9X]/gi, "");
  return "";
}

/**
 * Queries Google Books and OpenLibrary by ISBN or Title + Author to locate a clean
 * official publisher cover and canonical ISBN after visual cover scanning.
 */
export async function lookupOfficialBookMetadata(params: {
  isbn?: string;
  title: string;
  authors?: string;
}): Promise<OfficialBookLookupResult> {
  const empty: OfficialBookLookupResult = {
    officialCoverUrl: "",
    isbn: "",
    pages: "",
    ano_pub: "",
    publisher: "",
  };

  const cleanIsbn = (params.isbn || "").replace(/[^0-9X]/gi, "");
  const title = (params.title || "").trim();
  const firstAuthor = (params.authors || "").split(",")[0]?.trim() || "";
  if (!cleanIsbn && !title) return empty;

  const result: OfficialBookLookupResult = { ...empty, isbn: cleanIsbn };

  // 1. Google Books lookup (skip if rate-limited circuit breaker is open)
  if (Date.now() >= rateLimitedUntil) {
    const query = cleanIsbn
      ? `isbn:${cleanIsbn}`
      : firstAuthor
        ? `intitle:${encodeURIComponent(title)}+inauthor:${encodeURIComponent(firstAuthor)}`
        : `intitle:${encodeURIComponent(title)}`;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=4`,
        { signal: controller.signal }
      );
      if (res.status === 429 || res.status === 403) {
        rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      } else if (res.ok) {
        const data = await res.json();
        const items: Array<{ volumeInfo?: Record<string, unknown> }> = Array.isArray(data?.items)
          ? data.items
          : [];
        // Prefer an entry with both cover and Portuguese/matching metadata
        const best =
          items.find((it) => {
            const v = it.volumeInfo;
            const links = v?.imageLinks as { thumbnail?: string; smallThumbnail?: string } | undefined;
            return Boolean(links?.thumbnail || links?.smallThumbnail);
          }) || items[0];

        if (best?.volumeInfo) {
          const v = best.volumeInfo;
          const links = v.imageLinks as { thumbnail?: string; smallThumbnail?: string } | undefined;
          result.officialCoverUrl = normalizeGoogleCoverUrl(links?.thumbnail || links?.smallThumbnail);
          const foundIsbn = pickBestIsbn(
            v.industryIdentifiers as Array<{ type?: string; identifier?: string }> | undefined
          );
          if (foundIsbn && !result.isbn) result.isbn = foundIsbn;
          if (typeof v.pageCount === "number" && v.pageCount > 0) {
            result.pages = String(v.pageCount);
          }
          if (typeof v.publishedDate === "string") {
            const m = v.publishedDate.match(/\b(1[4-9]\d{2}|20\d{2})\b/);
            if (m) result.ano_pub = m[1];
          }
          if (typeof v.publisher === "string" && v.publisher.trim()) {
            result.publisher = v.publisher.trim();
          }
        }
      }
    } catch {
      // Fall through cleanly to OpenLibrary fallback
    } finally {
      window.clearTimeout(timer);
    }
  }

  // 2. OpenLibrary fallback when official cover or ISBN is still missing
  if (!result.officialCoverUrl || !result.isbn) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const sp = new URLSearchParams();
      if (cleanIsbn) {
        sp.set("isbn", cleanIsbn);
      } else {
        sp.set("title", title);
        if (firstAuthor) sp.set("author", firstAuthor);
      }
      sp.set("limit", "3");
      const res = await fetch(`https://openlibrary.org/search.json?${sp.toString()}`, {
        signal: controller.signal,
      });
      if (res.ok) {
        const data = await res.json();
        const docs: Array<Record<string, unknown>> = Array.isArray(data?.docs) ? data.docs : [];
        const docWithCover = docs.find((d) => typeof d.cover_i === "number") || docs[0];
        if (docWithCover) {
          if (!result.officialCoverUrl && typeof docWithCover.cover_i === "number") {
            result.officialCoverUrl = `https://covers.openlibrary.org/b/id/${docWithCover.cover_i}-L.jpg`;
          }
          if (!result.isbn && Array.isArray(docWithCover.isbn)) {
            const isbns = docWithCover.isbn.map((x) => String(x).replace(/[^0-9X]/gi, ""));
            const isbn13 = isbns.find((x) => x.length === 13);
            const isbn10 = isbns.find((x) => x.length === 10);
            if (isbn13 || isbn10) result.isbn = isbn13 || isbn10 || "";
          }
          if (!result.pages && typeof docWithCover.number_of_pages_median === "number") {
            result.pages = String(docWithCover.number_of_pages_median);
          }
        }
      }
    } catch {
      // Ignore OpenLibrary errors gracefully
    } finally {
      window.clearTimeout(timer);
    }
  }

  return result;
}

/**
 * Uploads an already-compressed JPEG data URL (e.g. captured book photo) to Firebase Storage
 * with automatic fallback to the inline base64 data URL if Storage is unavailable.
 */
export async function uploadCoverDataUrl(
  dataUrl: string,
  bookId: string | null = null
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return dataUrl;
  if (!auth.currentUser) return dataUrl;

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const cleanId = (bookId || `scan_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, "");
    const storageRef = ref(storage, `covers/${cleanId}_${Date.now()}.jpg`);
    const uploadPromise = uploadBytes(storageRef, blob, { contentType: "image/jpeg" });
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Firebase Storage timeout")), 3000)
    );
    const snap = await Promise.race([uploadPromise, timeoutPromise]);
    return await getDownloadURL(snap.ref);
  } catch {
    return dataUrl;
  }
}
