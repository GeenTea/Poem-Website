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

// What a moderator sees along with a report. One constant shared by the list, a single report and the resolve response.
const REPORT_INCLUDE = {
  reporter: USER_PREVIEW, // who reported
  // Reported user, with role and ban: the moderator sees whether they can be banned and whether they already are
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
  // null = the comment was deleted (including by this very report: the relation is SetNull)
  comment: {
    select: {
      id: true,
      content: true,
      author: USER_PREVIEW,
    },
  },
  poem: { select: { id: true, title: true, status: true } },
  resolvedBy: { select: { id: true, username: true } }, // who resolved it
} satisfies Prisma.ReportInclude;

// Resolution action -> the decision saved on the report
const RESOLUTION_BY_ACTION: Record<ResolveAction, ReportResolution> = {
  DISMISS: 'DISMISSED',
  REMOVE_CONTENT: 'CONTENT_REMOVED',
  BAN_USER: 'USER_BANNED',
};

// Report target found by type + targetId
interface ReportTarget {
  authorId: string; // comment/poem author, or the user themselves -> targetUserId
  poemId: string | null; // the poem (for a comment report, the poem it's under); none for USER
  commentId: string | null; // comment reports only
}

// Error text for "you can't report your own content", per type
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

    // Duplicate poem reports are checked here: the schema can't have a unique [reporterId, poemId]
    // because comment reports have poemId set too.
    // Duplicate comment reports are caught by @@unique([reporterId, commentId]) -> P2002 below.
    if (dto.type === 'POEM') {
      const existing = await this.prisma.report.findFirst({
        where: { type: 'POEM', reporterId, poemId: target.poemId },
        select: { id: true },
      });
      if (existing)
        throw new ConflictException('You have already reported this poem');
    }

    // Duplicate user reports likewise: [reporterId, targetUserId] isn't unique,
    // since one author can be reported for different poems and comments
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

  /** Reports for a moderator: open or resolved, by type, newest first, paginated */
  async getReports(query: GetReportsQueryDto) {
    const { status = 'open', type, page = 1, limit = 20 } = query;

    const where: Prisma.ReportWhereInput = {
      resolvedAt: status === 'open' ? null : { not: null },
      ...(type && { type }),
    };

    // One transaction with two queries so the list and the total come from the same snapshot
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
   * Resolves a report, all in one transaction:
   * if the action fails (e.g. the ban is forbidden by the rules), the report stays open and the log is empty.
   */
  async resolveReport(id: string, moderatorId: string, dto: ResolveReportDto) {
    const note = dto.note || null; // empty string after trim means no note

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
      // A moderator can't judge reports about themselves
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
      // Content hierarchy, same as for bans: a moderator removes content of USER only, an admin of USER and MODERATOR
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

      // Close the report first. resolvedAt: null in the condition guards against a race:
      // two moderators resolving the same report at once, so the second gets count 0 and a 409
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
        // Already banned (by another moderator or via another report): not an error, just close the report
        const target = await tx.user.findUnique({
          where: { id: report.targetUserId },
          select: { bannedAt: true },
        });
        if (!target?.bannedAt) {
          // The who-can-ban-whom rules and the BAN_USER log entry are inside ban()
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
   * Removes what was reported: a poem is hidden (like PoemsService.hide), a comment is deleted
   * (replies cascade away, the report stays: SetNull relation). If the content is already gone, nothing to do.
   */
  private async removeReportedContent(
    tx: Prisma.TransactionClient,
    report: { type: string; poemId: string | null; commentId: string | null },
    moderatorId: string,
  ) {
    if (report.type === 'POEM' && report.poemId) {
      // Published only: already hidden/archived poems and drafts are left alone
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
   * Deletes a report (ADMIN only, enforced by the controller). You can't delete a report about yourself.
   * Logged as DISMISS_REPORT (the closest action available without a migration); reportId isn't set:
   * the relation is nulled after deletion anyway (SetNull), so the report id and gist go in details.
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

  /** Finds what is being reported by type + targetId. Not found gives 404. */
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

    // USER: targetId is the user id; such a report has no poem or comment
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

    // POEM: only a published poem can be reported (nobody sees drafts)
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
