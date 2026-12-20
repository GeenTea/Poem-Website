"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { moderationApi } from "@/lib/moderation-client-api";
import type { ReportType, ResolveAction } from "@/types/moderation";
import { ResolveDialog } from "./ResolveDialog";

type Props = {
  reportId: string;
  type: ReportType;
  targetName: string;
  /** Whether the author can be banned: the server page decides from viewer and target roles */
  canBan: boolean;
};

const buttonBase =
  "focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/** Resolution buttons for an open report; each opens a confirmation dialog */
export function ReportActions({ reportId, type, targetName, canBan }: Props) {
  const router = useRouter();
  const [action, setAction] = useState<ResolveAction | null>(null);

  async function confirm(note: string) {
    if (!action) return;
    await moderationApi.resolveReport(reportId, action, note || undefined);
    setAction(null);
    router.refresh(); // the server page reloads the list and the report moves to Resolved
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setAction("DISMISS")} className={`${buttonBase} glass-pill text-ink hover:text-ink`}>
        Dismiss
      </button>
      {/* A user report has no content to remove, only a ban */}
      {type !== "USER" && (
        <button
          type="button"
          onClick={() => setAction("REMOVE_CONTENT")}
          className={`${buttonBase} glass-pill text-berry`}
        >
          Remove content
        </button>
      )}
      {canBan && (
        <button
          type="button"
          onClick={() => setAction("BAN_USER")}
          className={`${buttonBase} bg-berry text-white hover:brightness-110`}
        >
          Ban user
        </button>
      )}

      {action && (
        <ResolveDialog
          action={action}
          targetName={targetName}
          contentLabel={type === "POEM" ? "poem" : "comment"}
          onConfirm={confirm}
          onClose={() => setAction(null)}
        />
      )}
    </div>
  );
}
