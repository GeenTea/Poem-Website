import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  page: number;
  total: number;
  limit: number;
  /** Адрес страницы с номером n (остальные фильтры сохраняет вызывающий) */
  hrefFor: (page: number) => string;
};

const linkClass =
  "focus-ring inline-flex items-center gap-1 rounded-full bg-surface-strong px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-[var(--glass-hover)] hover:text-ink";

/** Prev / Next для списков модерации. Одна страница — ничего не рисуем */
export function Pagination({ page, total, limit, hrefFor }: Props) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="mt-6 flex lg:mt-8 items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={linkClass}>
          <ChevronLeft className="size-4" aria-hidden />
          Prev
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm tabular-nums text-ink-muted">
        Page {Math.min(page, pages)} of {pages}
      </span>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} className={linkClass}>
          Next
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
