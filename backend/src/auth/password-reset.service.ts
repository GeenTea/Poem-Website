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

// Одна и та же ошибка для «нет такого email», «неверный код», «код истёк», «попытки кончились»:
// по ответу нельзя понять, что именно не так — и есть ли вообще такой аккаунт.
const INVALID_CODE = 'Invalid or expired code';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Восстановление пароля в 3 шага:
 *   1. forgot(email)        → письмо с 6-значным кодом
 *   2. verify(email, code)  → одноразовый resetToken
 *   3. reset(token, pass)   → новый пароль, все старые сессии отозваны, выдаём новые токены
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
  ) {}

  // ---------- Шаг 1 ----------
  async forgot(email: string) {
    const user = await this.findUserByEmail(email);

    // Аккаунта нет — отвечаем так же, как если бы письмо ушло
    if (!user) return { ok: true };

    // Слишком часто — молча не отправляем (ошибка 429 выдала бы, что аккаунт существует)
    const last = await this.prisma.passwordReset.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS)
      return { ok: true };

    // Не больше MAX_RESET_CODES_PER_DAY кодов на аккаунт за сутки: иначе код можно было бы
    // перебирать бесконечно (5 попыток на код × новый код каждую минуту), а жертве каждую
    // минуту приходило бы письмо. Сверх лимита тоже молча отвечаем { ok: true }.
    const now = new Date();
    const dayAgo = new Date(now.getTime() - DAY_MS);
    const sentToday = await this.prisma.passwordReset.count({
      where: { userId: user.id, createdAt: { gte: dayAgo } },
    });
    if (sentToday >= MAX_RESET_CODES_PER_DAY) return { ok: true };

    // Новый код отменяет все прежние незавершённые заявки. Не удаляем их, а «просрочиваем»:
    // записи за последние сутки нужны для подсчёта лимита. Удаляем только старше суток.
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
      // Не говорим клиенту — иначе снова выдали бы, что аккаунт есть
      this.logger.error('Failed to send password reset email', error);
    }

    return { ok: true };
  }

  // ---------- Шаг 2 ----------
  async verify(email: string, code: string) {
    const user = await this.findUserByEmail(email);
    if (!user) throw new BadRequestException(INVALID_CODE);

    const reset = await this.prisma.passwordReset.findFirst({
      where: { userId: user.id, usedAt: null, resetTokenHash: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!reset || reset.expiresAt < new Date())
      throw new BadRequestException(INVALID_CODE);

    // Сначала атомарно «тратим» попытку, потом сравниваем. Так даже параллельные запросы
    // не смогут сделать больше MAX_CODE_ATTEMPTS проверок одного кода.
    const { count } = await this.prisma.passwordReset.updateMany({
      where: { id: reset.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (count === 0 || !codeMatches(code, reset.codeHash)) {
      throw new BadRequestException(INVALID_CODE);
    }

    // Код верный → одноразовый токен на смену пароля (в БД — только его хэш)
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

  // ---------- Шаг 3 ----------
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
    // Забаненному сессию не выдаём. Проверяем до смены пароля: заявка остаётся нетронутой
    if (reset.user.bannedAt) {
      throw new ForbiddenException(ACCOUNT_SUSPENDED);
    }

    const passwordHash = await argon2.hash(password);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Закрываем заявку; usedAt: null в условии — защита от двойного использования токена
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

      // Выходим со всех устройств: кто знал старый пароль, больше не сможет обновить токен
      await tx.session.updateMany({
        where: { userId: reset.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    // Новая сессия на этом устройстве — пользователь сразу вошёл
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

  // Email без учёта регистра: «Eli@Test.dev» и «eli@test.dev» — один аккаунт
  private findUserByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: { email: { equals: normalizeEmail(email), mode: 'insensitive' } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, email: true, username: true, displayName: true },
    });
  }
}
