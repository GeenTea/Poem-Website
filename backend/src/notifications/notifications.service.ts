import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

const MAX_LIMIT = 50;

export interface NotifyInput {
    type: NotificationType;
    recipientId: string;
    actorId: string;
    poemId?: string | null;
    commentId?: string | null;
    reportId?: string | null;
}

// These types can be undone (unlike / unfollow) and repeated,
// so keep at most one notification per "who -> what" pair.
const TOGGLE_TYPES: NotificationType[] = ['POEM_LIKE', 'COMMENT_LIKE', 'FOLLOW'];

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);

    constructor(private readonly prisma: PrismaService) {}

    /**
     * Creates a notification. Never throws: if it fails to save,
     * the like/comment/follow must still go through.
     */
    async notify(input: NotifyInput) {
        if (input.recipientId === input.actorId) return; // no self-notifications

        const data = {
            type: input.type,
            recipientId: input.recipientId,
            actorId: input.actorId,
            poemId: input.poemId ?? null,
            commentId: input.commentId ?? null,
        };

        try {
            if (TOGGLE_TYPES.includes(input.type)) {
                await this.prisma.$transaction([
                    this.prisma.notification.deleteMany({ where: data }),
                    this.prisma.notification.create({ data }),
                ]);
            } else {
                await this.prisma.notification.create({ data });
            }
        } catch (error) {
            this.logger.error(`Failed to create ${input.type} notification`, error);
        }
    }

    /** Removes the notification when the action is undone (unlike, unfollow). */
    async retract(input: NotifyInput) {
        try {
            await this.prisma.notification.deleteMany({
                where: {
                    type: input.type,
                    recipientId: input.recipientId,
                    actorId: input.actorId,
                    poemId: input.poemId ?? null,
                    commentId: input.commentId ?? null,
                },
            });
        } catch (error) {
            this.logger.error(`Failed to retract ${input.type} notification`, error);
        }
    }

    async findAll(userId: string, page = 1, limit = 20) {
        const safePage = Math.max(page, 1);
        const take = Math.min(Math.max(limit, 1), MAX_LIMIT);

        // Fetch one extra row to know whether there is a next page
        const rows = await this.prisma.notification.findMany({
            where: { recipientId: userId },
            orderBy: { createdAt: 'desc' },
            skip: (safePage - 1) * take,
            take: take + 1,
            select: {
                id: true,
                type: true,
                readAt: true,
                createdAt: true,
                actor: {
                    select: { id: true, username: true, displayName: true, avatarUrl: true },
                },
                poem: { select: { id: true, title: true } },
                comment: { select: { id: true, content: true, poemId: true } },
                // targetUser: who was reported (a user report has no other link)
                report: {
                    select: {
                        id: true,
                        reason: true,
                        type: true,
                        targetUser: { select: { username: true, displayName: true } },
                    },
                },
            },
        });

        return {
            items: rows.slice(0, take),
            page: safePage,
            hasMore: rows.length > take,
        };
    }

    async unreadCount(userId: string) {
        const count = await this.prisma.notification.count({
            where: { recipientId: userId, readAt: null },
        });
        return { count };
    }

    async markRead(id: string, userId: string) {
        const { count } = await this.prisma.notification.updateMany({
            where: { id, recipientId: userId, readAt: null },
            data: { readAt: new Date() },
        });

        if (count === 0) {
            // Either already read, or someone else's / doesn't exist
            const exists = await this.prisma.notification.findFirst({
                where: { id, recipientId: userId },
                select: { id: true },
            });
            if (!exists) throw new NotFoundException('Notification not found');
        }

        return { ok: true };
    }

    async markAllRead(userId: string) {
        const { count } = await this.prisma.notification.updateMany({
            where: { recipientId: userId, readAt: null },
            data: { readAt: new Date() },
        });
        return { updated: count };
    }

    async notifyModerators(input: Omit<NotifyInput, 'recipientId'>) {
      try {
          const moderators = await this.prisma.user.findMany({
              where: { role: { in: ['MODERATOR', 'ADMIN'] }, 
              id: { not: input.actorId } },
              select: { id: true },
          });
          // createMany: one insert for everyone instead of a loop of creates
          await this.prisma.notification.createMany({
              data: moderators.map((m) => ({   type: input.type,
                  recipientId: m.id,
                  actorId: input.actorId,
                  poemId: input.poemId ?? null,
                  commentId: input.commentId ?? null,
                  reportId: input.reportId ?? null,
                })),
          });
      } catch (error) {
          this.logger.error(`Failed to notify moderators about ${input.type}`, error);   // the report must be saved even if the notification fails
      }
  }
}
