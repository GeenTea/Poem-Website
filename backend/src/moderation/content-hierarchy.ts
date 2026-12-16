import { ForbiddenException } from '@nestjs/common';
import type { Role } from 'generated/prisma/client';

/**
 * Правила «кто над чьим контентом» — те же, что у бана (AdminBansService):
 * модератор скрывает/удаляет контент только USER; админ — USER и MODERATOR;
 * контент ADMIN не трогает никто, кроме самого автора (автор сюда не попадает — его проверяют раньше).
 */
const CAN_MODERATE_CONTENT_OF: Record<Role, Role[]> = {
  ADMIN: ['USER', 'MODERATOR'],
  MODERATOR: ['USER'],
  USER: [],
};

export function isStaff(role: Role | null | undefined): boolean {
  return role === 'MODERATOR' || role === 'ADMIN';
}

/** 403, если actorRole не может модерировать контент автора с ролью authorRole */
export function assertCanModerateContent(
  actorRole: Role | null | undefined,
  authorRole: Role | null | undefined,
) {
  // Автора нет (удалён) — защищать некого, достаточно быть модератором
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

/** Короткая выдержка текста для журнала (details) */
export function excerpt(text: string, max = 120): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
}
