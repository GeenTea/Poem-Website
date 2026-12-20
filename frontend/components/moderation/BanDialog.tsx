"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BAN_REASON_MAX_LENGTH, banErrorMessage } from "@/lib/moderation-client-api";

type Props = {
  /** ban requires a reason; unban is a plain confirmation */
  mode: "ban" | "unban";
  /** Username, for the title */
  targetName: string;
  /** Submit handler: gets the reason (empty for unban). If it throws, the error shows inside the dialog */
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
};

/**
 * Ban / unban dialog for the users page.
 * Like ResolveDialog: native <dialog> + showModal(); the parent renders it only while open.
 * Separate from ResolveDialog because the note is required here and the copy differs.
 */
export function BanDialog({ mode, targetName, onConfirm, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isBan = mode === "ban";

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function close() {
    if (!pending) dialogRef.current?.close();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const trimmed = reason.trim();
    if (isBan && !trimmed) {
      setError("Please enter a reason.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onConfirm(trimmed); // the parent closes the dialog on success
    } catch (err) {
      setError(banErrorMessage(err, mode));
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ban-title"
      onClose={onClose}
      onCancel={(e) => pending && e.preventDefault()}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="modal m-auto w-[calc(100%-2rem)] max-w-md rounded-[24px] bg-transparent p-0 text-ink"
    >
      <form onSubmit={handleSubmit} className="glass-panel rounded-[24px] p-6 sm:p-7">
        <h2 id="ban-title" className="break-words font-serif text-2xl text-ink">
          {isBan ? `Ban ${targetName}` : `Unban ${targetName}`}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          {isBan
            ? "They will be signed out everywhere and won't be able to sign in. Their poems and comments will be hidden."
            : "They will be able to sign in again, and their poems and comments will be visible again."}
        </p>

        {isBan ? (
          <>
            <label htmlFor="ban-reason" className="mt-5 block text-sm font-medium text-ink">
              Reason (shown in the moderation log)
            </label>
            <textarea
              id="ban-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={BAN_REASON_MAX_LENGTH}
              rows={3}
              required
              autoFocus
              placeholder="Why is this account being banned?"
              className="mt-1.5 block w-full resize-none rounded-2xl border border-[var(--glass-border)] bg-input-bg px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:italic placeholder:text-ink-muted/70 focus:border-leaf-deep focus:outline-none focus:ring-2 focus:ring-leaf/40"
            />
            <div className="mt-1.5 flex items-start justify-between gap-3 text-xs">
              <span className="text-berry" role="alert">{error}</span>
              <span className="shrink-0 tabular-nums text-ink-muted">
                {reason.length}/{BAN_REASON_MAX_LENGTH}
              </span>
            </div>
          </>
        ) : (
          error && (
            <p className="mt-3 text-xs text-berry" role="alert">
              {error}
            </p>
          )
        )}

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
            autoFocus={!isBan}
            className={`focus-ring rounded-full px-5 py-2 text-sm font-medium shadow-[var(--glass-highlight)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${
              isBan ? "bg-berry text-white" : "glass-pill text-ink"
            }`}
          >
            {pending ? (isBan ? "Banning…" : "Unbanning…") : isBan ? "Ban user" : "Unban"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
