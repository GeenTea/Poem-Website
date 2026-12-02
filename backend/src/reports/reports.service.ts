import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from 'generated/prisma/client';
import { NotificationsService } from 'src/notifications/notifications.service';
import { CreateReportDto } from './dto/create-reports.dto';

const USER_PREVIEW = { select: { id: true, username: true, displayName: true } } as const;

// Что показываем модератору вместе с жалобой. Одна константа на список и на одну жалобу.
const REPORT_INCLUDE = {
    reporter: USER_PREVIEW,   // кто пожаловался
    targetUser: USER_PREVIEW, // на кого
    comment: {
        select: {
            id: true,
            content: true,
            author: USER_PREVIEW,
        },
    },
    poem: { select: { id: true, title: true } },
} satisfies Prisma.ReportInclude;

// Цель жалобы, найденная по type + targetId
interface ReportTarget {
    authorId: string;          // автор комментария/стиха или сам пользователь → targetUserId
    poemId: string | null;     // стих (для жалобы на комментарий — стих, под которым он); у USER — нет
    commentId: string | null;  // только для жалобы на комментарий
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
        private readonly notifications: NotificationsService) {}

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
            if (existing) throw new ConflictException('You have already reported this poem');
        }

        // Повтор жалобы на пользователя — так же: [reporterId, targetUserId] не уникален,
        // ведь на одного автора можно жаловаться за разные стихи и комментарии
        if (dto.type === 'USER') {
            const existing = await this.prisma.report.findFirst({
                where: { type: 'USER', reporterId, targetUserId: target.authorId },
                select: { id: true },
            });
            if (existing) throw new ConflictException('You have already reported this user');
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

    async getReports(page = 1, limit = 20) {
        const safePage = Math.max(page, 1);
        const safeLimit = Math.min(Math.max(limit, 1), 50);

        return this.prisma.report.findMany({
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
            orderBy: { createdAt: 'desc' },
            include: REPORT_INCLUDE,
        });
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

    async deleteReport(id: string) {
        const report = await this.prisma.report.findUnique({
            where: { id },
        });
        if (!report) {
            throw new NotFoundException(`Report with id ${id} not found`);
        }
        return this.prisma.report.delete({
            where: { id },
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
                throw new NotFoundException(`Comment with id ${dto.targetId} not found`);
            }
            return { authorId: comment.authorId, poemId: comment.poemId, commentId: dto.targetId };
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
