import { Injectable, CanActivate, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PrismaService } from 'src/prisma/prisma.service'; 
import { RequestWithUser } from 'src/auth/types/request-with-user';
import { Role } from 'generated/prisma/client';

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(
        private reflector: Reflector,
        private prisma: PrismaService, // used to check the role against the DB
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        // Roles required by the @Roles(...) decorator
        const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        // No roles specified, so no role protection is needed
        if (!requiredRoles) {
            return true;
        }

        // Request object and the user that AuthGuard attached to it
        const request = context.switchToHttp().getRequest<RequestWithUser>();
        const user = request.user;

        if (!user || !user.sub) {
            throw new UnauthorizedException('User is not authenticated');
        }

        // Read the current role from the DB
        const dbUser = await this.prisma.user.findUnique({
            where: { id: user.sub },
            select: { role: true },
        });

        if (!dbUser) {
            throw new ForbiddenException('User not found in the database');
        }

        // Is the user's role in the allowed list?
        const hasRole = requiredRoles.includes(dbUser.role);

        if (!hasRole) {
            throw new ForbiddenException('Not enough permissions to access this resource');
        }

        return true;
    }
}