import { IsIn } from 'class-validator';
import { Role } from 'generated/prisma/client';

export const ASSIGNABLE_ROLES = [Role.USER, Role.MODERATOR] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export class ChangeRoleDto {
    @IsIn(ASSIGNABLE_ROLES)
    role!: AssignableRole;
}