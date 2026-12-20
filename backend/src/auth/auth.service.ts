import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { UsersService } from 'src/users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { randomBytes, createHash } from 'node:crypto';
import type { ClientInfo } from './client-info';
import { ACCOUNT_SUSPENDED } from './account-suspended';

// How long a session (and its refresh token) lives
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const INVALID_CREDENTIALS = 'Invalid email or password';

// Hash of a random password with the same argon2 params as real ones (m=64 MB, t=3, p=4):
// verifying against it takes as long as a normal login
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,p=4,t=3$rZVRLHK3I6eQbohqiimWLw$YZViuLJ1ps2qK9Suj8vOMUuL03UATKTe7yjzYq1T0xE';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async register(dto: RegisterDto, client: ClientInfo) {
    const existingUser = await this.usersService.findByEmail(dto.email);

    if (existingUser) {
      throw new ConflictException('This email is exist');
    }

    // A taken username used to fail in the DB with a 500, so check up front and answer 409
    const usernameTaken = await this.prisma.user.findUnique({
      where: { username: dto.username },
      select: { id: true },
    });
    if (usernameTaken) {
      throw new ConflictException('This username is already taken');
    }

    const user = await this.usersService.create(dto);

    const { session, refreshToken } = await this.createSession(user.id, client);

    const accessToken = this.createAccessToken(user.id, session.id);

    return {
      refreshToken,
      accessToken,
    };
  }

  async login(dto: LoginDto, client: ClientInfo) {
    const user = await this.usersService.findByEmail(dto.email);

    // If the user doesn't exist we still verify the password (against the dummy hash);
    // otherwise the response would be noticeably faster and reveal that the account doesn't exist.
    // Same message in both cases.
    const isPasswordValid = await argon2.verify(
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
      dto.password,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    // Check the ban only after the password, otherwise the response would reveal
    // that the account exists and is banned
    if (user.bannedAt) {
      throw new ForbiddenException(ACCOUNT_SUSPENDED);
    }

    const { session, refreshToken } = await this.createSession(user.id, client);

    const accessToken = this.createAccessToken(user.id, session.id);

    return {
      accessToken,
      refreshToken,
    };
  }

  async logout(userId: string, sessionId: string) {
    await this.prisma.session.update({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    return {
      message: 'Logged out successfully',
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        username: true,
        email: true,
        role: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /**
   * New accessToken for the refreshToken's session.
   * The refresh token is NOT rotated: browsers often fire several requests at once, and with rotation
   * the second one would carry the already-invalidated old token and the user would get logged out.
   * Safety relies on the token living in an httpOnly cookie for 30 days and on sessions being
   * revocable (logout, "log out other devices", password change).
   */
  async refresh(refreshToken: string) {
    const session = await this.prisma.session.findFirst({
      where: {
        refreshTokenHash: hashToken(refreshToken),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true, user: { select: { bannedAt: true } } },
    });

    if (!session) {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }

    // Sessions are revoked on ban; this check is just a safety net
    if (session.user.bannedAt) {
      throw new ForbiddenException(ACCOUNT_SUSPENDED);
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date() },
    });

    return { accessToken: this.createAccessToken(session.userId, session.id) };
  }

  /** New session plus a token pair, same as login. Used after a password change */
  async issueTokens(userId: string, client: ClientInfo) {
    const { session, refreshToken } = await this.createSession(userId, client);
    const accessToken = this.createAccessToken(userId, session.id);
    return { accessToken, refreshToken };
  }

  private createAccessToken(userId: string, sessionId: string): string {
    return this.jwtService.sign({
      sub: userId,
      sessionId,
    });
  }

  private async createSession(userId: string, client: ClientInfo) {
    const refreshToken = randomBytes(64).toString('base64url');

    const refreshTokenHash = hashToken(refreshToken);

    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash,
        expiresAt,
        userAgent: client.userAgent,
        ip: client.ip,
      },
    });

    return {
      refreshToken,
      session,
    };
  }
}
