import { Logger } from '@nestjs/common';

// Секрет JWT_SECRET подписывает access-токены и служит ключом HMAC для кодов из писем
// (common/codes.ts). Читаем его только при вызове, а не при импорте модуля: так порядок
// импортов не важен — к этому моменту main.ts уже загрузил .env (import 'dotenv/config').

export const JWT_ALGORITHM = 'HS256';
const MIN_SECRET_LENGTH = 32;

let checked = false;

/**
 * Возвращает JWT_SECRET. Нет секрета — ошибка (сервер не стартует).
 * Короче 32 символов — ошибка в production и предупреждение при разработке.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      'JWT_SECRET is not set. Add it to backend/.env (see .env.example).',
    );
  }

  if (!checked) {
    checked = true;
    if (secret.length < MIN_SECRET_LENGTH) {
      const message = `JWT_SECRET is too short (${secret.length} chars, need at least ${MIN_SECRET_LENGTH}).`;
      if (process.env.NODE_ENV === 'production') {
        throw new Error(message);
      }
      new Logger('Config').warn(
        `${message} This is allowed only in development.`,
      );
    }
  }

  return secret;
}
