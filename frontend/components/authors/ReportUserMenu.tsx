"use client";

import { useState } from "react";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ReportDialog } from "@/components/poems/ReportDialog";
import { reportsApi } from "@/lib/reports-api";

type Props = {
  userId: string;
  username: string;
  /** Name for the dialog title */
  name: string;
  /** Profile bio, quoted in the dialog so it's clear who is being reported */
  bio: string | null;
};

/**
 * "⋯" menu on the author page with a "Report user" item.
 * Shown only to signed-in users, not on their own profile.
 * After a successful report the item becomes "Reported" and is disabled.
 */
export function ReportUserMenu({ userId, username, name, bio }: Props) {
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(false);

  // Called by the dialog; errors aren't caught here, the dialog shows them
  async function submit(reason: string) {
    await reportsApi.create("USER", userId, reason);
    setOpen(false);
    setReported(true);
  }

  return (
    <>
      <ActionMenu
        label="Profile actions"
        items={[
          {
            label: reported ? "Reported" : "Report user",
            onSelect: () => setOpen(true),
            danger: true,
            disabled: reported,
          },
        ]}
      />

      {open && (
        <ReportDialog
          title={`Report ${name}`}
          quote={bio || `@${username}`}
          authorName={`@${username}`}
          onSubmit={submit}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
