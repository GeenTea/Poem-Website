import { searchUsers } from "@/lib/moderation-api";
import { Avatar } from "@/components/ui/Avatar";
import { getCurrentUser } from "@/lib/auth";
import { notFound } from "next/navigation";
import Link from "next/link";
import Form from "next/form";
import { formatCount } from "@/lib/utils";
import type { AdminUser } from "@/types/moderation";
import type { User } from "@/types/user";
import { RoleButton } from "@/components/moderation/RoleButton";
import { Pagination } from "@/components/moderation/Pagination";
import { SearchIcon } from "@/components/ui/icons";

export const metadata = { title: "Team · Moderation" };

const badge = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium";

const rowCard = "min-w-0 rounded-2xl bg-surface-strong p-4 sm:p-6";

const joinedFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" })

function teamHref(q: string, page = 1) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return query ? `/moderation/team?${query}` : "/moderation/team";
}

function canModerate(viewer: User, target: AdminUser) {
  if (target.id === viewer.id) return false;
  if (target.role === "ADMIN") return false;
  if (target.role === "MODERATOR") return viewer.role === "ADMIN";
  return true;
}

function plural(count: number, word: string) {
  return `${formatCount(count)} ${count === 1 ? word : `${word}s`}`;
}

function UserRow({ user, viewer }: { user: AdminUser; viewer: User }) {
  const name = user.displayName || user.username;

  return (
    <li className={`${rowCard} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
      <div className="flex min-w-0 items-start gap-3">
        <Link href={`/authors/${user.username}`} className="focus-ring shrink-0 rounded-full">
          <Avatar src={user.avatarUrl} name={name} size="lg" className="max-sm:size-9 max-sm:text-sm" />
        </Link>
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={`/authors/${user.username}`}
              className="focus-ring min-w-0 truncate rounded text-sm font-medium text-ink hover:text-berry hover:underline sm:text-base"
            >
              {name}
            </Link>
            {user.role !== "USER" && (
              <span className={`${badge} glass-pill text-ink`}>{user.role === "ADMIN" ? "Admin" : "Moderator"}</span>
            )}
          </div>
          <p className="truncate text-xs text-ink-muted">@{user.username}</p>
          <p className="mt-1 text-xs text-ink-muted">
            {plural(user.poemsCount, "poem")}
            {" · "}
            <span className={user.reportsCount > 0 ? "text-berry" : undefined}>{plural(user.reportsCount, "report")}</span>
            {" · "}
            <time dateTime={user.createdAt}>Joined {joinedFormat.format(new Date(user.createdAt))}</time>
          </p>
        </div>
      </div>

      {canModerate(viewer, user) && (
        <RoleButton userId={user.id} isModerator={user.role === "MODERATOR"} />
      )}
    </li>
  );
}


export default async function TeamPage(props: PageProps<"/moderation/team">) {
    const [viewer, searchParams] = await Promise.all([getCurrentUser(), props.searchParams]);
    if (viewer?.role !== "ADMIN") notFound();

    const q = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
    const pageNumber = Number(searchParams.page);
    const page = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;

    // Без поиска — только команда (модераторы и админы). С поиском — все пользователи,
    // чтобы найти человека и назначить его модератором
    const { items, total, limit } = await searchUsers({ q, page, roles: q ? undefined : ["MODERATOR", "ADMIN"] });
    
    return (
        <div>
      <Form action="/moderation/team" role="search" className="relative">
        <label htmlFor="team-search" className="sr-only">
          Search team members
        </label>
        <input
          id="team-search"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search by name, username or email…"
          className="focus-ring h-12 w-full rounded-full border border-hairline bg-surface-strong pl-5 pr-14 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-[var(--glass-border-strong)]"
        />
        <button
          type="submit"
          aria-label="Search"
          className="focus-ring absolute right-1 top-1 grid size-10 place-items-center rounded-full text-ink-muted transition-colors hover:text-ink"
        >
          <SearchIcon className="size-5" />
        </button>
      </Form>

      <p className="mt-4 px-1 text-sm text-ink-muted">
        {q ? <>{plural(total, "user")} matching “{q}”</> : plural(total, "team member")}
      </p>

      {items.length === 0 ? (
        <p className="mt-6 break-words py-6 text-center text-sm text-ink-muted">
          {page > 1 && total > 0 ? (
            // Страница за пределами списка (старая ссылка): ведём на первую
            <Link href={teamHref(q)} className="focus-ring rounded text-berry hover:underline">
              Back to the first page
            </Link>
          ) : q ? (
            <>No users match “{q}”.</>
          ) : (
            "No moderators yet. Search for a user to appoint one."
          )}
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4 lg:mt-8 lg:gap-6">
          {items.map((user) => (
            <UserRow key={user.id} user={user} viewer={viewer} />
          ))}
        </ul>
      )}

      <Pagination page={page} total={total} limit={limit} hrefFor={(n) => teamHref(q, n)} />
    </div>
  );
}