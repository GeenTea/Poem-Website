import { Injectable } from '@nestjs/common';
import { Prisma, type ModerationAction } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

const USER_PREVIEW = { select: { id: true, username: true, displayName: true } } as const;

export interface ModerationLogEntry {
    action: ModerationAction;
    /** Who did it (moderator or admin) */
    actorId: string;
    /** Who it was done to: banned user, user given a role, content author */
    targetUserId?: string | null;
    /** Which report it came from (if the action was part of resolving one) */
    reportId?: string | null;
    /** Ban reason, "USER -> MODERATOR", report note */
    details?: string | null;
}

/**
 * Moderation log. Every moderator/admin action is recorded here.
 *
 * If the action runs in a transaction (prisma.$transaction(async (tx) => ...)),
 * pass tx as the second argument so the log entry is part of the same transaction:
 * if the action rolls back, there is no log entry either.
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

    /** Log page for admins: newest first, with who did it and to whom */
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
