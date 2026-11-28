import { useEffect, useState } from "react";
import { fetchCoverForBook, getCachedCover } from "../../lib/coverService";
import { getFolioTheme } from "../../lib/bookUtils";
import type { Book } from "../../types/book";

interface BookCoverProps {
  book: Pick<Book, "id" | "title" | "authors" | "isbn" | "cover_url">;
  className?: string;
  compact?: boolean;
}

export function BookCover({ book, className = "", compact = false }: BookCoverProps) {
  const [src, setSrc] = useState<string>(() => book.cover_url || getCachedCover(book.id) || "");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (book.cover_url) {
      setSrc(book.cover_url);
      return;
    }
    const cached = getCachedCover(book.id);
    if (cached) {
      setSrc(cached);
      return;
    }
    let active = true;
    fetchCoverForBook(book).then((url) => {
      if (active) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [book.id, book.cover_url, book.isbn, book.title, book.authors]);

  const showFallback = !src || src === "fallback" || failed;
  const themeClass = getFolioTheme(book);

  return (
    <div className={`relative overflow-hidden bg-[var(--bg-subtle)] ${className}`}>
      <div className="book-spine-crease" />
      {showFallback ? (
        <div className={`folio-cover ${themeClass}`}>
          <div className="relative z-[2] flex h-full w-full flex-col items-center justify-between border border-[var(--cov-gold)] bg-black/10 p-2 text-center outline outline-1 -outline-offset-[3px] outline-white/15">
            <span className="text-[11px] leading-none tracking-widest text-[var(--cov-gold)]">❖</span>
            <div className="flex flex-1 items-center justify-center px-0.5 py-1">
              <span
                className={`font-serif-editorial line-clamp-4 font-bold leading-snug text-[#FAF5EB] drop-shadow-sm ${
                  compact ? "text-[11px]" : "text-xs sm:text-[13px]"
                }`}
              >
                {book.title || "Sem Título"}
              </span>
            </div>
            <span className="text-[8px] tracking-widest text-[var(--cov-gold)]/85">✦ ✦ ✦</span>
            <span
              className={`max-w-full truncate pt-0.5 font-semibold uppercase tracking-wider text-[var(--cov-accent)] ${
                compact ? "text-[8px]" : "text-[9.5px]"
              }`}
            >
              {book.authors || "Autor Desconhecido"}
            </span>
          </div>
        </div>
      ) : (
        <img
          src={src}
          alt={book.title}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}
