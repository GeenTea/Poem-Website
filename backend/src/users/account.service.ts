import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { unlink } from 'fs/promises';
import { Prisma } from 'generated/prisma/client';
import { PoemStatus } from 'generated/prisma/enums';
import { ownAvatarPath } from 'src/common/uploads';
import { normalizeEmail } from 'src/common/email';
import { PrismaService } from 'src/prisma/prisma.service';
import { MailService } from 'src/mail/mail.service';
import {
  emailChangeCodeEmail,
  emailChangedEmail,
  passwordChangedEmail,
} from 'src/mail/templates';
import {
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  RESEND_COOLDOWN_MS,
  codeMatches,
  expiresFromNow,
  generateCode,
  generateToken,
  hashCode,
  maskEmail,
  sha256,
} from 'src/common/codes';

const INVALID_CODE = 'Invalid or expired code';

/**
 * Settings for the current user's account: password, email, username.
 * sessionId is the session the request came from: it is kept, the others are revoked.
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  // Password

  async changePassword(
    userId: string,
    sessionId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.getUser(userId);

    // 400, not 401: the frontend would read a 401 as "session expired, log in again"
    if (!(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'The new password must be different from the current one',
      );
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await argon2.hash(newPassword) },
      }),
      this.revokeOtherSessions(userId, sessionId, now),
    ]);

    this.notify(passwordChangedEmail(user.email, this.nameOf(user), now));
    return { ok: true };
  }

  // ==================== Username ====================

  async changeUsername(userId: string, username: string) {
    const user = await this.getUser(userId);
    if (user.username === username) {
      throw new BadRequestException('This is already your username');
    }

    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data: { username },
        select: {
          id: true,
          username: true,
          displayName: true,
          bio: true,
          avatarUrl: true,
        },
      });
    } catch (error) {
      // A unique DB index is more reliable than a pre-check (no race between two requests)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('This username is already taken');
      }
      throw error;
    }
  }

  // Email change: 3 steps

  /** Step 1: code to the CURRENT email (proves the account owner controls the mailbox) */
  async sendEmailCode(userId: string) {
    const user = await this.getUser(userId);

    const last = await this.prisma.emailChangeRequest.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
      // The user is logged in, so there's nothing to hide: answer 429 honestly
      throw new HttpException(
        'Please wait a minute before requesting a new code',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = generateCode();
    await this.prisma.$transaction([
      this.prisma.emailChangeRequest.deleteMany({
        where: { userId, usedAt: null },
      }),
      this.prisma.emailChangeRequest.create({
        data: { userId, codeHash: hashCode(code), expiresAt: expiresFromNow() },
      }),
    ]);

    await this.mail.send(
      emailChangeCodeEmail(
        user.email,
        this.nameOf(user),
        code,
        CODE_TTL_MINUTES,
      ),
    );
    return { ok: true, email: maskEmail(user.email) };
  }

  /** Step 2: verify the code and get a one-time emailToken */
  async verifyEmailCode(userId: string, code: string) {
    const request = await this.prisma.emailChangeRequest.findFirst({
      where: { userId, usedAt: null, tokenHash: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!request || request.expiresAt < new Date())
      throw new BadRequestException(INVALID_CODE);

    // Spend the attempt atomically first, then compare, so parallel requests can't get around the limit
    const { count } = await this.prisma.emailChangeRequest.updateMany({
      where: { id: request.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0 || !codeMatches(code, request.codeHash))
      throw new BadRequestException(INVALID_CODE);

    const emailToken = generateToken();
    await this.prisma.emailChangeRequest.update({
      where: { id: request.id },
      data: { tokenHash: sha256(emailToken), expiresAt: expiresFromNow() },
    });
    return { emailToken };
  }

  /** Step 3: change the email using the token */
  async changeEmail(
    userId: string,
    sessionId: string,
    emailToken: string,
    rawEmail: string,
  ) {
    // Stored lowercase (the DTO already normalizes; repeated in case of another caller)
    const newEmail = normalizeEmail(rawEmail);
    const request = await this.prisma.emailChangeRequest.findUnique({
      where: { tokenHash: sha256(emailToken) },
    });
    // The token must belong to this very user
    if (
      !request ||
      request.userId !== userId ||
      request.usedAt ||
      request.expiresAt < new Date()
    ) {
      throw new BadRequestException(
        'This confirmation has expired. Please request a new code.',
      );
    }

    const user = await this.getUser(userId);
    if (user.email.toLowerCase() === newEmail.toLowerCase()) {
      throw new BadRequestException('This is already your email');
    }

    // Email is unique case-insensitively: "Eli@Test.dev" must not become a second account
    const taken = await this.prisma.user.findFirst({
      where: {
        email: { equals: newEmail, mode: 'insensitive' },
        NOT: { id: userId },
      },
      select: { id: true },
    });
    if (taken)
      throw new ConflictException(
        'This email is already used by another account',
      );

    const now = new Date();
    try {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.emailChangeRequest.updateMany({
          where: { id: request.id, usedAt: null },
          data: { usedAt: now },
        });
        if (count === 0)
          throw new BadRequestException(
            'This confirmation has already been used.',
          );

        await tx.user.update({
          where: { id: userId },
          data: { email: newEmail },
        });
        await this.revokeOtherSessions(userId, sessionId, now, tx);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This email is already used by another account',
        );
      }
      throw error;
    }

    // Email to the OLD address, so if someone other than the owner changed it, the owner finds out
    this.notify(
      emailChangedEmail(
        user.email,
        this.nameOf(user),
        maskEmail(newEmail),
        now,
      ),
    );
    return { email: newEmail };
  }

  // My data

  /** All of the user's poems (including drafts and hidden ones) as one Markdown file */
  async exportPoems(userId: string) {
    const user = await this.getUser(userId);
    const poems = await this.prisma.poem.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        title: true,
        content: true,
        status: true,
        hiddenById: true,
        publishedAt: true,
        createdAt: true,
        updatedAt: true,
        tags: { select: { tag: { select: { name: true } } } },
      },
    });

    const isoDate = (date: Date) => date.toISOString().slice(0, 10);
    const name = user.displayName
      ? `${user.displayName} (@${user.username})`
      : `@${user.username}`;
    const lines: string[] = [
      `# Poems by ${name}`,
      '',
      `Exported on ${isoDate(new Date())} · ${poems.length} ${poems.length === 1 ? 'poem' : 'poems'}`,
      '',
    ];

    if (poems.length === 0) {
      lines.push(
        "You haven't written any poems yet — the page is still blank.",
        '',
      );
    }

    for (const poem of poems) {
      const dates = [
        poem.publishedAt && `published ${isoDate(poem.publishedAt)}`,
        `created ${isoDate(poem.createdAt)}`,
        `updated ${isoDate(poem.updatedAt)}`,
      ].filter(Boolean);
      const tags = poem.tags.map((t) => t.tag.name);

      lines.push(
        '---',
        '',
        `## ${poem.title.replace(/\s+/g, ' ').trim() || 'Untitled'}`,
        '',
        `**${this.statusLabel(poem.status, poem.hiddenById, userId)}** · ${dates.join(' · ')}`,
        '',
      );
      if (tags.length > 0) lines.push(`Tags: ${tags.join(', ')}`, '');

      // The poem text goes into a fenced block (```text ... ```): inside it Markdown keeps every line break
      // and leaves characters like *, #, - at the start of a line alone,
      // and in a plain text editor the poem reads as-is.
      // Trailing double spaces are invisible and easily lost on save,
      // and a trailing backslash on every line makes the file hard to read as plain text.
      // The fence is longer than the longest run of backticks in the poem, or it would close early.
      const longestRun = Math.max(
        0,
        ...(poem.content.match(/`+/g) ?? []).map((run) => run.length),
      );
      const fence = '`'.repeat(Math.max(3, longestRun + 1));
      lines.push(
        `${fence}text`,
        poem.content.replace(/\r\n?/g, '\n'),
        fence,
        '',
      );
    }

    return lines.join('\n');
  }

  /**
   * Deletes the account with everything in it. All relations to User in schema.prisma are onDelete: Cascade
   * (poems, comments, likes, follows, notifications, reports, sessions...) and Poem.hiddenBy is SetNull,
   * so a single delete is enough: PostgreSQL removes the rest in the same transaction.
   */
  async deleteAccount(userId: string, password: string) {
    const user = await this.getUser(userId);
    // 400, not 401, same as in the password change
    if (!(await argon2.verify(user.passwordHash, password))) {
      throw new BadRequestException('Password is incorrect');
    }

    const deleted = await this.prisma.$transaction((tx) =>
      tx.user.delete({ where: { id: userId }, select: { avatarUrl: true } }),
    );

    // The avatar file goes after the transaction: if the DB delete fails, the file must stay
    // Only the user's own file is deleted (the name starts with their id)
    const avatarPath = ownAvatarPath(deleted.avatarUrl, userId);
    if (avatarPath) {
      await unlink(avatarPath).catch(() => undefined);
    }
    return { ok: true };
  }

  // ==================== helpers ====================

  private statusLabel(
    status: PoemStatus,
    hiddenById: string | null,
    userId: string,
  ) {
    if (status === PoemStatus.PUBLISHED) return 'Published';
    if (status === PoemStatus.DRAFT) return 'Draft';
    return hiddenById && hiddenById !== userId
      ? 'Hidden by a moderator'
      : 'Hidden';
  }

  private async getUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        passwordHash: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** Revokes all of the user's sessions except the current one */
  private revokeOtherSessions(
    userId: string,
    sessionId: string,
    now: Date,
    db: Pick<PrismaService, 'session'> = this.prisma,
  ) {
    return db.session.updateMany({
      where: { userId, revokedAt: null, NOT: { id: sessionId } },
      data: { revokedAt: now },
    });
  }

  private nameOf(user: { displayName: string | null; username: string }) {
    return user.displayName || user.username;
  }

  /** Notification email: a send failure must not undo the change that already happened */
  private notify(message: Parameters<MailService['send']>[0]) {
    this.mail
      .send(message)
      .catch((error) =>
        this.logger.error('Failed to send notification email', error),
      );
  }
}
