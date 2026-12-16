import type { Role } from "./user";

export type ReportType = "COMMENT" | "POEM" | "USER";
export type ReportStatus = "open" | "resolved";
export type ReportResolution = "DISMISSED" | "CONTENT_REMOVED" | "USER_BANNED";
export type ResolveAction = "DISMISS" | "REMOVE_CONTENT" | "BAN_USER";
export type ModerationAction = "BAN_USER" | "UNBAN_USER" | "CHANGE_ROLE" | "DISMISS_REPORT" | "REMOVE_CONTENT";

export interface UserPreview {
  id: string;
  username: string;
  displayName: string | null;
}

/** Жалоба в списке модератора — ответ `GET /reports` (REPORT_INCLUDE в reports.service.ts) */
export interface ModerationReport {
  id: string;
  type: ReportType;
  reason: string;
  createdAt: string;
  resolvedAt: string | null;
  resolution: ReportResolution | null;
  reporter: UserPreview;
  targetUser: UserPreview & {
    avatarUrl: string | null;
    role: Role;
    bannedAt: string | null;
  };
  /** null — комментарий удалён (или жалоба не на комментарий) */
  comment: { id: string; content: string; author: UserPreview } | null;
  /** У жалобы на комментарий — стих, под которым он */
  poem: { id: string; title: string; status: string } | null;
  resolvedBy: { id: string; username: string } | null;
}

/** Запись журнала модерации — ответ `GET /moderation/log` */
export interface ModerationLogItem {
  id: string;
  action: ModerationAction;
  details: string | null;
  createdAt: string;
  reportId: string | null;
  actor: UserPreview;
  /** null — пользователя удалили */
  targetUser: UserPreview | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** Пользователь в поиске модератора — ответ `GET /admin/users` */
export interface AdminUser {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: Role;
  bannedAt: string | null;
  createdAt: string;
  poemsCount: number;
  /** Сколько жалоб подано на этого пользователя (на него самого, его стихи и комментарии) */
  reportsCount: number;
}
