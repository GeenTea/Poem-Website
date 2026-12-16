import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import * as argon2 from 'argon2';
import { PoemStatus } from 'generated/prisma/enums';
import { BadRequestException } from '@nestjs/common';
import { mkdir, writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  AVATARS_DIR,
  AVATAR_URL_PREFIX,
  ownAvatarPath,
} from 'src/common/uploads';
import { normalizeEmail } from 'src/common/email';

// Что можно отдавать о пользователе наружу (без email и passwordHash)
const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  bio: true,
  avatarUrl: true,
} as const;

/** Загруженный файл из multer (memoryStorage) — нужные нам поля */
export interface UploadedImage {
  buffer: Buffer;
  size: number;
  mimetype: string;
}

/** Определяет тип картинки по сигнатуре файла. Не картинка → null */
function detectImageType(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'png';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'webp';
  return null;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    const hashedPassword = await argon2.hash(dto.password);

    return this.prisma.user.create({
      data: {
        username: dto.username,
        email: normalizeEmail(dto.email),
        passwordHash: hashedPassword,
        displayName: dto.displayName,
      },
    });
  }

  /**
   * Пользователь по email без учёта регистра. Новые адреса хранятся в нижнем регистре,
   * но старые записи могли сохраниться как есть — сначала точное совпадение, потом любое.
   */
  async findByEmail(email: string) {
    const normalized = normalizeEmail(email);
    return (
      (await this.prisma.user.findUnique({ where: { email: normalized } })) ??
      this.prisma.user.findFirst({
        where: { email: { equals: normalized, mode: 'insensitive' } },
        orderBy: { createdAt: 'asc' },
      })
    );
  }

  // ==================== Свой профиль (/users/me) ====================

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: dto.displayName,
        // '' → null: пользователь стёр bio
        bio: dto.bio === undefined ? undefined : dto.bio || null,
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  /**
   * Сохраняет новый аватар. Тип проверяем по первым байтам файла (сигнатуре),
   * а не по заголовку Content-Type — его клиент может подделать.
   */
  async updateMyAvatar(userId: string, file: UploadedImage | undefined) {
    if (!file) throw new BadRequestException('Choose an image file');

    const ext = detectImageType(file.buffer);
    if (!ext)
      throw new BadRequestException('Only JPG, PNG or WebP images are allowed');

    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });
    if (!current) throw new NotFoundException('User not found');

    await mkdir(AVATARS_DIR, { recursive: true });
    const fileName = `${userId}-${randomBytes(6).toString('hex')}.${ext}`;
    await writeFile(join(AVATARS_DIR, fileName), file.buffer);

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: AVATAR_URL_PREFIX + fileName },
      select: PUBLIC_USER_SELECT,
    });

    // Старый аватар удаляем, только если это файл этого пользователя (имя начинается
    // с его id), а не внешняя ссылка и не чужой файл
    const oldPath = ownAvatarPath(current.avatarUrl, userId);
    if (oldPath) {
      await unlink(oldPath).catch(() => undefined);
    }

    return user;
  }

  async getProfile(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        displayName: true,
        bio: true,
        avatarUrl: true,
        createdAt: true,
        bannedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User dont exist');
    }

    // Забаненный: профиль-заглушка «This account has been suspended» — без стихов и счётчиков.
    // Причину бана и дату наружу не отдаём (это для модераторов).
    const { bannedAt, ...profile } = user;
    if (bannedAt) {
      return {
        ...profile,
        bio: null, // bio — тоже контент пользователя, скрываем вместе со стихами
        suspended: true,
        stats: { poems: 0, likes: 0, followers: 0, following: 0 },
      };
    }

    // Считаем явно. В схеме имена связей перевёрнуты: User.follower — это «на кого Я
    // подписан», а User.following — «кто подписан на МЕНЯ». Через _count легко перепутать.
    const [poems, likes, followers, following] = await this.prisma.$transaction(
      [
        this.prisma.poem.count({
          where: { authorId: user.id, status: PoemStatus.PUBLISHED },
        }),
        // Лайки на опубликованных стихах автора
        this.prisma.like.count({
          where: { poem: { authorId: user.id, status: PoemStatus.PUBLISHED } },
        }),
        // Забаненных в списках подписок не показываем — и не считаем
        this.prisma.follow.count({
          where: { followingId: user.id, follower: { bannedAt: null } },
        }), // подписаны на него
        this.prisma.follow.count({
          where: { followerId: user.id, following: { bannedAt: null } },
        }), // он подписан
      ],
    );

    return {
      ...profile,
      suspended: false,
      stats: { poems, likes, followers, following },
    };
  }
}
