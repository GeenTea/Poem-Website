"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { moderationApi } from "@/lib/moderation-client-api";
import { BanDialog } from "./BanDialog";

type Props = {
  userId: string;
  targetName: string;
  /** Whether the user is currently banned: decides between Ban and Unban */
  banned: boolean;
};

const buttonBase =
  "focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Ban / unban button in a user row. Rendered only if the viewer may do this
 * (the server page decides from roles); it doesn't check permissions itself.
 */
export function UserActions({ userId, targetName, banned }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const mode = banned ? "unban" : "ban";

  async function confirm(reason: string) {
    if (banned) await moderationApi.unbanUser(userId);
    else await moderationApi.banUser(userId, reason);
    setOpen(false);
    router.refresh(); // the server page reloads the list; the Banned badge appears / disappears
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
