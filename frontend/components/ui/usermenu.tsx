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
 * Bell + avatar. They share one unread count, so they live in one component:
 * - desktop (md+): bell with a count next to the avatar;
 * - phone: no bell; a red dot on the avatar signals unread,
 *   and the "Notifications" item with its count is in the sidebar.
 */
export function UserMenu({ user }: { user: User }){
    const pathname = usePathname()
    // Remember WHICH page the menu was opened on. If the pathname changes,
    // the menu counts as closed, with no effect or extra setState
    const [openedOn, setOpenedOn] = useState<string | null>(null)
    const isOpen = openedOn === pathname
    const close = () => setOpenedOn(null)
    const menuRef = useRef<HTMLDivElement>(null)

    // While open: a click outside or Escape closes it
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
                    {/* size-10 matches the other header buttons */}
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

                    {/* Phone only: red dot when there are unread notifications */}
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

/* User panel (desktop) */

// onNavigate closes the menu on item click (needed even when the link points to the current page)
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
        {/* Moderation section: moderators and admins only */}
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
