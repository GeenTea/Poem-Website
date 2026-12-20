import { redirect } from "next/navigation";

// /moderation redirects to the first tab
export default function ModerationPage() {
  redirect("/moderation/reports");
}
