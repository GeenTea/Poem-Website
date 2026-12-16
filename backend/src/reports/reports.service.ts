import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, type ReportResolution } from 'generated/prisma/client';
import { NotificationsService } from 'src/notifications/notifications.service';
import { ModerationLogService } from 'src/moderation/moderation-log.service';
import { AdminBansService } from 'src/admin/admin-bans.service';
import { CreateReportDto } from './dto/create-reports.dto';
import { GetReportsQueryDto } from './dto/get-reports-query.dto';
import { ResolveReportDto, type ResolveAction } from './dto/resolve-report.dto';
import {
  assertCanModerateContent,
  excerpt,
} from 'src/moderation/content-hierarchy';

const USER_PREVIEW = {
  select: { id: true, username: true, displayName: true },
} as const;

// Что показываем модератору вместе с жалобой. Одна константа на список, одну жалобу и ответ resolve.
const REPORT_INCLUDE = {
  reporter: USER_PREVIEW, // кто пожаловался
  // на кого — с ролью и баном: модератору видно, можно ли его забанить и не забанен ли он уже
  targetUser: {
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarUrl: true,
      role: true,
      bannedAt: true,
    },
  },
  // null — комментарий удалён (в т.ч. по этой жалобе: связь SetNull)
  comment: {
    select: {
      id: true,
      content: true,
      author: USER_PREVIEW,
    },
  },
  poem: { select: { id: true, title: true, status: true } },
  resolvedBy: { select: { id: true, username: true } }, // кто разобрал
} satisfies Prisma.ReportInclude;

// Действие разбора → решение, которое запишем в жалобу
const RESOLUTION_BY_ACTION: Record<ResolveAction, ReportResolution> = {
  DISMISS: 'DISMISSED',
  REMOVE_CONTENT: 'CONTENT_REMOVED',
  BAN_USER: 'USER_BANNED',
};

// Цель жалобы, найденная по type + targetId
interface ReportTarget {
  authorId: string; // автор комментария/стиха или сам пользователь → targetUserId
  poemId: string | null; // стих (для жалобы на комментарий — стих, под которым он); у USER — нет
  commentId: string | null; // только для жалобы на комментарий
}

