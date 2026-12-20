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

// "3 days ago", "yesterday", "5 minutes ago"
export function formatRelativeDate(iso: string) {
  const diffSeconds = (new Date(iso).getTime() - Date.now()) / 1000;
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return rtf.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return "now";
}

// Poems are read slower than prose, so ~150 words per minute
export function getReadingMinutes(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 150));
}

const numberFormat = new Intl.NumberFormat("en-UK");
export function formatCount(value: number) {
  return numberFormat.format(value);
}
/**
 * Safe redirect target after login/register (the `?next=` param).
 * Only internal paths like "/poems/123" pass. Anything else ("https://evil.com",
 * "//evil.com", "/\evil.com", "/\t/evil.com") is replaced with the fallback,
 * otherwise a link from our site could send people to another one (open redirect).
 *
 * String checks aren't reliable: browsers strip tabs/newlines and treat "\" as "/", so
 * "/\t/evil.com" becomes "//evil.com". So we parse the URL the way a browser does
 * (`new URL`) and compare origins; control characters and "\" are rejected outright.
 */
const SAFE_REDIRECT_BASE = "http://x";
// Control characters (tab, newline, \0 ...), DEL and backslash
const UNSAFE_REDIRECT_CHARS = /[\x00-\x1f\x7f\\]/;

export function getSafeRedirect(value: unknown, fallback = "/") {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;

  // Check both the raw and the decoded value: "%09" / "%5C" must not slip through either
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Malformed %-sequence ("?q=50%"): only check the raw string
  }
  if (UNSAFE_REDIRECT_CHARS.test(value) || UNSAFE_REDIRECT_CHARS.test(decoded)) return fallback;
  // "/%2F%2Fevil.com" is harmless itself, but if something decodes it once more it becomes "//evil.com"
  if (decoded.startsWith("//")) return fallback;

  let url: URL;
  try {
    url = new URL(value, SAFE_REDIRECT_BASE);
  } catch {
    return fallback;
  }
  // "//evil.com" and "https://evil.com" produce a different origin
  if (url.origin !== SAFE_REDIRECT_BASE) return fallback;

  // Return the normalised path, not the original string
  return url.pathname + url.search + url.hash;
}

/**
 * Avatar URL for <img>/<Image>.
 * The backend stores uploaded avatars as "/uploads/avatars/..."; we serve them through our
 * "/api/uploads/..." proxy so the image comes from the same domain and next/image can
 * optimise it (Next.js 16 refuses images from localhost:3001 by default).
 * External links (https://...) are returned as is.
 */
export function resolveAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/uploads/")) return `/api${url}`;
  return url;
}
