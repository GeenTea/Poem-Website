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

// Форма стиха, которую отдают все эндпоинты (на фронте это PoemDto)
const poemPublicSelect = {
  id: true,
  title: true,
  content: true,
  status: true,
  viewCount: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  hiddenById: true, // кто скрыл (null — не скрыт)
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
    // Комментарии забаненных скрыты — и в счётчике их не учитываем
    select: {
      likes: true,
      comments: { where: { author: { bannedAt: null } } },
    },
  },
} satisfies Prisma.PoemSelect;

// Минимум полей, нужный для проверок прав и состояния
const poemAccessSelect = {
  id: true,
  title: true, // для записи в журнал модерации
  authorId: true,
  author: { select: { role: true } }, // иерархия «кто над чьим контентом»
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
          // Публикуем сразу — фиксируем дату публикации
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

    // Скрытый стих можно править (текст, теги), но вернуть его в ленту — только через unhide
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
          // Первая публикация — ставим дату; при повторной публикации она сохраняется
          ...(dto.status === 'PUBLISHED' &&
            !poem.publishedAt && { publishedAt: new Date() }),
          // Передали tagSlugs — заменяем набор тегов целиком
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

    // Чужой стих — только модератор/админ и только по иерархии (как у бана)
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
      // Автор скрыл сам — это не модерация, в журнал не пишем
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

    // Скрытый = ARCHIVED + известно, кто скрыл
    if (poem.status !== 'ARCHIVED' || !poem.hiddenById) {
      if (!isAuthor && !isStaff(await this.getRole(userId))) {
        throw new ForbiddenException('You cannot unhide this poem');
      }
      throw new ConflictException('This poem is not hidden');
    }
    const hiddenByAuthor = poem.hiddenById === poem.authorId;

    if (isAuthor) {
      // Автор возвращает только то, что скрыл сам; скрытое модератором — только другой модератор/админ
      // (даже если автор сам модератор: иначе он отменил бы решение админа над своим стихом)
      if (!hiddenByAuthor) {
        throw new ForbiddenException('This poem was hidden by a moderator');
      }
    } else {
      const actorRole = await this.getRole(userId);
      if (!isStaff(actorRole)) {
        throw new ForbiddenException('You cannot unhide this poem');
      }
      // Скрытое самим автором модератор не публикует за него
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
          // publishedAt сохраняем; если его почему-то нет — ставим сейчас
          ...(!poem.publishedAt && { publishedAt: new Date() }),
        },
        select: poemPublicSelect,
      });
      // Отдельного действия «вернуть контент» в enum нет (без миграции) — REMOVE_CONTENT + пояснение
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

    // Автор видит любой свой стих; модератор/админ — только скрытые (чтобы их проверить).
    // Во всех остальных случаях 404, а не 403 — не выдаём, что такой черновик существует.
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
        // Стихи забаненных авторов скрыты (данные не трогаем — разбан всё вернёт)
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

  // Публичная страница стиха: черновики, скрытые и стихи забаненных авторов не отдаём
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
      // Стих другого админа удаляет только он сам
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

  // Роли нет в JWT — читаем из БД (так смена роли действует сразу, без перелогина)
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

  // slug → id. Новые теги не создаём: неизвестный slug → 400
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
