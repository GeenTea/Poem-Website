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

/** Report in the moderator's list: response of `GET /reports` (REPORT_INCLUDE in reports.service.ts) */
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
  /** null if the comment was deleted (or the report isn't about a comment) */
  comment: { id: string; content: string; author: UserPreview } | null;
  /** For a comment report, the poem it belongs to */
  poem: { id: string; title: string; status: string } | null;
  resolvedBy: { id: string; username: string } | null;
}

/** Moderation log entry: response of `GET /moderation/log` */
export interface ModerationLogItem {
  id: string;
  action: ModerationAction;
  details: string | null;
  createdAt: string;
  reportId: string | null;
  actor: UserPreview;
  /** null if the user was deleted */
  targetUser: UserPreview | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** User in the moderator's search: response of `GET /admin/users` */
export interface AdminUser {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: Role;
  bannedAt: string | null;
  createdAt: string;
  poemsCount: number;
  /** Number of reports filed against this user (the user, their poems and comments) */
  reportsCount: number;
}
