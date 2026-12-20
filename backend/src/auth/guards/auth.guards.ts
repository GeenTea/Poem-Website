import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from 'src/prisma/prisma.service';
import type { JwtPayload } from '../types/request-with-user';
import { ACCOUNT_SUSPENDED } from '../account-suspended';
import { JWT_ALGORITHM } from 'src/common/jwt-secret';

// Update lastUsedAt at most once per 5 minutes, otherwise every request would write to the DB
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException();
    }

    let payload: JwtPayload;
    try {
      // Pin the algorithm explicitly (as in AuthModule): HS256 only
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        algorithms: [JWT_ALGORITHM],
      });
    } catch {
      throw new UnauthorizedException();
    }

    // The signature isn't enough: the token lives an hour, but the session may have been closed earlier
    // (logout, "log out other devices", password change), so we check the session in the DB.
    const session = payload.sessionId
      ? await this.prisma.session.findUnique({
          where: { id: payload.sessionId },
          select: {
            userId: true,
            revokedAt: true,
            expiresAt: true,
            lastUsedAt: true,
            user: { select: { bannedAt: true } },
          },
        })
      : null;

    const now = Date.now();
    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt ||
      session.expiresAt.getTime() <= now
    ) {
      throw new UnauthorizedException();
    }

    // A ban revokes all sessions, so a banned user normally never gets this far.
    // The check is defense in depth.
    if (session.user.bannedAt) {
      throw new ForbiddenException(ACCOUNT_SUSPENDED);
    }

    if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      // Don't wait for the DB: it shouldn't slow down the user's request
      this.prisma.session
        .update({
          where: { id: payload.sessionId },
          data: { lastUsedAt: new Date(now) },
        })
        .catch((error) =>
          this.logger.warn(`Failed to update lastUsedAt: ${error}`),
        );
    }

    request['user'] = payload;
    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];

    return type === 'Bearer' ? token : undefined;
  }
}
