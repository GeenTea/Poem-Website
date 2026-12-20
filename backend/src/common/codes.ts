import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { getJwtSecret } from './jwt-secret';

// Helpers for one-time codes sent by email (password reset, email change).

export const CODE_TTL_MINUTES = 15; // how long the code and the token issued after it live
export const MAX_CODE_ATTEMPTS = 5; // wrong attempts before the code is burned
export const RESEND_COOLDOWN_MS = 60_000; // at most one email per minute
export const MAX_RESET_CODES_PER_DAY = 5; // reset codes per account per 24 hours

/** Random 6-digit code, e.g. "042917" */
export function generateCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * HMAC with a server secret: even if the DB leaks, 6-digit codes can't be brute-forced
 * without the secret (a plain sha256 over a million values is cracked in a second).
 */
export function hashCode(code: string) {
  return createHmac('sha256', getJwtSecret()).update(code).digest('hex');
}

/** Constant-time comparison, so response timing can't reveal which characters matched */
export function codeMatches(code: string, codeHash: string) {
  const a = Buffer.from(hashCode(code), 'hex');
  const b = Buffer.from(codeHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Long random one-time token (issued after a correct code) */
export function generateToken() {
  return randomBytes(32).toString('base64url');
}

/** Token hash for DB storage (the token is long and random, so no HMAC needed) */
export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

/** Expiry of a code/token, counted from now */
export function expiresFromNow() {
  return new Date(Date.now() + CODE_TTL_MINUTES * 60_000);
}

/** "eli@test.dev" -> "e***@test.dev": shows where the email went without exposing the full address */
export function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}