// Текст ошибки «на своё жаловаться нельзя» для каждого типа
const OWN_TARGET_MESSAGE = {
  COMMENT: 'You cannot report your own comment',
  POEM: 'You cannot report your own poem',
  USER: 'You cannot report yourself',
} as const;

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly moderationLog: ModerationLogService,
    private readonly adminBans: AdminBansService,
  ) {}

  async createReport(dto: CreateReportDto, reporterId: string) {
    const target = await this.findTarget(dto);

    if (target.authorId === reporterId) {
      throw new BadRequestException(OWN_TARGET_MESSAGE[dto.type]);
    }

    // Повтор жалобы на стих проверяем здесь: уникальный индекс [reporterId, poemId]
    // в схеме сделать нельзя — у жалоб на комментарии тоже заполнен poemId.
    // Повтор жалобы на комментарий ловит @@unique([reporterId, commentId]) → P2002 ниже.
    if (dto.type === 'POEM') {
      const existing = await this.prisma.report.findFirst({
        where: { type: 'POEM', reporterId, poemId: target.poemId },
        select: { id: true },
      });
      if (existing)
        throw new ConflictException('You have already reported this poem');
    }

    // Повтор жалобы на пользователя — так же: [reporterId, targetUserId] не уникален,
    // ведь на одного автора можно жаловаться за разные стихи и комментарии
    if (dto.type === 'USER') {
      const existing = await this.prisma.report.findFirst({
        where: { type: 'USER', reporterId, targetUserId: target.authorId },
        select: { id: true },
      });
      if (existing)
        throw new ConflictException('You have already reported this user');
    }

    try {
      const report = await this.prisma.report.create({
        data: {
          type: dto.type,
          reason: dto.reason,
          reporterId,
          targetUserId: target.authorId,
          poemId: target.poemId,
          commentId: target.commentId,
        },
      });

      await this.notifications.notifyModerators({
        type: 'REPORT_CREATED',
        actorId: reporterId,
        reportId: report.id,
        poemId: target.poemId,
        commentId: target.commentId,
      });

      return report;
    } catch (error) {
      if (this.isPrismaError(error, 'P2002')) {
        throw new ConflictException('You have already reported this comment');
      }
      throw error;
    }
  }

  /** Список жалоб для модератора: открытые или разобранные, по типу, новые сверху, с пагинацией */
  async getReports(query: GetReportsQueryDto) {
    const { status = 'open', type, page = 1, limit = 20 } = query;

    const where: Prisma.ReportWhereInput = {
      resolvedAt: status === 'open' ? null : { not: null },
      ...(type && { type }),
    };

    // Одна транзакция из двух запросов — список и общее число считаются по одному срезу данных
    const [items, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: REPORT_INCLUDE,
      }),
      this.prisma.report.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  /**
   * Разбор жалобы (docs/plans/moderation-admin-plan.md, часть B). Всё в одной транзакции:
   * упало действие (например, бан запрещён правилами) → жалоба остаётся открытой, журнал пуст.
   */
  async resolveReport(id: string, moderatorId: string, dto: ResolveReportDto) {
    const note = dto.note || null; // пустая строка после trim → без заметки

    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({
        where: { id },
        select: {
          id: true,
          type: true,
          reason: true,
          targetUserId: true,
          poemId: true,
          commentId: true,
          resolvedAt: true,
        },
      });
      if (!report)
        throw new NotFoundException(`Report with id ${id} not found`);
      if (report.resolvedAt)
        throw new ConflictException('This report has already been resolved');
      // Модератор не судит жалобы на самого себя
      if (report.targetUserId === moderatorId) {
        throw new ForbiddenException(
          'You cannot resolve a report about yourself',
        );
      }
      if (dto.action === 'REMOVE_CONTENT' && report.type === 'USER') {
        throw new BadRequestException(
          'A user report has no content to remove; use BAN_USER instead',
        );
      }
      // Иерархия для контента — как у бана: модератор убирает контент только USER, админ — USER и MODERATOR
      if (dto.action === 'REMOVE_CONTENT') {
        const actor = await tx.user.findUnique({
          where: { id: moderatorId },
          select: { role: true },
        });
        const author = await tx.user.findUnique({
          where: { id: report.targetUserId },
          select: { role: true },
        });
        assertCanModerateContent(actor?.role, author?.role);
      }

      // Закрываем жалобу первым делом. resolvedAt: null в условии — защита от гонки:
      // два модератора разбирают одну жалобу одновременно → второй получит count 0 и 409
      const { count } = await tx.report.updateMany({
        where: { id, resolvedAt: null },
        data: {
          resolvedAt: new Date(),
          resolvedById: moderatorId,
          resolution: RESOLUTION_BY_ACTION[dto.action],
        },
      });
      if (count === 0)
        throw new ConflictException('This report has already been resolved');

      if (dto.action === 'DISMISS') {
        await this.moderationLog.record(
          {
            action: 'DISMISS_REPORT',
            actorId: moderatorId,
            targetUserId: report.targetUserId,
            reportId: id,
            details: note,
          },
          tx,
        );
      } else if (dto.action === 'REMOVE_CONTENT') {
        await this.removeReportedContent(tx, report, moderatorId);
        await this.moderationLog.record(
          {
            action: 'REMOVE_CONTENT',
            actorId: moderatorId,
            targetUserId: report.targetUserId,
            reportId: id,
            details: note,
          },
          tx,
        );
      } else {
        // Уже забанен (другим модератором или по другой жалобе) — не ошибка, просто закрываем жалобу
        const target = await tx.user.findUnique({
          where: { id: report.targetUserId },
          select: { bannedAt: true },
        });
        if (!target?.bannedAt) {
          // Правила «кто кого» и запись BAN_USER в журнал — внутри ban()
          await this.adminBans.ban(
            moderatorId,
            report.targetUserId,
            note || report.reason,
            { reportId: id, tx },
          );
        }
      }

      return tx.report.findUniqueOrThrow({
        where: { id },
        include: REPORT_INCLUDE,
      });
    });
  }

  /**
   * Убирает то, на что жаловались: стих — скрываем (как PoemsService.hide), комментарий — удаляем
   * (ответы удалятся каскадом, жалоба останется: связь SetNull). Контента уже нет — ничего не делаем.
   */
  private async removeReportedContent(
    tx: Prisma.TransactionClient,
    report: { type: string; poemId: string | null; commentId: string | null },
    moderatorId: string,
  ) {
    if (report.type === 'POEM' && report.poemId) {
      // Только опубликованный: уже скрытый/архивный или черновик не трогаем
      await tx.poem.updateMany({
        where: { id: report.poemId, status: 'PUBLISHED' },
        data: {
          status: 'ARCHIVED',
          hiddenById: moderatorId,
          hiddenAt: new Date(),
        },
      });
    } else if (report.type === 'COMMENT' && report.commentId) {
      await tx.comment.deleteMany({ where: { id: report.commentId } });
    }
  }

  async getReportById(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: REPORT_INCLUDE,
    });
    if (!report) {
      throw new NotFoundException(`Report with id ${id} not found`);
    }
    return report;
  }

  /**
   * Удаление жалобы (только ADMIN — проверяет контроллер). Жалобу на себя удалить нельзя.
   * В журнал — DISMISS_REPORT (ближайшее действие без миграции); reportId не ставим:
   * после удаления связь всё равно обнулится (SetNull), поэтому id и суть жалобы — в details.
   */
  async deleteReport(id: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({
        where: { id },
        select: {
          id: true,
          type: true,
          reason: true,
          targetUserId: true,
          resolution: true,
        },
      });
      if (!report) {
        throw new NotFoundException(`Report with id ${id} not found`);
      }
      if (report.targetUserId === actorId) {
        throw new ForbiddenException(
          'You cannot delete a report about yourself',
        );
      }

      const deleted = await tx.report.delete({ where: { id } });

      await this.moderationLog.record(
        {
          action: 'DISMISS_REPORT',
          actorId,
          targetUserId: report.targetUserId,
          details: `Deleted ${report.type} report ${id} (${report.resolution ?? 'open'}): "${excerpt(report.reason)}"`,
        },
        tx,
      );
      return deleted;
    });
  }

  /** Находит то, на что жалуются, по type + targetId. Нет такого → 404. */
  private async findTarget(dto: CreateReportDto): Promise<ReportTarget> {
    if (dto.type === 'COMMENT') {
      const comment = await this.prisma.comment.findUnique({
        where: { id: dto.targetId },
        select: { authorId: true, poemId: true },
      });
      if (!comment) {
        throw new NotFoundException(
          `Comment with id ${dto.targetId} not found`,
        );
      }
      return {
        authorId: comment.authorId,
        poemId: comment.poemId,
        commentId: dto.targetId,
      };
    }

    // USER: targetId — id пользователя; ни стиха, ни комментария у такой жалобы нет
    if (dto.type === 'USER') {
      const user = await this.prisma.user.findUnique({
        where: { id: dto.targetId },
        select: { id: true },
      });
      if (!user) {
        throw new NotFoundException(`User with id ${dto.targetId} not found`);
      }
      return { authorId: user.id, poemId: null, commentId: null };
    }

    // POEM: жаловаться можно только на опубликованный стих (черновики никто не видит)
    const poem = await this.prisma.poem.findUnique({
      where: { id: dto.targetId, status: 'PUBLISHED' },
      select: { id: true, authorId: true },
    });
    if (!poem) {
      throw new NotFoundException(`Poem with id ${dto.targetId} not found`);
    }
    return { authorId: poem.authorId, poemId: poem.id, commentId: null };
  }

  private isPrismaError(error: unknown, code: string) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }
}
