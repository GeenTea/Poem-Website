"use client";

import { useState } from "react";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ReportDialog } from "@/components/poems/ReportDialog";
import { reportsApi } from "@/lib/reports-api";

type Props = {
  userId: string;
  username: string;
  /** Имя для заголовка окна */
  name: string;
  /** Описание профиля — показываем в окне как цитату, чтобы было видно, о ком речь */
  bio: string | null;
};

/**
 * Меню «⋯» на странице автора с пунктом «Report user».
 * Страница показывает его только вошедшим и не на своём профиле.
 * После успешной жалобы пункт становится «Reported» и больше не нажимается.
 */
export function ReportUserMenu({ userId, username, name, bio }: Props) {
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(false);

  // Вызывается окном. Ошибку не ловим — её покажет само окно
  async function submit(reason: string) {
    await reportsApi.create("USER", userId, reason);
    setOpen(false);
    setReported(true);
  }

  return (
    <>
      <ActionMenu
        label="Profile actions"
        items={[
          {
            label: reported ? "Reported" : "Report user",
            onSelect: () => setOpen(true),
            danger: true,
            disabled: reported,
          },
        ]}
      />

      {open && (
        <ReportDialog
          title={`Report ${name}`}
          quote={bio || `@${username}`}
          authorName={`@${username}`}
          onSubmit={submit}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
