// Модуль только для сервера: импорт из клиентского компонента сломает сборку с понятной ошибкой
import "server-only";

// Серверные запросы модерации (Server Components): с токеном из cookie и без кэша.
// Изменения из браузера — в lib/moderation-client-api.ts.
import { getAccessToken } from "@/lib/auth";
import { requestBackendHeaders } from "@/lib/backend-request-headers";
import { ApiError } from "@/lib/poem-api";
import type {
  AdminUser,
  ModerationLogItem,
  ModerationReport,
  Paginated,
  ReportStatus,
  ReportType,
} from "@/types/moderation";
import type { Role } from "@/types/user";

const API_URL = process.env.API_URL ?? "http://localhost:3001";

async function moderationRequest<T>(path: string): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new ApiError(401, `API ${path} requires a token`);

  const res = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, ...(await requestBackendHeaders()) },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new ApiError(res.status, `API ${path} response ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const MODERATION_PAGE_SIZE = 20;

/** GET /reports?status=&type=&page=&limit= */
export function fetchReports({ status, type, page }: { status: ReportStatus; type?: ReportType; page: number }) {
  const params = new URLSearchParams({ status, page: String(page), limit: String(MODERATION_PAGE_SIZE) });
  if (type) params.set("type", type);
  return moderationRequest<Paginated<ModerationReport>>(`/reports?${params}`);
}

/** GET /moderation/log?page=&limit= — только админ */
export function fetchModerationLog(page: number) {
  const params = new URLSearchParams({ page: String(page), limit: String(MODERATION_PAGE_SIZE) });
  return moderationRequest<Paginated<ModerationLogItem>>(`/moderation/log?${params}`);
}

/**
 * GET /admin/users?q=&page=&limit= — поиск пользователей (MODERATOR, ADMIN), новые сверху.
 * q ищет по username, displayName и email без учёта регистра; пустой q — все пользователи.
 * Пустую строку не отправляем: бэкенд отвечает на `q=` ошибкой 400.
 * limit — не больше 50 (ограничение бэкенда).
 */
export function searchUsers({
  q,
  roles,
  page = 1,
  limit = MODERATION_PAGE_SIZE,
}: { q?: string; roles?: Role[]; page?: number; limit?: number } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  const query = q?.trim();
  if (query) params.set("q", query);
  if (roles?.length) params.set("roles", roles.join(","));
  return moderationRequest<Paginated<AdminUser>>(`/admin/users?${params}`);
}
