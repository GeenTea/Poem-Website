export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

const rtf = new Intl.RelativeTimeFormat("en-UK", { numeric: "auto" });
const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

// "3 дня назад", "вчера", "5 минут назад"
export function formatRelativeDate(iso: string) {
  const diffSeconds = (new Date(iso).getTime() - Date.now()) / 1000;
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return rtf.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return "now";
}

// Стихи читают медленнее прозы, поэтому ~150 слов в минуту
export function getReadingMinutes(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 150));
}

const numberFormat = new Intl.NumberFormat("en-UK");
export function formatCount(value: number) {
  return numberFormat.format(value);
}
/**
 * Безопасный адрес для перехода после входа/регистрации (параметр `?next=`).
 * Пропускаем только внутренние пути вида "/poems/123". Всё остальное —
 * "https://evil.com", "//evil.com", "/\evil.com", "/\t/evil.com" — заменяем на fallback,
 * иначе по ссылке с нашего сайта можно увести человека на чужой (open redirect).
 *
 * Проверка строками ненадёжна: браузер сам выкидывает табы/переводы строк и считает "\"
 * за "/", поэтому "/\t/evil.com" превращается в "//evil.com". Поэтому разбираем адрес так же,
 * как браузер (`new URL`), и сверяем origin; управляющие символы и "\" отклоняем сразу.
 */
const SAFE_REDIRECT_BASE = "http://x";
// Управляющие символы (таб, перевод строки, \0 …), DEL и обратный слэш
const UNSAFE_REDIRECT_CHARS = /[\x00-\x1f\x7f\\]/;

export function getSafeRedirect(value: unknown, fallback = "/") {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;

  // Проверяем и как есть, и раскодированным: "%09" / "%5C" тоже не пропускаем
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Битая %-последовательность ("?q=50%") — проверяем только исходную строку
  }
  if (UNSAFE_REDIRECT_CHARS.test(value) || UNSAFE_REDIRECT_CHARS.test(decoded)) return fallback;
  // "/%2F%2Fevil.com" сам по себе безопасен, но если его где-то раскодируют ещё раз — станет "//evil.com"
  if (decoded.startsWith("//")) return fallback;

  let url: URL;
  try {
    url = new URL(value, SAFE_REDIRECT_BASE);
  } catch {
    return fallback;
  }
  // "//evil.com" и "https://evil.com" дадут другой origin
  if (url.origin !== SAFE_REDIRECT_BASE) return fallback;

  // Отдаём уже нормализованный путь, а не исходную строку
  return url.pathname + url.search + url.hash;
}

/**
 * Адрес аватара для <img>/<Image>.
 * Загруженные аватары бэкенд хранит как "/uploads/avatars/..." — отдаём их через наш
 * прокси "/api/uploads/...": так картинка идёт с того же домена, и next/image её
 * оптимизирует (картинки с localhost:3001 Next.js 16 по умолчанию не грузит).
 * Внешние ссылки (https://...) возвращаем как есть.
 */
export function resolveAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/uploads/")) return `/api${url}`;
  return url;
}
