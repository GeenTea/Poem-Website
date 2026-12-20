// Server-only module: importing it from a client component fails the build with a clear error
import "server-only";

// Server-side moderation requests (Server Components): with the cookie token, no caching.
// Mutations from the browser live in lib/moderation-client-api.ts.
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

/** GET /moderation/log?page=&limit= (admin only) */
export function fetchModerationLog(page: number) {
  const params = new URLSearchParams({ page: String(page), limit: String(MODERATION_PAGE_SIZE) });
  return moderationRequest<Paginated<ModerationLogItem>>(`/moderation/log?${params}`);
}

/**
 * GET /admin/users?q=&page=&limit= - user search (MODERATOR, ADMIN), newest first.
 * q matches username, displayName and email case-insensitively; empty q returns everyone.
 * Don't send an empty string: the backend answers `q=` with a 400.
 * limit is capped at 50 by the backend.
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
