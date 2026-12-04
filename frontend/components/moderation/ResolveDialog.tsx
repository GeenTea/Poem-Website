"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { NOTE_MAX_LENGTH, moderationErrorMessage } from "@/lib/moderation-client-api";
import type { ResolveAction } from "@/types/moderation";

type Props = {
  action: ResolveAction;
  /** Имя того, на кого жалоба, — для текста подтверждения */
  targetName: string;
  /** Что убираем при REMOVE_CONTENT: "poem" | "comment" */
  contentLabel: string;
  /** Отправка решения. Бросит ошибку — покажем её внутри окна */
  onConfirm: (note: string) => Promise<void>;
  onClose: () => void;
};

// Тексты окна для каждого действия
function copyFor(action: ResolveAction, targetName: string, contentLabel: string) {
  switch (action) {
    case "DISMISS":
      return {
        title: "Dismiss report",
        description: "The report will be closed without any action.",
        noteLabel: "Note (optional)",
        confirm: "Dismiss",
        pending: "Dismissing…",
      };
    case "REMOVE_CONTENT":
      return {
        title: `Remove ${contentLabel}`,
        description:
          contentLabel === "poem"
            ? "The poem will be hidden from readers. The author will still see it."
            : "The comment and its replies will be deleted.",
        noteLabel: "Note (optional)",
        confirm: `Remove ${contentLabel}`,
        pending: "Removing…",
      };
    case "BAN_USER":
      return {
        title: `Ban ${targetName}`,
        description:
          "They will be signed out everywhere and won't be able to sign in. Their poems and comments will be hidden.",
        noteLabel: "Reason (shown in the moderation log)",
        confirm: "Ban user",
        pending: "Banning…",
      };
  }
}

/**
 * Подтверждение решения по жалобе с необязательной заметкой.
 * Как ReportDialog: встроенный <dialog> + showModal(), родитель рендерит окно только пока оно открыто.
 */
export function ResolveDialog({ action, targetName, contentLabel, onConfirm, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = copyFor(action, targetName, contentLabel);
  const destructive = action !== "DISMISS";

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function close() {
    if (!pending) dialogRef.current?.close();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm(note.trim()); // при успехе родитель сам закроет окно
    } catch (err) {
      setError(moderationErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="resolve-title"
      onClose={onClose}
      onCancel={(e) => pending && e.preventDefault()}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="modal m-auto w-[calc(100%-2rem)] max-w-md rounded-[24px] bg-transparent p-0 text-ink"
    >
      <form onSubmit={handleSubmit} className="glass-panel rounded-[24px] p-6 sm:p-7">
        <h2 id="resolve-title" className="font-serif text-2xl text-ink">
          {copy.title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{copy.description}</p>

        <label htmlFor="resolve-note" className="mt-5 block text-sm font-medium text-ink">
          {copy.noteLabel}
        </label>
        <textarea
          id="resolve-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX_LENGTH}
          rows={3}
          autoFocus
          placeholder={action === "BAN_USER" ? "If left empty, the report's reason is used" : "Visible to admins in the log"}
          className="mt-1.5 block w-full resize-none rounded-2xl border border-[var(--glass-border)] bg-input-bg px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:italic placeholder:text-ink-muted/70 focus:border-leaf-deep focus:outline-none focus:ring-2 focus:ring-leaf/40"
        />

        <div className="mt-1.5 flex items-start justify-between gap-3 text-xs">
          <span className="text-berry" role="alert">{error}</span>
          <span className="shrink-0 tabular-nums text-ink-muted">
            {note.length}/{NOTE_MAX_LENGTH}
          </span>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            disabled={pending}
            className="focus-ring rounded-full px-4 py-2 text-sm text-ink-muted hover:bg-[var(--glass-hover)] hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className={`focus-ring rounded-full px-5 py-2 text-sm font-medium shadow-[var(--glass-highlight)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${
              destructive ? "bg-berry text-white" : "glass-pill text-ink"
            }`}
          >
            {pending ? copy.pending : copy.confirm}
          </button>
        </div>
      </form>
    </dialog>
  );
}
