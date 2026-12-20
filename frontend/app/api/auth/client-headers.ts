// Headers for Next server -> backend requests. Not a route.ts, so this is a plain module, not an API route.

/**
 * Visitor's real IP. Vercel sets X-Forwarded-For itself (first address wins);
 * otherwise fall back to X-Real-IP. Returns null if neither is present.
 */
function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || null;
}

/**
 * Shared contract with the backend (IP-based rate limiting):
 * - X-Client-IP: the visitor's real IP (the backend only sees Vercel's server IPs);
 * - X-Proxy-Secret: shared secret from env PROXY_SECRET. The backend trusts X-Client-IP
 *   only when the secret matches, so nobody can spoof an IP to dodge the limits.
 * Set on EVERY backend request from route handlers and proxy.ts.
 */
export function backendHeaders(incoming: Headers): Record<string, string> {
  const headers: Record<string, string> = {};

  const ip = clientIp(incoming);
  if (ip) headers["X-Client-IP"] = ip;

  const secret = process.env.PROXY_SECRET;
  if (secret) headers["X-Proxy-Secret"] = secret;

  return headers;
}

// For login/register/password reset: forward the browser's User-Agent and X-Forwarded-For
// so "Active sessions" can show e.g. "Chrome on Windows" and the user's IP.
export function clientHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = backendHeaders(request.headers);

  const userAgent = request.headers.get("user-agent");
  if (userAgent) headers["User-Agent"] = userAgent;

  const ip = request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip");
  if (ip) headers["X-Forwarded-For"] = ip;

  return headers;
}

/**
 * For error responses: pass the backend's Retry-After (429 on rate limit) through
 * so the browser knows how long to wait.
 */
export function errorHeaders(response: Response): Record<string, string> {
  const retryAfter = response.headers.get("retry-after");
  return retryAfter ? { "Retry-After": retryAfter } : {};
}
