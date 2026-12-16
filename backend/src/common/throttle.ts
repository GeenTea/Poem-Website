import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  Throttle,
  ThrottlerGuard,
  normalizeIp,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { getRateLimitIp } from './client-ip';

// Ограничение частоты запросов (@nestjs/throttler). Счётчик ведётся отдельно для каждого
// маршрута и каждого IP клиента (ключ = класс + метод контроллера + IP). Хранится в памяти
// процесса — для одного инстанса на Railway этого достаточно.
//
// Два окна: «default» (60 с; для него ставится стандартный заголовок Retry-After) и «hour» (1 ч).
// Обычные маршруты получают мягкие лимиты, вход/регистрация/коды из писем — строгие
// через @StrictThrottle. Превышение — ответ 429 Too Many Requests.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const isRead = (context: ExecutionContext) => {
  const method = context.switchToHttp().getRequest<Request>().method;
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
};

// Мягкие лимиты на маршрут для одного IP. Чтение щедрое: страницы сервера Next (SSR) ходят
// к нам напрямую с адресов Vercel без X-Client-IP, и много пользователей могут попасть
// на один адрес. Опрос непрочитанных уведомлений — 2 запроса в минуту, лента — десятки.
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

/** Строгий лимит для маршрута: не больше perMinute запросов в минуту и perHour в час с одного IP */
export const StrictThrottle = (perMinute: number, perHour: number) =>
  Throttle({
    default: { limit: perMinute, ttl: MINUTE },
    hour: { limit: perHour, ttl: HOUR },
  });

/** ThrottlerGuard, который считает запросы по настоящему IP клиента (см. common/client-ip.ts) */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    return Promise.resolve(
      normalizeIp(getRateLimitIp(req as Request), this.ipv6SubnetPrefix),
    );
  }
}
