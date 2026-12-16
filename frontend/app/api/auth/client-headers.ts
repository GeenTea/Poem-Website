// Заголовки для запросов сервера Next → бэкенд.
// (Не route.ts — значит, это обычный модуль, а не адрес API.)

/**
 * Реальный IP посетителя. На Vercel его кладёт в X-Forwarded-For сама платформа
 * (первый адрес в списке), иначе берём X-Real-IP. Без них — null.
 */
function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || null;
}

/**
 * Общий контракт с бэкендом (rate limiting по IP клиента, см. docs/plans/security-hardening-plan.md):
 * - X-Client-IP — реальный IP посетителя (бэкенд сам видит только IP серверов Vercel);
 * - X-Proxy-Secret — общий секрет из env PROXY_SECRET. Бэкенд доверяет X-Client-IP,
 *   только если секрет совпал, — так посторонний не подделает свой IP, обходя лимиты.
 * Ставится на КАЖДЫЙ запрос к бэкенду из route handlers и proxy.ts.
 */
export function backendHeaders(incoming: Headers): Record<string, string> {
  const headers: Record<string, string> = {};

  const ip = clientIp(incoming);
  if (ip) headers["X-Client-IP"] = ip;

  const secret = process.env.PROXY_SECRET;
  if (secret) headers["X-Proxy-Secret"] = secret;

  return headers;
}

// Для входа/регистрации/сброса пароля: чтобы в «Активных сеансах» было
// «Chrome on Windows» и IP пользователя, дополнительно пересылаем User-Agent и X-Forwarded-For браузера.
export function clientHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = backendHeaders(request.headers);

  const userAgent = request.headers.get("user-agent");
  if (userAgent) headers["User-Agent"] = userAgent;

  const ip = request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip");
  if (ip) headers["X-Forwarded-For"] = ip;

  return headers;
}

/**
 * Для ответа об ошибке: пробрасываем Retry-After от бэкенда (ответ 429 при превышении лимита),
 * чтобы браузер знал, через сколько секунд можно повторить.
 */
export function errorHeaders(response: Response): Record<string, string> {
  const retryAfter = response.headers.get("retry-after");
  return retryAfter ? { "Retry-After": retryAfter } : {};
}
