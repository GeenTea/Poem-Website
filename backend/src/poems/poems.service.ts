import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePoemDto } from './dto/create-poem.dto';
import { UpdatePoemDto } from './dto/update-poem.dto';
import { Prisma, type Role } from '../../generated/prisma/client';
import { ModerationLogService } from 'src/moderation/moderation-log.service';
import {
  assertCanModerateContent,
  isStaff,
} from 'src/moderation/content-hierarchy';

// Poem shape returned by all endpoints (PoemDto on the frontend)
const poemPublicSelect = {
  id: true,
  title: true,
  content: true,
  status: true,
  viewCount: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  hiddenById: true, // who hid it (null = not hidden)
  hiddenAt: true,

  author: {
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarUrl: true,
    },
  },

  tags: {
    select: {
      tag: { select: { name: true, slug: true } },
    },
  },

  _count: {
    // Banned users' comments are hidden, so they're excluded from the count too
    select: {
      likes: true,
      comments: { where: { author: { bannedAt: null } } },
    },
  },
} satisfies Prisma.PoemSelect;

// Minimal fields needed for permission and state checks
const poemAccessSelect = {
  id: true,
  title: true, // for the moderation log
  authorId: true,
  author: { select: { role: true } }, // for the "who can moderate whose content" hierarchy
  status: true,
  hiddenById: true,
  publishedAt: true,
} satisfies Prisma.PoemSelect;

