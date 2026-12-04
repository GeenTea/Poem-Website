import { redirect } from "next/navigation";

// /moderation → первая вкладка
export default function ModerationPage() {
  redirect("/moderation/reports");
}
