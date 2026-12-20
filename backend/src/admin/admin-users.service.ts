import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ModerationLogService } from 'src/moderation/moderation-log.service';
import { AssignableRole } from './dto/change-role.dto';
import { SearchUsersQueryDto } from './dto/search-users-query.dto';
import { Prisma, type Role } from 'generated/prisma/client';

/**
 * User management: search and role changes. Banning is in admin-bans.service.ts.
 * The "who can act on whom" rules live here, not in the controller.
 * Every action is written to the moderation log via this.moderationLog.record(...).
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

    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!target) throw new NotFoundException('Target user not found');

    if (target.role === 'ADMIN') {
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
      });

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
    });
  }

  /** Role of the requester, read from the DB like RolesGuard does, so role changes apply immediately */
  async getRequesterRole(userId: string): Promise<Role> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!user) throw new ForbiddenException('User not found in the database');
    return user.role;
  }

  async searchUsers(query: SearchUsersQueryDto, requesterRole: Role) {
    const { q, roles, page = 1, limit = 20 } = query;

    const where: Prisma.UserWhereInput = {
      // Role filter for the Team page: ?roles=MODERATOR,ADMIN
      ...(roles?.length ? { role: { in: roles } } : {}),
      ...(q
        ? {
            OR: [
              { username: { contains: q, mode: 'insensitive' } },
              { displayName: { contains: q, mode: 'insensitive' } },
              // Email search is admin-only: moderators must not be able to probe for other people's addresses
              ...(requesterRole === 'ADMIN'
                ? [
                    {
                      email: { contains: q, mode: 'insensitive' },
                    } satisfies Prisma.UserWhereInput,
                  ]
                : []),
            ],
          }
        : {}),
    };
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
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
    ]);

    const items = users.map(({ _count, ...user }) => ({
      ...user,
      poemsCount: _count.poems,
      reportsCount: _count.reportsReceived,
    }));
    return { items, total, page, limit };
  }
}
