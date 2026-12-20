import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isModerator } from "@/types/user";
import { Avatar } from "@/components/ui/Avatar";
import { ModerationTabs } from "@/components/moderation/ModerationTabs";

export const metadata = { title: "Moderation" };

// Sand-colored section card: opaque background, so no backdrop-blur (cheaper on phones)
const card = "min-w-0 rounded-[28px] border border-[var(--glass-border)] bg-sand shadow-[var(--shadow-glass)]";

// Moderation section: MODERATOR and ADMIN only. Everyone else (and guests) gets a 404 as if it didn't exist.
// Admin-only tabs (Log) re-check the role on their own pages.
//
// Layout: on wide screens (lg+) two cards side by side, viewer profile and menu on the left,
// tab content on the right. On phones the left card collapses into a header above the content.
export default async function ModerationLayout({ children }: LayoutProps<"/moderation">) {
  const user = await getCurrentUser();
  if (!user || !isModerator(user)) notFound();

  const name = user.displayName || user.username;

  return (
    <main className="px-3 py-5 sm:px-6 sm:py-8 lg:py-10">
      <div className="mx-auto grid w-full max-w-6xl gap-4 sm:gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start lg:gap-10">
        {/* Left card sticks under the site header and takes almost the full window height */}
        <aside
          aria-label="Moderator"
          className={`${card} p-4 sm:p-5 lg:sticky lg:top-28 lg:flex lg:h-[calc(100dvh-9rem)] lg:flex-col lg:overflow-y-auto lg:px-7 lg:py-9`}
        >
          <div className="flex min-w-0 items-center gap-3 lg:flex-col lg:gap-4 lg:text-center">
            <Avatar src={user.avatarUrl} name={name} size="hero" />
            <div className="min-w-0 lg:w-full">
              <p className="truncate font-serif text-xl leading-tight text-ink lg:whitespace-normal lg:break-words lg:text-2xl">
                {name}
              </p>
              <p className="text-xs text-ink-muted lg:hidden">Moderation</p>
            </div>
          </div>
          <ModerationTabs role={user.role} />
        </aside>

        <section aria-labelledby="moderation-title" className={`${card} p-4 sm:p-6 lg:min-h-[calc(100dvh-9rem)] lg:p-9`}>
          <h1 id="moderation-title" className="sr-only">
            Moderation
          </h1>
          {children}
        </section>
      </div>
    </main>
  );
}
