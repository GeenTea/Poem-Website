"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/types/user";

// The Role item (/moderation/team) is hidden until that page exists, to avoid a 404.
// Flip to true once the page is ready.
const SHOW_USERS_TAB = true;
const SHOW_TEAM_TAB = true;

const TABS = [
  { href: "/moderation/reports", label: "Reports", adminOnly: false, visible: true },
  { href: "/moderation/users", label: "Users", adminOnly: false, visible: SHOW_USERS_TAB },
  { href: "/moderation/log", label: "Log", adminOnly: true, visible: true },
  { href: "/moderation/team", label: "Team", adminOnly: true, visible: SHOW_TEAM_TAB },
];

/**
 * Moderation section menu. Client component: the active item comes from the URL (layout doesn't get it).
 * Phone: horizontal row of pills, scrolls inside the card on overflow.
 * lg+: vertical centered list in a lighter inner card.
 */
export function ModerationTabs({ role }: { role: Role }) {
  const pathname = usePathname();
  const tabs = TABS.filter((t) => t.visible && (!t.adminOnly || role === "ADMIN"));

  return (
    <nav
      aria-label="Moderation sections"
      className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:mt-10 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-[20px] lg:border lg:border-[var(--glass-border)] lg:bg-surface-strong lg:p-3 lg:shadow-[var(--glass-highlight)]"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`focus-ring shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors lg:rounded-2xl lg:py-3 lg:text-center lg:text-lg ${
              active
                ? "bg-berry/10 text-berry"
                : "bg-surface-strong text-ink-muted hover:bg-[var(--glass-hover)] hover:text-ink lg:bg-transparent lg:hover:bg-[var(--glass-hover)]"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
