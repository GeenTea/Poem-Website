import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import type { Prisma, Role } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { ModerationLogService } from 'src/moderation/moderation-log.service';

export interface BanOptions {
    /** Бан по жалобе — id жалобы попадёт в журнал */
    reportId?: string | null;
    /**
     * Транзакция вызывающего кода (например, разбор жалобы). Если передана — бан выполняется
     * внутри неё и откатится вместе с ней; если нет — открываем свою транзакцию.
     */
    tx?: Prisma.TransactionClient;
}

const banResultSelect = { id: true, username: true, bannedAt: true } as const;

/**
 * Бан и разбан (docs/plans/moderation-admin-plan.md, часть A).
 * Кто кого: модератор — только USER; админ — USER и MODERATOR; ADMIN не банит никто; себя — нельзя.
 * Сервис экспортируется из AdminModule: разбор жалоб (часть B) зовёт ban() в своей транзакции.
 */
@Injectable()
export class AdminBansService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly moderationLog: ModerationLogService,
    ) {}

    async ban(actorId: string, targetId: string, reason: string, opts: BanOptions = {}) {
        const run = async (tx: Prisma.TransactionClient) => {
            await this.assertCanModerate(tx, actorId, targetId, 'ban');

            const now = new Date();
            // bannedAt: null в условии — защита от двойного бана (в т.ч. двух запросов одновременно)
            const { count } = await tx.user.updateMany({
                where: { id: targetId, bannedAt: null },
                data: { bannedAt: now, bannedById: actorId, banReason: reason },
            });
            if (count === 0) throw new ConflictException('This user is already banned');

            // Выкидываем со всех устройств: refresh больше не сработает, access-токен отсечёт AuthGuard
            await tx.session.updateMany({
                where: { userId: targetId, revokedAt: null },
                data: { revokedAt: now },
            });

            await this.moderationLog.record(
                { action: 'BAN_USER', actorId, targetUserId: targetId, reportId: opts.reportId, details: reason },
                tx,
            );

            return tx.user.findUniqueOrThrow({ where: { id: targetId }, select: banResultSelect });
        };

        return opts.tx ? run(opts.tx) : this.prisma.$transaction(run);
    }

    async unban(actorId: string, targetId: string) {
        return this.prisma.$transaction(async (tx) => {
            await this.assertCanModerate(tx, actorId, targetId, 'unban');

            const { count } = await tx.user.updateMany({
                where: { id: targetId, bannedAt: { not: null } },
                data: { bannedAt: null, bannedById: null, banReason: null },
            });
            if (count === 0) throw new ConflictException('This user is not banned');

            await this.moderationLog.record({ action: 'UNBAN_USER', actorId, targetUserId: targetId }, tx);

            return tx.user.findUniqueOrThrow({ where: { id: targetId }, select: banResultSelect });
        });
    }

    /** Правила «кто кого» (одинаковые для бана и разбана). Роль читаем из БД — она могла измениться */
    private async assertCanModerate(
        tx: Prisma.TransactionClient,
        actorId: string,
        targetId: string,
        verb: 'ban' | 'unban',
    ) {
        if (actorId === targetId) {
            throw new BadRequestException(`You cannot ${verb} yourself`);
        }

        // Последовательно, не Promise.all: запросы одной транзакции всё равно идут по одному соединению
        const actor = await tx.user.findUnique({ where: { id: actorId }, select: { role: true } });
        const target = await tx.user.findUnique({ where: { id: targetId }, select: { role: true } });
        if (!target) throw new NotFoundException('User not found');

        const allowed: Record<Role, Role[]> = {
            ADMIN: ['USER', 'MODERATOR'],
            MODERATOR: ['USER'],
            USER: [],
        };
        if (!actor || !allowed[actor.role].includes(target.role)) {
            throw new ForbiddenException(
                target.role === 'ADMIN'
                    ? `An administrator cannot be ${verb === 'ban' ? 'banned' : 'unbanned'}`
                    : `You cannot ${verb} this user`,
            );
        }
    }
}
