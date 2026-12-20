import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAuthorProfile, getIsFollowing, getPoems } from "@/lib/poems";
import { getCurrentUser } from "@/lib/auth";
import { ApiError } from "@/lib/poem-api";
import { Avatar } from "@/components/ui/Avatar";
import { PoemCard } from "@/components/poems/PoemCard";
import { FollowButton } from "@/components/authors/FollowButton";
import { ReportUserMenu } from "@/components/authors/ReportUserMenu";
import { formatCount } from "@/lib/utils";
import type { AuthorProfile } from "@/types/user";

const card = "auth-card rounded-[28px] bg-[var(--glass)]";

/** Profile, or 404 for a nonexistent author */
async function loadProfile(username: string): Promise<AuthorProfile> {
  try {
    return await getAuthorProfile(username);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

// Tab title is the author's name. Same request as the page itself;
// Next memoizes it, so the backend is hit once.
export async function generateMetadata(props: PageProps<"/authors/[username]">): Promise<Metadata> {
  const { username } = await props.params;
  try {
    const profile = await getAuthorProfile(username);
    return {
      title: profile.displayName || profile.username,
      description: profile.bio ?? undefined,
    };
  } catch {
    return { title: "Author not found" };
  }
}

export default async function AuthorPage(props: PageProps<"/authors/[username]">) {
  const { username } = await props.params;

  const [profile, viewer] = await Promise.all([loadProfile(username), getCurrentUser()]);

  // Banned author: header and notice only, no poems, stats, Follow or report
  if (profile.suspended) return <SuspendedProfile profile={profile} />;

  const [poems, isFollowing] = await Promise.all([
    getPoems({ author: profile.username }),
    viewer && viewer.id !== profile.id ? getIsFollowing(profile.id) : Promise.resolve(false),
  ]);

  const name = profile.displayName || profile.username;
  const isOwnProfile = viewer?.id === profile.id;
  // Reporting requires being signed in and not reporting yourself
  const canReport = !!viewer && !isOwnProfile;
  const joined = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(
    new Date(profile.createdAt),
  );

  // href makes the tile link to a list (Poems has none, the poems are right below)
  const stats: { label: string; value: number; href?: string }[] = [
    { label: "Poems", value: profile.stats.poems },
    { label: "Followers", value: profile.stats.followers, href: `/authors/${profile.username}/followers` },
    { label: "Following", value: profile.stats.following, href: `/authors/${profile.username}/following` },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 ">
      <section aria-labelledby="author-name" className={`${card} relative p-6 sm:p-8`}>
        {/* "..." menu with Report user: top right, only for signed-in users on someone else's profile */}
        {canReport && (
          <div className="absolute right-3 top-3 sm:right-4 sm:top-4">
            <ReportUserMenu userId={profile.id} username={profile.username} name={name} bio={profile.bio} />
          </div>
        )}

        {/* sm:pr-8 keeps the Follow button from sliding under the "..." menu */}
        <div className={`flex flex-col gap-5 sm:flex-row sm:items-start ${canReport ? "sm:pr-8" : ""}`}>
          <Avatar src={profile.avatarUrl} name={name} size="xl" className="ring-1 ring-[var(--glass-border)]" />

          <div className="min-w-0 flex-1">
            <h1 id="author-name" className="font-serif text-3xl leading-tight text-ink sm:text-4xl">
              {name}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">@{profile.username}</p>

            {profile.bio && (
              <p className="mt-4 max-w-xl font-serif text-lg leading-relaxed text-ink">{profile.bio}</p>
            )}

            <p className="mt-4 flex items-center gap-1.5 text-sm text-ink-muted">
              <CalendarIcon className="h-4 w-4" />
              Joined {joined}
            </p>
          </div>

          {/* Right side: Follow on other profiles, Edit profile on your own, guests get Follow that leads to login */}
          <div className="flex shrink-0 gap-2 sm:flex-col">
            {isOwnProfile ? (
              <Link
                href="/profile/settings"
                className="glass-pill focus-ring rounded-full px-5 py-2 text-center text-sm font-medium text-ink"
              >
                Edit profile
              </Link>
            ) : viewer ? (
              <FollowButton authorId={profile.id} initialFollowing={isFollowing} />
            ) : (
              <Link
                href={`/login?next=${encodeURIComponent(`/authors/${profile.username}`)}`}
                className="focus-ring min-w-28 rounded-full bg-berry px-5 py-2 text-center text-sm font-medium text-white transition hover:brightness-110"
              >
                Follow
              </Link>
            )}
          </div>
        </div>

        <dl className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className={`relative rounded-2xl border border-[var(--glass-border)] bg-surface px-4 py-3 shadow-[var(--glass-highlight)] sm:px-5 sm:py-4 ${
                s.href ? "transition-colors hover:border-[var(--glass-border-strong)] hover:bg-[var(--glass-hover)]" : ""
              }`}
            >
              <dt className="text-[11px] font-medium uppercase tracking-[0.18em] text-ink-muted">
                {s.label}
              </dt>
              <dd className="mt-1 font-serif text-2xl text-ink">
                {s.href ? (
                  // Stretched link: after:absolute inset-0 covers the whole tile,
                  // so the entire tile is clickable while the <dt>/<dd> markup stays valid
                  <Link
                    href={s.href}
                    aria-label={`${formatCount(s.value)} ${s.label.toLowerCase()} — show list`}
                    className="focus-ring rounded after:absolute after:inset-0 after:rounded-2xl after:content-['']"
                  >
                    {formatCount(s.value)}
                  </Link>
                ) : (
                  formatCount(s.value)
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="poems-heading" className="mt-10">
        <h2 id="poems-heading" className="mb-5 font-serif text-2xl text-ink">
          Published poems
        </h2>

        {poems.length === 0 ? (
          <div className={`${card} px-6 py-12 text-center`}>
            <p className="font-serif text-lg italic text-ink-muted">
              {isOwnProfile ? "You haven't published anything yet." : `${name} hasn't published anything yet.`}
            </p>
            {isOwnProfile && (
              <Link
                href="/poems/new"
                className="focus-ring mt-5 inline-flex rounded-full bg-berry px-5 py-2 text-sm font-medium text-white transition hover:brightness-110"
              >
                Write a poem
              </Link>
            )}
          </div>
        ) : (
          // Masonry columns like the feed: cards of different heights leave no gaps
          <div className="columns-1 gap-6 md:columns-2">
            {poems.map((poem) => (
              <div key={poem.id} className="mb-6 break-inside-avoid">
                <PoemCard poem={poem} viewer={viewer} />
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function SuspendedProfile({ profile }: { profile: AuthorProfile }) {
  const name = profile.displayName || profile.username;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 ">
      <section aria-labelledby="author-name" className={`${card} p-6 sm:p-8`}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar src={profile.avatarUrl} name={name} size="xl" className="ring-1 ring-[var(--glass-border)] opacity-60 grayscale" />

          <div className="min-w-0 flex-1">
            <h1 id="author-name" className="font-serif text-3xl leading-tight text-ink sm:text-4xl">
              {name}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">@{profile.username}</p>
          </div>
        </div>

        <div
          role="status"
          className="mt-7 rounded-2xl border border-[var(--glass-border)] bg-surface px-5 py-4 shadow-[var(--glass-highlight)]"
        >
          <p className="font-serif text-lg text-berry">This account has been suspended</p>
          <p className="mt-1 text-sm text-ink-muted">
            Its poems and comments are hidden for violating the community rules.
          </p>
        </div>
      </section>
    </main>
  );
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path strokeLinecap="round" d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}
