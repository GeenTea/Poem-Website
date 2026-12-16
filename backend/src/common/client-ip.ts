import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';

// Браузер ходит не к нам, а к серверу Next (Vercel), поэтому req.ip — это адрес Vercel.
// Настоящий IP клиента сервер Next присылает в заголовке X-Client-IP, а X-Proxy-Secret
// доказывает, что заголовок выставил именно он. Без PROXY_SECRET заголовку не верим:
// иначе любой мог бы обойти лимиты запросов, подставляя случайный IP.

const firstHeader = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

// sha256 от обеих строк — буферы всегда одной длины, timingSafeEqual не выдаёт длину секрета
const digest = (value: string) => createHash('sha256').update(value).digest();

function hasValidProxySecret(req: Request): boolean {
  const secret = process.env.PROXY_SECRET;
  const given = firstHeader(req.headers['x-proxy-secret']);
  if (!secret || !given) return false;

  const a = digest(given);
  const b = digest(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** IP клиента из X-Client-IP — только если запрос пришёл от нашего сервера Next. Иначе null */
export function getTrustedClientIp(req: Request): string | null {
  if (!hasValidProxySecret(req)) return null;

  const ip = firstHeader(req.headers['x-client-ip'])?.split(',')[0]?.trim();
  return ip && isIP(ip) ? ip : null;
}

/** Ключ для rate limiting: доверенный X-Client-IP или адрес, с которого пришёл запрос */
export function getRateLimitIp(req: Request): string {
  return (
    getTrustedClientIp(req) ?? req.ip ?? req.socket?.remoteAddress ?? 'unknown'
  );
}
