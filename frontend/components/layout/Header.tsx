import Link from "next/link";
import { UserMenu } from "../ui/usermenu";
import { HeaderSearch } from "./HeaderSearch";
import { FeatherIcon, PencilIcon } from "../ui/icons";
import { User } from "@/types/user";

type HeaderProps = {
  user?: User | null;
};

// Пока на телефоне открыт поиск (у формы есть data-open), остальные элементы шапки прячутся,
// а поле занимает всю ширину. group/nav — на <nav>, has-[...] — «если внутри есть такая форма».
const hideWhileSearching = "max-sm:group-has-[form[data-open]]/nav:hidden";

export function Header({ user }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-5">
      <nav className="glass-bar group/nav mx-auto flex max-w-6xl items-center gap-3 rounded-2xl px-3 py-2.5 sm:gap-6 sm:px-4 sm:py-3">
        {/* Логотип. min-w-0 + truncate: на узком экране название сжимается, а не выталкивает кнопки */}
        <Link
          href="/"
          className={`focus-ring flex min-w-0 items-center gap-3 rounded-xl ${hideWhileSearching}`}
        >
          <span className="logo-mark grid size-10 shrink-0 place-items-center rounded-full">
            <FeatherIcon className="size-[18px] text-[var(--leaf-deep)]" />
          </span>
          <span className="truncate font-serif text-lg tracking-wide text-[var(--ink)] sm:text-xl">
            Poem Nest
          </span>
        </Link>

        {/* Действия справа */}
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3 max-sm:group-has-[form[data-open]]/nav:flex-1">
          <HeaderSearch />

          {user ? (
            <>
              <Link
                href="/poems/new"
                aria-label="Write a poem"
                className={`glass-pill focus-ring flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-sm text-[var(--ink)] sm:px-4 ${hideWhileSearching}`}
              >
                <PencilIcon className="size-[18px] text-[var(--accent)]" />
                <span className="hidden sm:inline">Write</span>
              </Link>

              {/* Колокольчик (только ПК) и аватар — внутри UserMenu: у них общий счётчик уведомлений */}
              <div className={`shrink-0 ${hideWhileSearching}`}>
                <UserMenu user={user} />
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className={`focus-ring flex h-10 shrink-0 items-center rounded-full bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 ${hideWhileSearching}`}
            >
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}

export default Header;
