import { Injectable, NotFoundException, ForbiddenException, ConflictException} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ModerationLogService } from 'src/moderation/moderation-log.service';
import { AssignableRole } from './dto/change-role.dto';
import { SearchUsersQueryDto } from './dto/search-users-query.dto';
import { Prisma } from 'generated/prisma/client';

/**
 * Логика управления пользователями: поиск (D) и смена роли (C). Бан — в admin-bans.service.ts.
 * Правила «кто кого может» — здесь, а не в контроллере (см. план, раздел «Правила»).
 * Каждое действие записывается в журнал через this.moderationLog.record(...).
 */
@Injectable()
export class AdminUsersService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly moderationLog: ModerationLogService,
    ) {}

    async changeRole(actorId: string, userId: string, newRole: AssignableRole) {
        if (userId === actorId) {
            throw new ForbiddenException('You cannot change your own role');
        }

        const target = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
        if (!target) throw new NotFoundException('Target user not found');
        
        if (target.role === 'ADMIN'){
            throw new ForbiddenException('Cannot change role of an ADMIN user');
        }

        if (target.role === newRole) {
            throw new ConflictException(`User already has role ${newRole}`);
        }

        return this.prisma.$transaction(async (tx) => {
            const updatedUser = await tx.user.update({
                where: { id: userId },
                data: { role: newRole },
                select: { id: true, username: true, role: true },
            })

            await this.moderationLog.record(
                {
                    action: 'CHANGE_ROLE',
                    actorId,
                    targetUserId: userId,
                    details: `Changed role from ${target.role} to ${newRole}`,
                },
                tx,
            );
            return updatedUser;
        })

    }

    async searchUsers(query: SearchUsersQueryDto) {
        const { q, page = 1, limit = 20 } = query;

        const where: Prisma.UserWhereInput = q
            ? {
                OR: [
                    { username: { contains: q, mode: 'insensitive' } },
                    { displayName: { contains: q, mode: 'insensitive' } },
                    { email: { contains: q, mode: 'insensitive' } },
                ],
            }
            : {};
        const [users, total] = await this.prisma.$transaction([
            this.prisma.user.findMany({
                where,
                orderBy: { createdAt: 'desc'},
                skip: (page - 1) * limit,
                take: limit,
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true,
                    role: true,
                    bannedAt: true,
                    createdAt: true,
                    _count: { select: { poems: true, reportsReceived: true } },
                },
            }),
            this.prisma.user.count({ where }),
        ])

        const items = users.map(({_count, ...user })=> ({
            ...user,
            poemsCount: _count.poems,
            reportsCount: _count.reportsReceived,
        }))
        return { items, total, page, limit };
    }
}
