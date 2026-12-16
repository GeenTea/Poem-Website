"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { moderationApi } from "@/lib/moderation-client-api";
import { BanDialog } from "./BanDialog";

type Props = {
  userId: string;
  targetName: string;
  /** Забанен ли сейчас: решает, какую кнопку показать — Ban или Unban */
  banned: boolean;
};

const buttonBase =
  "focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Кнопка бана / разбана в строке пользователя. Рендерится только если зрителю это действие
 * разрешено (решает сервер-страница по ролям), сама права не проверяет.
 */
export function UserActions({ userId, targetName, banned }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const mode = banned ? "unban" : "ban";

  async function confirm(reason: string) {
    if (banned) await moderationApi.unbanUser(userId);
    else await moderationApi.banUser(userId, reason);
    setOpen(false);
    router.refresh(); // серверная страница перезагрузит список — бейдж Banned появится / пропадёт
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${buttonBase} ${banned ? "glass-pill text-ink" : "bg-berry text-white hover:brightness-110"}`}
      >
        {banned ? "Unban" : "Ban"}
      </button>

      {open && <BanDialog mode={mode} targetName={targetName} onConfirm={confirm} onClose={() => setOpen(false)} />}
    </>
  );
}
