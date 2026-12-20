import Link from "next/link";
import { notFound } from "next/navigation";
import { getIsLiked, getPoemForViewer } from "@/lib/poems";
import { LikeButton } from "@/components/poems/LikeButton";
import { getCurrentUser } from "@/lib/auth";
import type { User } from "@/types/user";
import type { Poem } from "@/types/poem";
import { ApiError } from "@/lib/poem-api";
import { TagBadge } from "@/components/ui/TagBadge";
import { Avatar } from "@/components/ui/Avatar";
import { CommentSection } from "@/components/poems/CommentSection";
import { ShareButton } from "@/components/poems/ShareButton";
import { ReportPoemButton } from "@/components/poems/ReportPoemButton";
import { PoemActions } from "@/components/poems/PoemActions";
import { formatCount, formatRelativeDate } from "@/lib/utils";
import { Metadata } from "next/dist/lib/metadata/types/metadata-interface";

// Fields that may be missing from the Poem type. Drop this type if they exist in types/user.ts.
type AuthorExtras = {
  bio?: string | null;
  followersCount?: number;
};

type MorePoem = {
  id: string;
  title: string;
  likes: number;
  label?: string; // genre or first tag
};

const card =
  "auth-card rounded-[28px] bg-[var(--glass)]";

export async function generateMetadata(props: PageProps<"/poems/[id]">): Promise<Metadata> {
  const { id } = await props.params;

  try {
    const poem = await getPoemForViewer(id);
    return {
      title: poem.title,
      // Description for search engines and link previews: the poem's first line
      description: poem.text.split("\n")[0]?.slice(0, 160),
    };
  } catch {
    // Poem missing or not accessible: the page itself will show notFound(),
    // so just use a neutral title here
    return { title: "Poem not found" };
  }
}


