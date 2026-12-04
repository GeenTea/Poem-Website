import { Injectable } from '@nestjs/common';
import { Prisma, type ModerationAction } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

const USER_PREVIEW = { select: { id: true, username: true, displayName: true } } as const;

export interface ModerationLogEntry {
    action: ModerationAction;
    /** Кто сделал (модератор или админ) */
    actorId: string;
    /** Над кем: забаненный, получивший роль, автор контента */
    targetUserId?: string | null;
    /** По какой жалобе (если действие из разбора жалобы) */
    reportId?: string | null;
    /** Причина бана, «USER → MODERATOR», заметка к жалобе */
    details?: string | null;
}

/**
 * Журнал модерации. Каждое действие модератора/админа записывается сюда.
 *
 * Если действие выполняется в транзакции (prisma.$transaction(async (tx) => …)),
 * передайте tx вторым аргументом — тогда запись в журнал станет частью той же транзакции:
 * действие откатилось → записи в журнале тоже не будет.
 */
@Injectable()
export class ModerationLogService {
    constructor(private readonly prisma: PrismaService) {}

    record(entry: ModerationLogEntry, tx?: Prisma.TransactionClient) {
        const client = tx ?? this.prisma;
        return client.moderationLog.create({
            data: {
                action: entry.action,
                actorId: entry.actorId,
                targetUserId: entry.targetUserId ?? null,
                reportId: entry.reportId ?? null,
                details: entry.details ?? null,
            },
        });
    }

    /** Страница журнала для админа: новые сверху, с тем, кто сделал и над кем */
    async list(page = 1, limit = 20) {
        const [items, total] = await this.prisma.$transaction([
            this.prisma.moderationLog.findMany({
                skip: (page - 1) * limit,
                take: limit,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    action: true,
                    details: true,
                    createdAt: true,
                    reportId: true,
                    actor: USER_PREVIEW,
                    targetUser: USER_PREVIEW,
                },
            }),
            this.prisma.moderationLog.count(),
        ]);

        return { items, total, page, limit };
    }
}
