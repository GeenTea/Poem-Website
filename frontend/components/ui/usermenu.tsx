"use client"

import { User, isModerator } from "@/types/user"
import { useState } from "react"
import { LogoutButton } from "./Logoutbutton"
import Link from "next/link"
import { resolveAvatarUrl } from "@/lib/utils"
import Sidebar from "@/components/layout/Sidebar"
import { BellIcon } from "./icons"
import { formatUnread, useUnreadCount } from "@/components/notifications/useUnreadCount"

function getInitials(name: string) {
return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Колокольчик + аватар. Счётчик непрочитанных один на оба, поэтому они в одном компоненте:
 * - ПК (md и шире): колокольчик с числом рядом с аватаром;
 * - телефон: колокольчика нет, о непрочитанных говорит красная точка на аватаре,
 *   а пункт «Notifications» с числом — в боковом меню (Sidebar).
 */
export function UserMenu({ user }: { user: User }){
    const [isOpen, setIsOpen] = useState(false)
    const unread = useUnreadCount()

    const bellLabel = unread > 0 ? `Notifications (${unread} unread)` : "Notifications"

    return(
        <div className="flex items-center gap-3">
            <Link
              href="/notifications"
              aria-label={bellLabel}
              title={bellLabel}
              className="glass-pill focus-ring relative hidden size-10 place-items-center rounded-full text-[var(--ink)] md:grid"
            >
              <BellIcon className="size-[18px]" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-semibold leading-5 text-[var(--accent-ink)]">
                  {formatUnread(unread)}
                </span>
              )}
            </Link>

            <div className="relative">
                <button
                    type="button"
                    onClick={() => setIsOpen(prev => !prev)}
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    aria-label="Account menu"
                    className="focus-ring relative block rounded-full"
                >
                    {/* size-10 — как у остальных кнопок шапки */}
                    {user.avatarUrl ? (
                      <img
                        src={resolveAvatarUrl(user.avatarUrl) ?? undefined}
                        alt=""
                        className="size-10 rounded-full object-cover ring-1 ring-[var(--glass-border)]"
                      />
                    ) : (
                      <span className="grid size-10 place-items-center rounded-full bg-[var(--avatar-bg)] text-xs font-medium text-[var(--ink)] ring-1 ring-[var(--glass-border)]">
                        {getInitials(user.displayName ?? user.username)}
                      </span>
                    )}

                    {/* Только на телефоне: красная точка — есть непрочитанные уведомления */}
                    {unread > 0 && (
                      <span className="absolute -left-0.5 -top-0.5 size-3 rounded-full bg-[var(--accent)] ring-2 ring-[var(--cream)] md:hidden">
                        <span className="sr-only">{`${unread} unread notifications`}</span>
                      </span>
                    )}
                </button>

                {isOpen && <Panel user={user} />}
                <Sidebar user={user} unread={unread} open={isOpen} onClose={() => setIsOpen(false)} />
            </div>
        </div>

    )
}

/* User Panel (ПК) */

function Panel({ user }: { user: User }){
  return (
    <div className="bg-menu absolute right-0 top-full mt-2 w-48 rounded-xl p-3 text-sm text-[var(--ink)] shadow-lg hidden md:block">
      <ul className="flex flex-col gap-2">
        <li>
          <Link
            href="/profile"
            className="focus-ring block rounded-md px-3 py-2 transition-colors hover:bg-[var(--glass-hover)]"
          >
            Profile
          </Link>
        </li>
        <li>
          <Link
            href="/my-poems"
            className="focus-ring block rounded-md px-3 py-2 transition-colors hover:bg-[var(--glass-hover)]"
          >
            My poems
          </Link>
        </li>
        <li>
          <Link
            href="/settings"
            className="focus-ring block rounded-md px-3 py-2 transition-colors hover:bg-[var(--glass-hover)]"
          >
            Settings
          </Link>
        </li>
        {/* Раздел модерации — только модераторам и админам */}
        {isModerator(user) && (
          <li>
            <Link
              href="/moderation"
              className="focus-ring block rounded-md px-3 py-2 transition-colors hover:bg-[var(--glass-hover)]"
            >
              Moderation
            </Link>
          </li>
        )}
        <li className="mt-1 border-t border-[var(--glass-border)] pt-1">
          <LogoutButton className={"focus-ring block w-full rounded-md px-3 py-2 text-left text-[var(--accent)] transition-colors hover:bg-[var(--glass-hover)]"}
          />
        </li>
      </ul>
    </div>
  );
}
