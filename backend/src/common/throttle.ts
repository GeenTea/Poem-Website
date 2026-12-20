import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  Throttle,
  ThrottlerGuard,
  normalizeIp,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { getRateLimitIp } from './client-ip';

// Rate limiting (@nestjs/throttler). Counted separately per route and per client IP
// (key = controller class + method + IP). Kept in process memory, which is
// enough for a single Railway instance.
//
// Two windows: "default" (60 s; it gets the standard Retry-After header) and "hour" (1 h).
// Regular routes get soft limits; login, registration and emailed codes get strict ones
// via @StrictThrottle. Exceeding a limit returns 429 Too Many Requests.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const isRead = (context: ExecutionContext) => {
  const method = context.switchToHttp().getRequest<Request>().method;
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
};

// Soft per-route limits for a single IP. Reads are generous: Next server-side rendering calls us
// directly from Vercel addresses without X-Client-IP, so many users can share one address.
// Polling unread notifications is 2 requests a minute; the feed is dozens.
const READ_PER_MINUTE = 600;
const WRITE_PER_MINUTE = 120;
const READ_PER_HOUR = 20_000;
const WRITE_PER_HOUR = 2_000;

export const THROTTLER_OPTIONS: ThrottlerModuleOptions = {
  errorMessage: 'Too many requests. Please try again later.',
  throttlers: [
    {
      name: 'default',
      ttl: MINUTE,
      limit: (ctx) => (isRead(ctx) ? READ_PER_MINUTE : WRITE_PER_MINUTE),
    },
    {
      name: 'hour',
      ttl: HOUR,
      limit: (ctx) => (isRead(ctx) ? READ_PER_HOUR : WRITE_PER_HOUR),
    },
  ],
};

/** Strict limit for a route: at most perMinute requests per minute and perHour per hour from one IP */
export const StrictThrottle = (perMinute: number, perHour: number) =>
  Throttle({
    default: { limit: perMinute, ttl: MINUTE },
    hour: { limit: perHour, ttl: HOUR },
  });

/** ThrottlerGuard that counts requests by the real client IP (see common/client-ip.ts) */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    return Promise.resolve(
      normalizeIp(getRateLimitIp(req as Request), this.ipv6SubnetPrefix),
    );
  }
}
