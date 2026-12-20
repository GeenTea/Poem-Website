import { basename, join } from 'path';

// Folder for uploaded files: backend/uploads (the server runs from the backend folder).
// Served statically at /uploads/... (see main.ts).
export const UPLOADS_DIR = join(process.cwd(), 'uploads');
export const AVATARS_DIR = join(UPLOADS_DIR, 'avatars');

// Public path stored in the DB: /uploads/avatars/<file>
export const AVATAR_URL_PREFIX = '/uploads/avatars/';

/**
 * Disk path of a user's avatar file, only if the file is definitely theirs: it's in our folder
 * and named `${userId}-<random>.<ext>` (as UsersService.updateMyAvatar names it).
 * A foreign or forged avatarUrl returns null, and such a file must never be deleted.
 */
export function ownAvatarPath(
  avatarUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!avatarUrl?.startsWith(AVATAR_URL_PREFIX)) return null;

  const fileName = basename(avatarUrl);
  if (
    !fileName.startsWith(`${userId}-`) ||
    !/^[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(fileName)
  )
    return null;

  return join(AVATARS_DIR, fileName);
}
