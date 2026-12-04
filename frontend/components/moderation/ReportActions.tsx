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
  /** Можно ли забанить автора: решает сервер-страница по роли зрителя и цели */
  canBan: boolean;
};

const buttonBase =
  "focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/** Кнопки решения по открытой жалобе. Каждая открывает окно подтверждения */
export function ReportActions({ reportId, type, targetName, canBan }: Props) {
  const router = useRouter();
  const [action, setAction] = useState<ResolveAction | null>(null);

  async function confirm(note: string) {
    if (!action) return;
    await moderationApi.resolveReport(reportId, action, note || undefined);
    setAction(null);
    router.refresh(); // серверная страница перезагрузит список — жалоба уйдёт в Resolved
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setAction("DISMISS")} className={`${buttonBase} glass-pill text-ink hover:text-ink`}>
        Dismiss
      </button>
      {/* У жалобы на пользователя нечего удалять — только бан */}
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
