import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from 'src/prisma/prisma.service';
import { MailService } from 'src/mail/mail.service';
import { passwordChangedEmail, resetCodeEmail } from 'src/mail/templates';
import { AuthService } from './auth.service';
import type { ClientInfo } from './client-info';
import { ACCOUNT_SUSPENDED } from './account-suspended';
import { normalizeEmail } from 'src/common/email';
import {
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  MAX_RESET_CODES_PER_DAY,
  RESEND_COOLDOWN_MS,
  codeMatches,
  expiresFromNow,
  generateCode,
  generateToken,
  hashCode,
  sha256,
} from 'src/common/codes';

// One shared error for "no such email", "wrong code", "code expired" and "out of attempts",
// so the response doesn't reveal what went wrong or whether the account exists.
const INVALID_CODE = 'Invalid or expired code';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Password recovery in 3 steps:
 *   1. forgot(email)        -> email with a 6-digit code
 *   2. verify(email, code)  -> one-time resetToken
 *   3. reset(token, pass)   -> new password, all old sessions revoked, new tokens issued
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
  ) {}

  async forgot(email: string) {
    const user = await this.findUserByEmail(email);

    // No such account: answer as if the email was sent
    if (!user) return { ok: true };

    // Too frequent: silently skip sending (a 429 would reveal that the account exists)
    const last = await this.prisma.passwordReset.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS)
      return { ok: true };

    // Cap codes per account per day at MAX_RESET_CODES_PER_DAY: otherwise codes could be brute-forced
    // indefinitely (5 attempts per code x a new code every minute) while the victim gets an email
    // every minute. Over the limit we also silently answer { ok: true }.
    const now = new Date();
    const dayAgo = new Date(now.getTime() - DAY_MS);
    const sentToday = await this.prisma.passwordReset.count({
      where: { userId: user.id, createdAt: { gte: dayAgo } },
    });
    if (sentToday >= MAX_RESET_CODES_PER_DAY) return { ok: true };

    // A new code cancels all earlier pending requests. They are expired rather than deleted, because
    // the last 24h of rows are needed to count the daily limit. Only rows older than a day are deleted.
    const code = generateCode();
    await this.prisma.$transaction([
      this.prisma.passwordReset.deleteMany({
        where: { userId: user.id, createdAt: { lt: dayAgo } },
      }),
      this.prisma.passwordReset.updateMany({
        where: { userId: user.id, usedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      }),
      this.prisma.passwordReset.create({
        data: {
          userId: user.id,
          codeHash: hashCode(code),
          expiresAt: expiresFromNow(),
        },
      }),
    ]);

    try {
      await this.mail.send(
        resetCodeEmail(
          user.email,
          user.displayName || user.username,
          code,
          CODE_TTL_MINUTES,
        ),
      );
    } catch (error) {
      // Don't tell the client, or it would again reveal that the account exists
      this.logger.error('Failed to send password reset email', error);
    }

    return { ok: true };
  }

  async verify(email: string, code: string) {
    const user = await this.findUserByEmail(email);
    if (!user) throw new BadRequestException(INVALID_CODE);

    const reset = await this.prisma.passwordReset.findFirst({
      where: { userId: user.id, usedAt: null, resetTokenHash: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!reset || reset.expiresAt < new Date())
      throw new BadRequestException(INVALID_CODE);

    // Spend the attempt atomically first, then compare, so even parallel requests
    // can't make more than MAX_CODE_ATTEMPTS checks of one code.
    const { count } = await this.prisma.passwordReset.updateMany({
      where: { id: reset.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0 || !codeMatches(code, reset.codeHash)) {
      throw new BadRequestException(INVALID_CODE);
    }

    // Correct code: issue a one-time password-reset token (only its hash is stored in the DB)
    const resetToken = generateToken();
    await this.prisma.passwordReset.update({
      where: { id: reset.id },
      data: {
        resetTokenHash: sha256(resetToken),
        expiresAt: expiresFromNow(),
      },
    });

    return { resetToken };
  }

  async reset(resetToken: string, password: string, client: ClientInfo) {
    const reset = await this.prisma.passwordReset.findUnique({
      where: { resetTokenHash: sha256(resetToken) },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
            bannedAt: true,
          },
        },
      },
    });
    if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
      throw new BadRequestException(
        'This reset link has expired. Please start again.',
      );
    }
    // Banned users get no session. Checked before the password change so the request stays untouched
    if (reset.user.bannedAt) {
      throw new ForbiddenException(ACCOUNT_SUSPENDED);
    }

    const passwordHash = await argon2.hash(password);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Close the request; usedAt: null in the condition prevents using the token twice
      const { count } = await tx.passwordReset.updateMany({
        where: { id: reset.id, usedAt: null },
        data: { usedAt: now },
      });
      if (count === 0)
        throw new BadRequestException('This reset link has already been used.');

      await tx.user.update({
        where: { id: reset.userId },
        data: { passwordHash },
      });

      // Log out everywhere: whoever knew the old password can no longer refresh a token
      await tx.session.updateMany({
        where: { userId: reset.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    // New session on this device so the user is logged in right away
    const tokens = await this.auth.issueTokens(reset.userId, client);

    const { user } = reset;
    this.mail
      .send(
        passwordChangedEmail(
          user.email,
          user.displayName || user.username,
          now,
        ),
      )
      .catch((error) =>
        this.logger.error('Failed to send password changed email', error),
      );

    return tokens;
  }

  // ---------- helpers ----------

  // Case-insensitive email: "Eli@Test.dev" and "eli@test.dev" are the same account
  private findUserByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: { email: { equals: normalizeEmail(email), mode: 'insensitive' } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, email: true, username: true, displayName: true },
    });
  }
}
