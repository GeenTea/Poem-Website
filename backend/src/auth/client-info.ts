import type { Request } from 'express';
import { getTrustedClientIp } from 'src/common/client-ip';

/** Which device a request came from; saved on the session at login */
export interface ClientInfo {
  userAgent: string | null;
  ip: string | null;
}

// The browser talks to Next and Next talks to us, so the frontend route handlers forward the real
// User-Agent and IP (User-Agent and X-Forwarded-For). This is informational only (session list),
// so spoofing it gains nothing.
export function getClientInfo(req: Request): ClientInfo {
  const userAgent = req.headers['user-agent']?.slice(0, 512) || null;

  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
    ?.split(',')[0]
    ?.trim();

  // The X-Client-IP confirmed by the secret (see common/client-ip.ts) is the most accurate
  const ip =
    (
      getTrustedClientIp(req) ||
      firstForwarded ||
      req.socket?.remoteAddress ||
      ''
    ).slice(0, 64) || null;

  return { userAgent, ip };
}