@Injectable()
export class PoemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moderationLog: ModerationLogService,
  ) {}

  async create(dto: CreatePoemDto, authorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const tagIds = await this.resolveTagIds(tx, dto.tagSlugs ?? []);

      return tx.poem.create({
        data: {
          title: dto.title,
          content: dto.content,
          status: dto.status,
          authorId,
          // Publishing right away, so set the publish date
          publishedAt: dto.status === 'PUBLISHED' ? new Date() : null,
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
        select: poemPublicSelect,
      });
    });
  }

  async update(id: string, dto: UpdatePoemDto, userId: string) {
    const poem = await this.findAccessOr404(id);

    if (poem.authorId !== userId) {
      throw new ForbiddenException('Only the author can edit this poem');
    }

    // A hidden poem can be edited (text, tags), but it can only return to the feed through unhide
    if (dto.status !== undefined && poem.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Cannot change the status of a hidden poem — unhide it first',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const tagIds = dto.tagSlugs
        ? await this.resolveTagIds(tx, dto.tagSlugs)
        : undefined;

      return tx.poem.update({
        where: { id },
        data: {
          title: dto.title,
          content: dto.content,
          status: dto.status,
          // First publication sets the date; republishing keeps it
          ...(dto.status === 'PUBLISHED' &&
            !poem.publishedAt && { publishedAt: new Date() }),
          // tagSlugs given: replace the whole tag set
          ...(tagIds && {
            tags: {
              deleteMany: {},
              create: tagIds.map((tagId) => ({ tagId })),
            },
          }),
        },
        select: poemPublicSelect,
      });
    });
  }

  async hide(id: string, userId: string) {
    const poem = await this.findAccessOr404(id);
    const isAuthor = poem.authorId === userId;

    // Someone else's poem: moderator/admin only, and only per the hierarchy (same as bans)
    if (!isAuthor) {
      const actorRole = await this.getRole(userId);
      if (!isStaff(actorRole)) {
        throw new ForbiddenException('You cannot hide this poem');
      }
      assertCanModerateContent(actorRole, poem.author.role);
    }
    if (poem.status === 'DRAFT') {
      throw new BadRequestException('A draft cannot be hidden');
    }
    if (poem.status === 'ARCHIVED') {
      throw new ConflictException('This poem is already hidden');
    }

    return this.prisma.$transaction(async (tx) => {
      const hidden = await tx.poem.update({
        where: { id },
        data: { status: 'ARCHIVED', hiddenById: userId, hiddenAt: new Date() },
        select: poemPublicSelect,
      });
      // The author hiding their own poem isn't moderation, so no log entry
      if (!isAuthor) {
        await this.moderationLog.record(
          {
            action: 'REMOVE_CONTENT',
            actorId: userId,
            targetUserId: poem.authorId,
            details: `Hid poem "${poem.title}" (${id})`,
          },
          tx,
        );
      }
      return hidden;
    });
  }

  async unhide(id: string, userId: string) {
    const poem = await this.findAccessOr404(id);
    const isAuthor = poem.authorId === userId;

    // Hidden = ARCHIVED and we know who hid it
    if (poem.status !== 'ARCHIVED' || !poem.hiddenById) {
      if (!isAuthor && !isStaff(await this.getRole(userId))) {
        throw new ForbiddenException('You cannot unhide this poem');
      }
      throw new ConflictException('This poem is not hidden');
    }
    const hiddenByAuthor = poem.hiddenById === poem.authorId;

    if (isAuthor) {
      // An author can restore only what they hid themselves; moderator-hidden poems only by another moderator/admin
      // (even if the author is a moderator, or they could undo an admin's decision about their own poem)
      if (!hiddenByAuthor) {
        throw new ForbiddenException('This poem was hidden by a moderator');
      }
    } else {
      const actorRole = await this.getRole(userId);
      if (!isStaff(actorRole)) {
        throw new ForbiddenException('You cannot unhide this poem');
      }
      // A moderator doesn't publish what the author hid themselves
      if (hiddenByAuthor) {
        throw new ForbiddenException('This poem was hidden by its author');
      }
      assertCanModerateContent(actorRole, poem.author.role);
    }

    return this.prisma.$transaction(async (tx) => {
      const restored = await tx.poem.update({
        where: { id },
        data: {
          status: 'PUBLISHED',
          hiddenById: null,
          hiddenAt: null,
          // Keep publishedAt; if it's somehow missing, set it now
          ...(!poem.publishedAt && { publishedAt: new Date() }),
        },
        select: poemPublicSelect,
      });
      // The enum has no "restore content" action (and no migration for one), so use REMOVE_CONTENT with an explanation
      if (!isAuthor) {
        await this.moderationLog.record(
          {
            action: 'REMOVE_CONTENT',
            actorId: userId,
            targetUserId: poem.authorId,
            details: `Unhid poem "${poem.title}" (${id})`,
          },
          tx,
        );
      }
      return restored;
    });
  }

  async findMine(userId: string) {
    return this.prisma.poem.findMany({
      where: { authorId: userId },
      orderBy: { updatedAt: 'desc' },
      select: poemPublicSelect,
    });
  }

  async findPrivate(id: string, userId: string) {
    const poem = await this.prisma.poem.findUnique({
      where: { id },
      select: poemPublicSelect,
    });

    // Authors see any of their own poems; moderators/admins see only hidden ones (to review them).
    // Everyone else gets 404, not 403, so we don't reveal that the draft exists.
    if (poem) {
      if (poem.author.id === userId) return poem;
      if (poem.status === 'ARCHIVED' && (await this.isModerator(userId)))
        return poem;
    }
    throw new NotFoundException(`Poem with id ${id} not found`);
  }

  async findAll(tag?: string, q?: string, author?: string) {
    const search = q?.trim();

    return this.prisma.poem.findMany({
      where: {
        status: 'PUBLISHED',
        // Banned authors' poems are hidden (data untouched, unbanning restores everything)
        author: { bannedAt: null, ...(author && { username: author }) },
        ...(tag && {
          tags: {
            some: {
              tag: { slug: tag },
            },
          },
        }),
        ...(search && {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { content: { contains: search, mode: 'insensitive' } },
            { author: { username: { contains: search, mode: 'insensitive' } } },
            {
              author: {
                displayName: { contains: search, mode: 'insensitive' },
              },
            },
          ],
        }),
      },

      orderBy: {
        publishedAt: 'desc',
      },

      select: poemPublicSelect,
    });
  }

  // Public poem page: drafts, hidden poems and poems by banned authors are not served
  async findOne(id: string) {
    const poem = await this.prisma.poem.findFirst({
      where: { id, status: 'PUBLISHED', author: { bannedAt: null } },
      select: poemPublicSelect,
    });
    if (!poem) {
      throw new NotFoundException(`Poem with id ${id} not found`);
    }
    return poem;
  }

  async delete(id: string, userId: string) {
    const poem = await this.findAccessOr404(id);
    const isAuthor = poem.authorId === userId;

    if (!isAuthor) {
      const actorRole = await this.getRole(userId);
      if (actorRole !== 'ADMIN') {
        throw new ForbiddenException(
          'Only the author or an admin can delete this poem',
        );
      }
      // Another admin's poem can be deleted only by that admin
      assertCanModerateContent(actorRole, poem.author.role);
    }

    return this.prisma.$transaction(async (tx) => {
      const deleted = await tx.poem.delete({ where: { id } });
      if (!isAuthor) {
        await this.moderationLog.record(
          {
            action: 'REMOVE_CONTENT',
            actorId: userId,
            targetUserId: poem.authorId,
            details: `Deleted poem "${poem.title}" (${id})`,
          },
          tx,
        );
      }
      return deleted;
    });
  }

  private async findAccessOr404(id: string) {
    const poem = await this.prisma.poem.findUnique({
      where: { id },
      select: poemAccessSelect,
    });
    if (!poem) {
      throw new NotFoundException(`Poem with id ${id} not found`);
    }
    return poem;
  }

  // The role isn't in the JWT, so read it from the DB (role changes then apply immediately, no re-login)
  private async getRole(userId: string): Promise<Role | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return user?.role ?? null;
  }

  private async isModerator(userId: string): Promise<boolean> {
    return isStaff(await this.getRole(userId));
  }

  // slug -> id. New tags are not created: an unknown slug gives 400
  private async resolveTagIds(
    tx: Prisma.TransactionClient,
    slugs: string[],
  ): Promise<string[]> {
    if (slugs.length === 0) return [];

    const tags = await tx.tag.findMany({
      where: { slug: { in: slugs } },
      select: { id: true, slug: true },
    });

    if (tags.length !== slugs.length) {
      const known = new Set(tags.map((t) => t.slug));
      const unknown = slugs.filter((s) => !known.has(s));
      throw new BadRequestException(`Unknown tags: ${unknown.join(', ')}`);
    }
    return tags.map((t) => t.id);
  }
}
