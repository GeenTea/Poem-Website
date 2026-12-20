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

// What can be exposed about a user (no email or passwordHash)
const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  bio: true,
  avatarUrl: true,
} as const;

/** Uploaded file from multer (memoryStorage): the fields we need */
export interface UploadedImage {
  buffer: Buffer;
  size: number;
  mimetype: string;
}

/** Detects the image type from the file signature. Not an image gives null */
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
   * Case-insensitive lookup by email. New addresses are stored lowercase,
   * but old rows may be stored as-is, so try an exact match first, then any.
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

  // Own profile (/users/me)

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: dto.displayName,
        // '' -> null: the user cleared their bio
        bio: dto.bio === undefined ? undefined : dto.bio || null,
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  /**
   * Saves a new avatar. The type is checked by the file's first bytes (signature),
   * not by the Content-Type header, which a client can forge.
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

    // Delete the old avatar only if it's this user's file (name starts
    // with their id), not an external link or someone else's file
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

    // Banned user: placeholder profile "This account has been suspended", no poems or counts.
    // The ban reason and date aren't exposed (those are for moderators).
    const { bannedAt, ...profile } = user;
    if (bannedAt) {
      return {
        ...profile,
        bio: null, // bio is user content too, hidden along with the poems
        suspended: true,
        stats: { poems: 0, likes: 0, followers: 0, following: 0 },
      };
    }

    // Counted explicitly. In the schema the relation names are inverted: User.follower means "who I
    // follow" and User.following means "who follows ME". Easy to mix up via _count.
    const [poems, likes, followers, following] = await this.prisma.$transaction(
      [
        this.prisma.poem.count({
          where: { authorId: user.id, status: PoemStatus.PUBLISHED },
        }),
        // Likes on the author's published poems
        this.prisma.like.count({
          where: { poem: { authorId: user.id, status: PoemStatus.PUBLISHED } },
        }),
        // Banned users are not shown in follow lists and not counted
        this.prisma.follow.count({
          where: { followingId: user.id, follower: { bannedAt: null } },
        }), // the user's followers
        this.prisma.follow.count({
          where: { followerId: user.id, following: { bannedAt: null } },
        }), // users they follow
      ],
    );

    return {
      ...profile,
      suspended: false,
      stats: { poems, likes, followers, following },
    };
  }
}
