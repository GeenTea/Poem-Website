import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { fetchReports } from "@/lib/moderation-api";
import { formatRelativeDate } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";
import { Pagination } from "@/components/moderation/Pagination";
import { ReportActions } from "@/components/moderation/ReportActions";
import type { ModerationReport, ReportResolution, ReportStatus, ReportType } from "@/types/moderation";
import { isModerator, type User } from "@/types/user";

export const metadata = { title: "Reports · Moderation" };

const STATUSES: { value: ReportStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
];

const TYPES: { value: ReportType | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "POEM", label: "Poems" },
  { value: "COMMENT", label: "Comments" },
  { value: "USER", label: "Users" },
];

const TYPE_LABEL: Record<ReportType, string> = { POEM: "Poem", COMMENT: "Comment", USER: "User" };

const RESOLUTION_LABEL: Record<ReportResolution, string> = {
  DISMISSED: "Dismissed",
  CONTENT_REMOVED: "Content removed",
  USER_BANNED: "User banned",
};

const badge = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium";

// Светлая карточка строки внутри песочной карточки раздела (тот же стиль у Users и Log)
const rowCard = "min-w-0 rounded-2xl bg-surface-strong p-4 sm:p-6";

/** Адрес списка с фильтрами. Значения по умолчанию в адрес не пишем */
function reportsHref(status: ReportStatus, type: ReportType | undefined, page = 1) {
  const params = new URLSearchParams();
  if (status !== "open") params.set("status", status);
  if (type) params.set("type", type);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/moderation/reports?${query}` : "/moderation/reports";
}

/**
 * Можно ли зрителю забанить автора — те же правила, что на бэкенде (AdminBansService),
 * чтобы не показывать кнопку, которая всё равно вернёт 403:
 * уже забанен — нет; ADMIN — никто; MODERATOR — только админ; себя — нельзя.
 */
function canBan(viewer: User, target: ModerationReport["targetUser"]) {
  if (target.bannedAt || target.id === viewer.id) return false;
  if (target.role === "ADMIN") return false;
  if (target.role === "MODERATOR") return viewer.role === "ADMIN";
  return true;
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      replace
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`focus-ring rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
        active ? "bg-berry text-white" : "bg-surface-strong text-ink-muted hover:bg-[var(--glass-hover)] hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

/** Что именно обжаловано: стих, комментарий или пользователь */
function ReportedContent({ report }: { report: ModerationReport }) {
  if (report.type === "POEM") {
    return report.poem ? (
      <p className="text-sm text-ink">
        Poem{" "}
        <Link href={`/poems/${report.poem.id}`} className="focus-ring rounded font-serif text-base italic text-berry hover:underline">
          “{report.poem.title}”
        </Link>
        {report.poem.status !== "PUBLISHED" && <span className="ml-1.5 text-xs text-ink-muted">(hidden)</span>}
      </p>
    ) : (
      <p className="text-sm italic text-ink-muted">The poem was deleted.</p>
    );
  }

  if (report.type === "COMMENT") {
    if (!report.comment) return <p className="text-sm italic text-ink-muted">The comment was deleted.</p>;
    return (
      <blockquote className="rounded-2xl border-l-2 border-berry/50 bg-sand px-4 py-3">
        <p className="line-clamp-4 whitespace-pre-line break-words font-serif italic leading-relaxed text-ink">
          {report.comment.content}
        </p>
        {report.poem && (
          <Link
            href={`/poems/${report.poem.id}#comments`}
            className="focus-ring mt-1 inline-block rounded text-xs text-ink-muted hover:text-ink hover:underline"
          >
            under “{report.poem.title}”
          </Link>
        )}
      </blockquote>
    );
  }

  return (
    <p className="text-sm text-ink">
      Profile{" "}
      <Link href={`/authors/${report.targetUser.username}`} className="focus-ring rounded text-berry hover:underline">
        @{report.targetUser.username}
      </Link>
    </p>
  );
}

function ReportCard({ report, viewer }: { report: ModerationReport; viewer: User }) {
  const target = report.targetUser;
  const targetName = target.displayName || target.username;
  const isOpen = !report.resolvedAt;
  const aboutViewer = target.id === viewer.id;

  return (
    <li className={rowCard}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <span className={`${badge} bg-leaf/20 text-leaf-deep`}>{TYPE_LABEL[report.type]}</span>
        <span>{formatRelativeDate(report.createdAt)}</span>
      </div>

      <div className="mt-3">
        <ReportedContent report={report} />
      </div>

      {/* Автор обжалованного */}
      <div className="mt-3 flex min-w-0 items-center gap-3">
        <Link href={`/authors/${target.username}`} className="focus-ring flex min-w-0 items-center gap-2.5 rounded-2xl">
          <Avatar src={target.avatarUrl} name={targetName} size="sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">{targetName}</span>
            <span className="block truncate text-xs text-ink-muted">@{target.username}</span>
          </span>
        </Link>
        <span className="flex flex-wrap gap-1.5">
          {target.role !== "USER" && (
            <span className={`${badge} glass-pill text-ink`}>{target.role === "ADMIN" ? "Admin" : "Moderator"}</span>
          )}
          {target.bannedAt && <span className={`${badge} bg-berry/15 text-berry`}>Banned</span>}
        </span>
      </div>

      <div className="mt-3 text-sm">
        <p className="whitespace-pre-line break-words text-ink">
          <span className="font-medium">Reason: </span>
          {report.reason}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          Reported by{" "}
          <Link href={`/authors/${report.reporter.username}`} className="focus-ring rounded hover:text-ink hover:underline">
            @{report.reporter.username}
          </Link>
        </p>
      </div>

      <div className="mt-4 border-t border-[var(--glass-border)] pt-4">
        {isOpen ? (
          aboutViewer ? (
            <p className="text-sm text-ink-muted">This report is about you — another moderator will review it.</p>
          ) : (
            <ReportActions reportId={report.id} type={report.type} targetName={targetName} canBan={canBan(viewer, target)} />
          )
        ) : (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
            {report.resolution && (
              <span className={`${badge} ${report.resolution === "DISMISSED" ? "glass-pill text-ink" : "bg-berry/15 text-berry"}`}>
                {RESOLUTION_LABEL[report.resolution]}
              </span>
            )}
            {report.resolvedBy && <span>by @{report.resolvedBy.username}</span>}
            <span>· {formatRelativeDate(report.resolvedAt!)}</span>
          </p>
        )}
      </div>
    </li>
  );
}

// Жалобы: открытые / разобранные, фильтр по типу, по 20 на страницу. Фильтры — в адресе.
export default async function ModerationReportsPage(props: PageProps<"/moderation/reports">) {
  const [viewer, searchParams] = await Promise.all([getCurrentUser(), props.searchParams]);
  // Проверяем и здесь: Next рендерит layout и страницу параллельно, и без этой проверки
  // запрос жалоб ушёл бы раньше, чем layout отдаст 404 (бэкенд ответил бы 403 → ошибка в логе)
  if (!viewer || !isModerator(viewer)) notFound();

  const status: ReportStatus = searchParams.status === "resolved" ? "resolved" : "open";
  const type = TYPES.find((t) => t.value && t.value === searchParams.type)?.value;
  const pageNumber = Number(searchParams.page);
  const page = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;

  const { items, total, limit } = await fetchReports({ status, type, page });

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Report status" className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <Chip key={s.value} href={reportsHref(s.value, type)} active={s.value === status}>
              {s.label}
            </Chip>
          ))}
        </nav>
        <nav aria-label="Report type" className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <Chip key={t.label} href={reportsHref(status, t.value)} active={t.value === type}>
              {t.label}
            </Chip>
          ))}
        </nav>
      </div>

      <p className="mt-4 px-1 text-sm text-ink-muted">
        {total} {status === "open" ? "open" : "resolved"} {total === 1 ? "report" : "reports"}
      </p>

      {items.length === 0 ? (
        <p className="mt-6 py-6 text-center text-sm text-ink-muted">
          {status === "open" ? "No open reports. All caught up!" : "No resolved reports yet."}
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4 lg:mt-8 lg:gap-6">
          {items.map((report) => (
            <ReportCard key={report.id} report={report} viewer={viewer} />
          ))}
        </ul>
      )}

      <Pagination page={page} total={total} limit={limit} hrefFor={(n) => reportsHref(status, type, n)} />
    </div>
  );
}
