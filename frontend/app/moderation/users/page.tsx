import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { searchUsers } from "@/lib/moderation-api";
import { formatCount, formatRelativeDate } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { SearchIcon } from "@/components/ui/icons";
import { Pagination } from "@/components/moderation/Pagination";
import { UserActions } from "@/components/moderation/UserActions";
import type { AdminUser } from "@/types/moderation";
import { isModerator, type User } from "@/types/user";

export const metadata = { title: "Users · Moderation" };

const badge = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium";

// Light row card inside the sand section card (same style as Reports and Log)
const rowCard = "min-w-0 rounded-2xl bg-surface-strong p-4 sm:p-6";

const joinedFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });

/** List URL with search. Empty query and first page are left out of the URL */
function usersHref(q: string, page = 1) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/moderation/users?${query}` : "/moderation/users";
}

/**
 * Whether the viewer can ban/unban the user. Mirrors the backend rules
 * (AdminBansService.assertCanModerate) so we don't show a button that would return 403:
 * yourself: no; ADMIN: nobody; MODERATOR: admin only; USER: moderator and admin.
 */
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
            {user.bannedAt && (
              <span className={`${badge} bg-berry/15 text-berry`} title={new Date(user.bannedAt).toLocaleString("en-US")}>
                Banned {formatRelativeDate(user.bannedAt)}
              </span>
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
        // Narrow screens: button under the name (indented past the avatar); wide: on the right
        <div className="shrink-0 pl-12 sm:pl-0">
          <UserActions userId={user.id} targetName={name} banned={Boolean(user.bannedAt)} />
        </div>
      )}
    </li>
  );
}

// Users: search by name / username / email, ban and unban. Query and page live in the URL.
export default async function ModerationUsersPage(props: PageProps<"/moderation/users">) {
  const [viewer, searchParams] = await Promise.all([getCurrentUser(), props.searchParams]);
  // Check here too: Next renders layout and page in parallel (see reports/page.tsx)
  if (!viewer || !isModerator(viewer)) notFound();

  const q = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
  const pageNumber = Number(searchParams.page);
  const page = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;

  const { items, total, limit } = await searchUsers({ q, page });

  return (
    <div>
      {/* GET form: next/form navigates to /moderation/users?q=... without a full page reload */}
      <Form action="/moderation/users" role="search" className="relative">
        <label htmlFor="users-search" className="sr-only">
          Search users
        </label>
        <input
          id="users-search"
          name="q"
          type="search"
          defaultValue={q}
          placeholder={viewer.role === "ADMIN" ? "Search by name, username or email…" : "Search by name or username…"}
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
        {plural(total, "user")}
        {q && <> matching “{q}”</>}
      </p>

      {items.length === 0 ? (
        <p className="mt-6 break-words py-6 text-center text-sm text-ink-muted">
          {page > 1 && total > 0 ? (
            // Page is past the end of the list (old link): send to the first page
            <Link href={usersHref(q)} className="focus-ring rounded text-berry hover:underline">
              Back to the first page
            </Link>
          ) : q ? (
            <>No users match “{q}”.</>
          ) : (
            "No users yet."
          )}
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4 lg:mt-8 lg:gap-6">
          {items.map((user) => (
            <UserRow key={user.id} user={user} viewer={viewer} />
          ))}
        </ul>
      )}

      <Pagination page={page} total={total} limit={limit} hrefFor={(n) => usersHref(q, n)} />
    </div>
  );
}
