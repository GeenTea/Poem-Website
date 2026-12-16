import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { fetchModerationLog } from "@/lib/moderation-api";
import { formatRelativeDate } from "@/lib/utils";
import { Pagination } from "@/components/moderation/Pagination";
import type { ModerationAction, ModerationLogItem, UserPreview } from "@/types/moderation";

export const metadata = { title: "Log · Moderation" };

// Глагол для строки «@actor banned @target»
const ACTION_VERB: Record<ModerationAction, string> = {
  BAN_USER: "banned",
  UNBAN_USER: "unbanned",
  CHANGE_ROLE: "changed the role of",
  DISMISS_REPORT: "dismissed a report about",
  REMOVE_CONTENT: "removed content by",
};

function logHref(page: number) {
  return page > 1 ? `/moderation/log?page=${page}` : "/moderation/log";
}

function UserLink({ user }: { user: UserPreview }) {
  return (
    <Link href={`/authors/${user.username}`} className="focus-ring rounded font-medium text-ink hover:text-berry hover:underline">
      @{user.username}
    </Link>
  );
}

function LogEntry({ entry }: { entry: ModerationLogItem }) {
  return (
    // Светлая карточка строки внутри песочной карточки раздела (тот же стиль у Users и Reports)
    <li className="min-w-0 rounded-2xl bg-surface-strong px-4 py-3.5 sm:px-6 sm:py-4">
      <p className="break-words text-sm leading-relaxed text-ink-muted">
        <UserLink user={entry.actor} /> {ACTION_VERB[entry.action]}{" "}
        {entry.targetUser ? <UserLink user={entry.targetUser} /> : <span className="italic">a deleted user</span>}
        {entry.details && (
          <>
            {" — "}
            <span className="whitespace-pre-line text-ink">{entry.details}</span>
          </>
        )}
      </p>
      <p className="mt-0.5 text-xs text-ink-muted">
        <time dateTime={entry.createdAt} title={new Date(entry.createdAt).toLocaleString("en-US")}>
          {formatRelativeDate(entry.createdAt)}
        </time>
        {entry.reportId && " · from a report"}
      </p>
    </li>
  );
}

// Журнал модерации: кто, что, над кем и почему. Только админ (модератору — 404, как будто вкладки нет)
export default async function ModerationLogPage(props: PageProps<"/moderation/log">) {
  const [viewer, searchParams] = await Promise.all([getCurrentUser(), props.searchParams]);
  if (viewer?.role !== "ADMIN") notFound();

  const pageNumber = Number(searchParams.page);
  const page = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  const { items, total, limit } = await fetchModerationLog(page);

  return (
    <div>
      <p className="px-1 text-sm text-ink-muted">
        {total} {total === 1 ? "action" : "actions"}
      </p>
      {items.length === 0 ? (
        <p className="mt-6 py-6 text-center text-sm text-ink-muted">No moderation actions yet.</p>
      ) : (
        <ul className="mt-5 flex flex-col gap-3 lg:mt-8 lg:gap-4">
          {items.map((entry) => (
            <LogEntry key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
      <Pagination page={page} total={total} limit={limit} hrefFor={logHref} />
    </div>
  );
}
