"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { REPORT_MAX_LENGTH, reportErrorMessage } from "@/lib/reports-api";

type Props = {
  /** Dialog title: "Report this note", "Report this poem" */
  title: string;
  /** Reported text (a comment or the start of a poem), for context */
  quote: string;
  /** Author name */
  authorName: string;
  /** Submit the report. If it throws, the error shows inside the dialog */
  onSubmit: (reason: string) => Promise<void>;
  /** Dialog closed (Cancel, Escape, backdrop click) */
  onClose: () => void;
};

/**
 * Report modal (for a comment or a poem; the parent decides which).
 *
 * Built on native <dialog>: showModal() layers it over the page, closes on Escape
 * and traps keyboard focus.
 * The backdrop dim/blur is the ::backdrop pseudo-element (globals.css, .modal class).
 *
 * The parent renders it only while open ({open && <ReportDialog/>}),
 * so the field and error start fresh each time.
 */
export function ReportDialog({ title, quote, authorName, onSubmit, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Open as soon as the component mounts
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const trimmed = reason.trim();
  const disabled = pending || !trimmed;

  // Every way of closing goes through dialog.close() -> "close" event -> onClose
  function close() {
    if (!pending) dialogRef.current?.close();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled) return;
    setPending(true);
    setError(null);
    try {
      await onSubmit(trimmed); // the parent closes the dialog on success
    } catch (err) {
      setError(reportErrorMessage(err));
      setPending(false);
    }
  }

  // Ctrl/Cmd + Enter submits, like the comment form
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="report-title"
      onClose={onClose}
      // Escape fires "cancel"; don't allow closing while submitting
      onCancel={(e) => pending && e.preventDefault()}
      // Backdrop click: target is the <dialog> itself, not its content
      onClick={(e) => e.target === e.currentTarget && close()}
      className="modal m-auto w-[calc(100%-2rem)] max-w-md rounded-[24px] bg-transparent p-0 text-ink"
    >
      <form onSubmit={handleSubmit} className="glass-panel rounded-[24px] p-6 sm:p-7">
        <h2 id="report-title" className="font-serif text-2xl text-ink">
          {title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          Tell the moderators what&apos;s wrong. The author won&apos;t see who reported it.
        </p>

        {/* Quote, so it's clear what is being reported */}
        <blockquote className="mt-4 rounded-2xl border-l-2 border-berry/50 bg-surface-soft px-4 py-3">
          <p className="line-clamp-3 font-serif italic leading-relaxed text-ink">{quote}</p>
          <footer className="mt-1 text-xs text-ink-muted">— {authorName}</footer>
        </blockquote>

        <label htmlFor="report-reason" className="mt-5 block text-sm font-medium text-ink">
          Reason
        </label>
        <textarea
          id="report-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={REPORT_MAX_LENGTH}
          rows={4}
          autoFocus
          placeholder="Spam, insults, something else…"
          className="mt-1.5 block w-full resize-none rounded-2xl border border-[var(--glass-border)] bg-input-bg px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:italic placeholder:text-ink-muted/70 focus:border-leaf-deep focus:outline-none focus:ring-2 focus:ring-leaf/40"
        />

        <div className="mt-1.5 flex items-start justify-between gap-3 text-xs">
          <span className="text-berry" role="alert">{error}</span>
          <span className="shrink-0 tabular-nums text-ink-muted">
            {reason.length}/{REPORT_MAX_LENGTH}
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
            disabled={disabled}
            className="focus-ring rounded-full bg-berry px-5 py-2 text-sm font-medium text-white shadow-[var(--glass-highlight)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Sending…" : "Send report"}
          </button>
        </div>
      </form>
    </dialog>
  );
}