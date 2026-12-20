// Client API for moderation (browser). The token is added by the app/api/[...path] proxy.
import type { ResolveAction } from "@/types/moderation";

export const NOTE_MAX_LENGTH = 500;
/** Ban reason: required, 1-500 chars (BanUserDto on the backend) */
export const BAN_REASON_MAX_LENGTH = 500;

export class ModerationRequestError extends Error {
  constructor(
    public status: number,
    /** Error text from the backend (NestJS message), if any */
    public serverMessage?: string,
  ) {
    super(`Moderation request failed with status ${status}`);
  }
}

/** Failed response -> ModerationRequestError with the backend's text, if there is one */
async function throwIfFailed(res: Response) {
  if (res.ok) return;
  const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message : undefined;
  throw new ModerationRequestError(res.status, message);
}

export const moderationApi = {
  /** POST /reports/:id/resolve { action, note? } */
  async resolveReport(id: string, action: ResolveAction, note?: string) {
    const res = await fetch(`/api/reports/${encodeURIComponent(id)}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note ? { action, note } : { action }),
    });
    await throwIfFailed(res);
  },

  /** POST /admin/users/:id/ban { reason } */
  async banUser(id: string, reason: string) {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/ban`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    await throwIfFailed(res);
  },

  /** DELETE /admin/users/:id/ban */
  async unbanUser(id: string) {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/ban`, { method: "DELETE" });
    await throwIfFailed(res);
  },
};

/** User-friendly error text for the report review dialogs */
export function moderationErrorMessage(error: unknown) {
  if (error instanceof ModerationRequestError) {
    if (error.status === 400) return "This action isn't available for this report.";
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.status === 403) {
      return error.serverMessage?.includes("yourself")
        ? "You can't resolve a report about yourself."
        : "You don't have permission to do this.";
    }
    if (error.status === 404) return "This report no longer exists.";
    if (error.status === 409) return "Someone has already resolved this report.";
  }
  return "Something went wrong. Please try again.";
}

/** User-friendly error text for the ban / unban dialogs (codes come from AdminBansService) */
export function banErrorMessage(error: unknown, action: "ban" | "unban") {
  if (error instanceof ModerationRequestError) {
    if (error.status === 400) {
      return error.serverMessage?.includes("yourself")
        ? `You can't ${action} yourself.`
        : "Please enter a reason (up to 500 characters).";
    }
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.status === 403) return `You don't have permission to ${action} this user.`;
    if (error.status === 404) return "This user no longer exists.";
    if (error.status === 409) {
      return action === "ban" ? "This user is already banned." : "This user is no longer banned.";
    }
  }
  return "Something went wrong. Please try again.";
}
