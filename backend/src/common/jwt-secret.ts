import { Logger } from '@nestjs/common';

// JWT_SECRET signs access tokens and is the HMAC key for emailed codes (common/codes.ts).
// It's read on call, not on module import, so import order doesn't matter:
// by then main.ts has already loaded .env (import 'dotenv/config').

export const JWT_ALGORITHM = 'HS256';
const MIN_SECRET_LENGTH = 32;

let checked = false;

/**
 * Returns JWT_SECRET. Missing secret is an error (the server won't start).
 * Shorter than 32 chars is an error in production and a warning in development.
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