export default async function PoemPage(props: PageProps<"/poems/[id]">) {
  const { id } = await props.params;

  let poem;
  try {
    // Published: everyone; draft/hidden: the author (hidden also moderators)
    poem = await getPoemForViewer(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const author = poem.author as typeof poem.author & AuthorExtras;
  const firstName = author.displayName.split(" ")[0];

  const publishedDate = new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(poem.publishedAt));

  // Current user from the httpOnly cookie; null for guests (read-only)
  const viewer: User | null = await getCurrentUser();

  const isPublished = poem.status === "PUBLISHED";
  const isAuthor = viewer?.id === author.id;
  // Filled heart: ask the backend only for signed-in users and only for published poems
  const isLiked = viewer && isPublished ? await getIsLiked(poem.id) : false;
  const hiddenByModerator = poem.status === "ARCHIVED" && poem.hiddenById !== author.id;

  // TODO: more poems by this author, e.g. getPoems({ author: author.username, limit: 3 })
  // minus the current one. Until then the "More from" card stays hidden.
  const morePoems: MorePoem[] = [];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0">
          <article className={`${card} px-6 py-9 sm:px-12 sm:py-12`}>
            {!isPublished && (
              <StatusBanner
                poemId={poem.id}
                status={poem.status}
                isAuthor={isAuthor}
                hiddenByModerator={hiddenByModerator}
              />
            )}

            <header>
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-berry">
                  Poem · {poem.readingMinutes} min read
                </p>
                {/* "..." menu (Edit / Hide / Unhide) decides on its own what to show this user */}
                <div className="-mr-2 -mt-2">
                  <PoemActions
                    poem={{
                      id: poem.id,
                      status: poem.status,
                      hiddenById: poem.hiddenById,
                      authorId: author.id,
                    }}
                    viewer={viewer}
                  />
                </div>
              </div>

              <h1 className="mt-4 text-balance font-serif text-4xl leading-tight text-ink sm:text-5xl">
                {poem.title}
              </h1>

              <p className="mt-4 font-serif text-lg italic text-ink-muted">
                by{" "}
                <Link
                  href={`/authors/${author.username}`}
                  className="focus-ring rounded transition-colors hover:text-ink"
                >
                  {author.displayName}
                </Link>
                <span aria-hidden> · </span>
                <time dateTime={poem.publishedAt} title={publishedDate}>
                  {formatRelativeDate(poem.publishedAt)}
                </time>
              </p>
            </header>

            <hr className="my-8 border-0 border-t border-leaf/40" />

            <div className="whitespace-pre-line break-words px-1 font-serif poem-text text-ink sm:px-2">
              {poem.text}
            </div>

            {poem.tags.length > 0 && (
              <ul className="mt-10 flex flex-wrap gap-2">
                {poem.tags.map((tag) => (
                  <li key={tag.slug}>
                    <TagBadge tag={tag} />
                  </li>
                ))}
              </ul>
            )}

            <hr className="my-7 border-0 border-t border-leaf/40" />

            <footer className="flex flex-wrap gap-3">
              {/* Only published poems can be liked; drafts/hidden ones show just the count */}
              {isPublished ? (
                <LikeButton
                  poemId={poem.id}
                  initialLiked={isLiked}
                  initialCount={poem.stats.likes}
                  signedIn={!!viewer}
                />
              ) : (
                <span className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-ink">
                  <HeartIcon className="h-4 w-4 text-berry" />
                  {formatCount(poem.stats.likes)} likes
                </span>
              )}
              {/* Sharing and reporting only make sense for published poems */}
              {isPublished && <ShareButton title={poem.title} />}
              {/* Only signed-in users can report, and not their own poem */}
              {isPublished && viewer && !isAuthor && (
                <ReportPoemButton
                  poemId={poem.id}
                  title={poem.title}
                  excerpt={poem.text.split("\n").slice(0, 4).join("\n")}
                  authorName={author.displayName}
                />
              )}
            </footer>
          </article>

          {/* The comments API only works for published poems */}
          {isPublished && (
            <CommentSection
              poemId={poem.id}
              initialCount={poem.stats.comments}
              viewer={viewer}
            />
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <section className={`${card} p-6`}>
            <Link
              href={`/authors/${author.username}`}
              className="focus-ring flex items-center gap-3 rounded-2xl"
            >
              <Avatar src={author.avatarUrl} name={author.displayName} />
              <span className="min-w-0">
                <span className="block truncate font-serif text-xl text-ink">
                  {author.displayName}
                </span>
                <span className="block truncate text-xs text-ink-muted">
                  @{author.username}
                </span>
              </span>
            </Link>

            {author.bio && (
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">{author.bio}</p>
            )}

            {/* TODO: Follow button once a follow endpoint exists */}
            <Link
              href={`/authors/${author.username}`}
              className="glass-pill focus-ring mt-5 flex w-full items-center justify-center rounded-full px-4 py-2.5 text-sm font-medium text-ink"
            >
              View profile
              {typeof author.followersCount === "number" &&
                ` · ${formatCount(author.followersCount)}`}
            </Link>
          </section>

          {morePoems.length > 0 && (
            <section className={`${card} p-6`}>
              <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-ink-muted">
                More from {firstName}
              </h2>
              <ul className="mt-3 space-y-1">
                {morePoems.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/poems/${p.id}`}
                      className="focus-ring block rounded-xl px-2 py-2 transition-colors hover:bg-[var(--glass-hover)]"
                    >
                      <span className="block font-serif text-lg text-ink">{p.title}</span>
                      <span className="block text-xs text-ink-muted">
                        {formatCount(p.likes)} likes
                        {p.label && ` · ${p.label}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}

/** Banner above the title for drafts and hidden poems */
function StatusBanner({
  poemId,
  status,
  isAuthor,
  hiddenByModerator,
}: {
  poemId: string;
  status: Poem["status"];
  isAuthor: boolean;
  hiddenByModerator: boolean;
}) {
  const isDraft = status === "DRAFT";
  const text = isDraft
    ? "Draft — only you can see it."
    : isAuthor && hiddenByModerator
      ? "Hidden by a moderator. Only moderators can bring it back."
      : "Hidden — only you and moderators can see it.";

  return (
    <div
      role="status"
      className={`mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border px-4 py-3 text-sm ${
        isDraft
          ? "border-leaf/50 bg-leaf/10 text-leaf-deep"
          : "border-berry/30 bg-berry/10 text-berry"
      }`}
    >
      <span>
        <span className="mr-2 text-xs font-medium uppercase tracking-[0.18em]">
          {isDraft ? "Draft" : "Hidden"}
        </span>
        {text}
      </span>
      {isDraft && isAuthor && (
        <Link
          href={`/poems/${poemId}/edit`}
          className="focus-ring rounded-full font-medium underline underline-offset-4 hover:text-ink"
        >
          Continue editing
        </Link>
      )}
    </div>
  );
}

function HeartIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10Z"
      />
    </svg>
  );
}