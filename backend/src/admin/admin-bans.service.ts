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
    /** Set when the ban comes from a report, so the report id lands in the log */
    reportId?: string | null;
    /**
     * Caller's transaction (e.g. report resolution). If given, the ban runs inside it and rolls back with it;
     * otherwise we open our own transaction.
     */
    tx?: Prisma.TransactionClient;
}

const banResultSelect = { id: true, username: true, bannedAt: true } as const;

/**
 * Ban and unban.
 * Hierarchy: a moderator can ban only USER; an admin can ban USER and MODERATOR; nobody bans an ADMIN or themselves.
 * Exported from AdminModule so report resolution can call ban() inside its own transaction.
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
            // bannedAt: null in the condition guards against a double ban (including two concurrent requests)
            const { count } = await tx.user.updateMany({
                where: { id: targetId, bannedAt: null },
                data: { bannedAt: now, bannedById: actorId, banReason: reason },
            });
            if (count === 0) throw new ConflictException('This user is already banned');

            // Log the user out everywhere: refresh stops working and AuthGuard rejects the access token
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

    /** Shared "who can act on whom" rules for ban and unban. The role is read from the DB because it may have changed */
    private async assertCanModerate(
        tx: Prisma.TransactionClient,
        actorId: string,
        targetId: string,
        verb: 'ban' | 'unban',
    ) {
        if (actorId === targetId) {
            throw new BadRequestException(`You cannot ${verb} yourself`);
        }

        // Sequential, not Promise.all: queries in one transaction share a single connection anyway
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
