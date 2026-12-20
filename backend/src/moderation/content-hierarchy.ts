import { ForbiddenException } from '@nestjs/common';
import type { Role } from 'generated/prisma/client';

/**
 * Who can moderate whose content, same rules as for bans (AdminBansService):
 * a moderator hides/deletes content of USER only; an admin of USER and MODERATOR;
 * nobody touches ADMIN content except its own author (authors are checked earlier and never get here).
 */
const CAN_MODERATE_CONTENT_OF: Record<Role, Role[]> = {
  ADMIN: ['USER', 'MODERATOR'],
  MODERATOR: ['USER'],
  USER: [],
};

export function isStaff(role: Role | null | undefined): boolean {
  return role === 'MODERATOR' || role === 'ADMIN';
}

/** 403 if actorRole can't moderate content by an author with authorRole */
export function assertCanModerateContent(
  actorRole: Role | null | undefined,
  authorRole: Role | null | undefined,
) {
  // No author (deleted): nobody to protect, being a moderator is enough
  const allowed = actorRole ? CAN_MODERATE_CONTENT_OF[actorRole] : [];
  if (
    !actorRole ||
    (authorRole ? !allowed.includes(authorRole) : !isStaff(actorRole))
  ) {
    throw new ForbiddenException(
      authorRole === 'ADMIN'
        ? "An administrator's content cannot be moderated"
        : "You cannot moderate this user's content",
    );
  }
}

/** Short excerpt of text for the log (details) */
export function excerpt(text: string, max = 120): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
}
