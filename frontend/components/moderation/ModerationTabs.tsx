"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/types/user";

// Вкладки Users и Team появятся позже (docs/plans/moderation-admin-plan.md, части G и E) —
// пока страниц нет, ссылки скрыты, чтобы не вести на 404. Готова страница → поставить true.
const SHOW_USERS_TAB = false;
const SHOW_TEAM_TAB = false;

const TABS = [
  { href: "/moderation/reports", label: "Reports", adminOnly: false, visible: true },
  { href: "/moderation/users", label: "Users", adminOnly: false, visible: SHOW_USERS_TAB },
  { href: "/moderation/team", label: "Team", adminOnly: true, visible: SHOW_TEAM_TAB },
  { href: "/moderation/log", label: "Log", adminOnly: true, visible: true },
];

/** Вкладки раздела модерации. Клиентский — активную вкладку узнаём по адресу (layout его не получает) */
export function ModerationTabs({ role }: { role: Role }) {
  const pathname = usePathname();
  const tabs = TABS.filter((t) => t.visible && (!t.adminOnly || role === "ADMIN"));

  return (
    <nav aria-label="Moderation sections" className="mt-5 flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              active ? "bg-berry text-white" : "glass-pill text-ink-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
