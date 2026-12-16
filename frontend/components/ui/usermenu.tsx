"use client"

import { User, isModerator } from "@/types/user"
import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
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
    const pathname = usePathname()
    // Запоминаем, НА КАКОЙ странице меню открыли. Ушли на другую страницу — pathname изменился,
    // и меню считается закрытым само, без эффекта и лишнего setState
    const [openedOn, setOpenedOn] = useState<string | null>(null)
    const isOpen = openedOn === pathname
    const close = () => setOpenedOn(null)
    const menuRef = useRef<HTMLDivElement>(null)

    // Пока меню открыто: клик мимо него или Escape — закрыть
    useEffect(() => {
        if (!isOpen) return
        function onPointerDown(event: PointerEvent) {
            if (!menuRef.current?.contains(event.target as Node)) setOpenedOn(null)
        }
        function onKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") setOpenedOn(null)
        }
        document.addEventListener("pointerdown", onPointerDown)
        document.addEventListener("keydown", onKeyDown)
        return () => {
            document.removeEventListener("pointerdown", onPointerDown)
            document.removeEventListener("keydown", onKeyDown)
        }
    }, [isOpen])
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

            <div ref={menuRef} className="relative">
                <button
                    type="button"
                    onClick={() => setOpenedOn(isOpen ? null : pathname)}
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

                {isOpen && <Panel user={user} onNavigate={close} />}
                <Sidebar user={user} unread={unread} open={isOpen} onClose={close} />
            </div>
        </div>

    )
}

/* User Panel (ПК) */

// onNavigate — закрыть меню по клику на пункт (нужно и когда ссылка ведёт на текущую страницу)
function Panel({ user, onNavigate }: { user: User; onNavigate: () => void }){
  return (
    <div className="bg-menu absolute right-0 top-full mt-2 w-48 rounded-xl p-3 text-sm text-[var(--ink)] shadow-lg hidden md:block">
      <ul className="flex flex-col gap-2">
        <li>
          <Link
            href="/profile"
            onClick={onNavigate}
            className="focus-ring block rounded-md px-3 py-2 transition-colors hover:bg-[var(--glass-hover)]"
          >
            Profile
          </Link>
        </li>
        <li>
          <Link
            href="/my-poems"
            onClick={onNavigate}
            className="focus-ring block rounded-md px-3 py-2 transition-colors hover:bg-[var(--glass-hover)]"
          >
            My poems
          </Link>
        </li>
        <li>
          <Link
            href="/settings"
            onClick={onNavigate}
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
            onClick={onNavigate}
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
