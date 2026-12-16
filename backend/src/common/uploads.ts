import { basename, join } from 'path';

// Папка для загруженных файлов: backend/uploads (сервер запускается из папки backend).
// Раздаётся как статика по адресу /uploads/... (см. main.ts).
export const UPLOADS_DIR = join(process.cwd(), 'uploads');
export const AVATARS_DIR = join(UPLOADS_DIR, 'avatars');

// Публичный путь, который хранится в БД: /uploads/avatars/<file>
export const AVATAR_URL_PREFIX = '/uploads/avatars/';

/**
 * Путь к файлу аватара пользователя на диске — только если файл точно его: лежит в нашей папке
 * и назван `${userId}-<случайное>.<ext>` (так его называет UsersService.updateMyAvatar).
 * Чужой или подставленный avatarUrl → null, такой файл удалять нельзя.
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
