"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/types/user";

type RoleButtonProps = {
  userId: string;
  isModerator: boolean;
};

/**
 * Назначить / снять модератора (только для админа, страница Team).
 * Роль не храним в состоянии: после router.refresh() сервер сам пришлёт новое isModerator.
 */
export function RoleButton({ userId, isModerator }: RoleButtonProps) {
  const router = useRouter();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleRole() {
    setError(null);
    // Снятие роли — спрашиваем ДО запроса: «Отмена» должна отменять само действие
    if (isModerator && !confirm("Remove the moderator role from this user?")) return;

    const nextRole: Exclude<Role, "ADMIN"> = isModerator ? "USER" : "MODERATOR";
    setPending(true);

    try {
      const response = await fetch(`/api/admin/users/${userId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });

      if (!response.ok) {
        throw new Error(`Failed to update user role: ${response.status}`);
      }

      router.refresh();
    } catch {
      setError("Could not change the role. Try again.");
    } finally {
      setPending(false);
    }
  }

  const label = isModerator ? "Remove moderator" : "Make moderator";

  return (
    <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        onClick={toggleRole}
        disabled={pending}
        className={
          isModerator
            ? "glass-pill focus-ring whitespace-nowrap rounded-full px-5 py-2 text-sm font-medium text-berry transition-colors hover:bg-berry/10 disabled:opacity-60"
            : "focus-ring whitespace-nowrap rounded-full bg-berry px-5 py-2 text-sm font-medium text-white shadow-(--glass-highlight) transition hover:brightness-110 disabled:opacity-60"
        }
      >
        {label}
      </button>
      {error && (
        <p role="alert" className="text-xs text-berry">
          {error}
        </p>
      )}
    </div>
  );
}
