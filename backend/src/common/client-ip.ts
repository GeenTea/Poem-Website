import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';

// The browser talks to the Next server (Vercel), not to us, so req.ip is Vercel's address.
// Next sends the real client IP in X-Client-IP, and X-Proxy-Secret proves the header was set
// by Next. Without PROXY_SECRET we don't trust the header,
// otherwise anyone could bypass rate limits by sending random IPs.

const firstHeader = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

// sha256 of both strings gives equal-length buffers, so timingSafeEqual doesn't leak the secret's length
const digest = (value: string) => createHash('sha256').update(value).digest();

function hasValidProxySecret(req: Request): boolean {
  const secret = process.env.PROXY_SECRET;
  const given = firstHeader(req.headers['x-proxy-secret']);
  if (!secret || !given) return false;

  const a = digest(given);
  const b = digest(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Client IP from X-Client-IP, only if the request came from our Next server. Otherwise null */
export function getTrustedClientIp(req: Request): string | null {
  if (!hasValidProxySecret(req)) return null;

  const ip = firstHeader(req.headers['x-client-ip'])?.split(',')[0]?.trim();
  return ip && isIP(ip) ? ip : null;
}

/** Rate limiting key: the trusted X-Client-IP or the address the request came from */
export function getRateLimitIp(req: Request): string {
  return (
    getTrustedClientIp(req) ?? req.ip ?? req.socket?.remoteAddress ?? 'unknown'
  );
}
