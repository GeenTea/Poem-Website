import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { getAuthorProfile, getFollowList, getViewerFollowingIds, type FollowListKind } from "@/lib/poems";
import { getCurrentUser } from "@/lib/auth";
import { ApiError } from "@/lib/poem-api";
import { Avatar } from "@/components/ui/Avatar";
import { FollowButton } from "@/components/authors/FollowButton";
import { formatCount } from "@/lib/utils";
import type { AuthorProfile } from "@/types/user";

// Общая страница для /authors/[username]/followers и /following:
// обе страницы отличаются только тем, какой список показать (kind).

const card = "auth-card rounded-[28px] bg-[var(--glass)]";

const TABS: { kind: FollowListKind; label: string; empty: string }[] = [
  { kind: "followers", label: "Followers", empty: "No followers yet." },
  { kind: "following", label: "Following", empty: "Not following anyone yet." },
];

/** Профиль или 404 (несуществующий автор) */
async function loadProfile(username: string): Promise<AuthorProfile> {
  try {
    return await getAuthorProfile(username);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

/** Заголовок вкладки: «Followers · Clara Wren». Запрос профиля мемоизируется вместе со страницей */
export async function followListMetadata(username: string, kind: FollowListKind): Promise<Metadata> {
  const label = TABS.find((t) => t.kind === kind)!.label;
  try {
    const profile = await getAuthorProfile(username);
    return { title: `${label} · ${profile.displayName || profile.username}` };
  } catch {
    return { title: "Author not found" };
  }
}

export async function FollowListPage({ username, kind }: { username: string; kind: FollowListKind }) {
  const [profile, viewer] = await Promise.all([loadProfile(username), getCurrentUser()]);

  // Список и «на кого подписан зритель» — параллельно; гостю второе не нужно
  const [people, viewerFollowing] = await Promise.all([
    getFollowList(profile.id, kind),
    viewer ? getViewerFollowingIds(viewer.id) : Promise.resolve(new Set<string>()),
  ]);

  const name = profile.displayName || profile.username;
  const base = `/authors/${profile.username}`;
  const counts: Record<FollowListKind, number> = {
    followers: profile.stats.followers,
    following: profile.stats.following,
  };
  const empty = TABS.find((t) => t.kind === kind)!.empty;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <Link
        href={base}
        className="focus-ring inline-flex items-center gap-1.5 rounded-full text-sm text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to profile
      </Link>

      <section aria-labelledby="follow-list-title" className={`${card} mt-4 p-5 sm:p-7`}>
        <h1 id="follow-list-title" className="font-serif text-3xl leading-tight text-ink">
          {name}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">@{profile.username}</p>

        {/* Вкладки-ссылки. replace — переключение вкладок не засоряет историю «Назад» */}
        <nav aria-label="Connections" className="mt-5 flex gap-2">
          {TABS.map((tab) => {
            const active = tab.kind === kind;
            return (
              <Link
                key={tab.kind}
                href={`${base}/${tab.kind}`}
                replace
                aria-current={active ? "page" : undefined}
                className={`focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-berry text-white" : "glass-pill text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label} <span className={active ? "text-white/80" : ""}>{formatCount(counts[tab.kind])}</span>
              </Link>
            );
          })}
        </nav>

        {people.length === 0 ? (
          <p className="mt-8 py-6 text-center text-sm text-ink-muted">{empty}</p>
        ) : (
          <ul className="mt-5 divide-y divide-[var(--glass-border)]">
            {people.map((person) => {
              const personName = person.displayName || person.username;
              const isViewer = viewer?.id === person.id;
              return (
                <li key={person.id} className="flex items-center gap-3 py-3">
                  <Link
                    href={`/authors/${person.username}`}
                    className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-2xl"
                  >
                    <Avatar src={person.avatarUrl} name={personName} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{personName}</span>
                      <span className="block truncate text-sm text-ink-muted">@{person.username}</span>
                    </span>
                  </Link>

                  {/* Себе не подписываемся; гость — Follow ведёт на вход и обратно сюда */}
                  {isViewer ? (
                    <span className="shrink-0 text-xs text-ink-muted">You</span>
                  ) : viewer ? (
                    <div className="shrink-0">
                      <FollowButton authorId={person.id} initialFollowing={viewerFollowing.has(person.id)} />
                    </div>
                  ) : (
                    <Link
                      href={`/login?next=${encodeURIComponent(`${base}/${kind}`)}`}
                      className="focus-ring shrink-0 rounded-full bg-berry px-5 py-2 text-sm font-medium text-white transition hover:brightness-110"
                    >
                      Follow
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
