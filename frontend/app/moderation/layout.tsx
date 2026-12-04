import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isModerator } from "@/types/user";
import { ModerationTabs } from "@/components/moderation/ModerationTabs";

export const metadata = { title: "Moderation" };

// Раздел модерации: только MODERATOR и ADMIN. Остальным (и гостям) — 404, как будто раздела нет.
// Вкладки только для админа (Log) дополнительно проверяют роль на своих страницах.
export default async function ModerationLayout({ children }: LayoutProps<"/moderation">) {
  const user = await getCurrentUser();
  if (!user || !isModerator(user)) notFound();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <section aria-labelledby="moderation-title" className="auth-card rounded-[28px] bg-[var(--glass)] p-5 sm:p-7">
        <h1 id="moderation-title" className="font-serif text-3xl leading-tight text-ink">
          Moderation
        </h1>
        <ModerationTabs role={user.role} />
        <div className="mt-6">{children}</div>
      </section>
    </main>
  );
}
