import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

// "My profile" is just the public author page, but your own.
// Guest -> login, signed in -> /authors/<own username>.
export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/profile")}`);
  redirect(`/authors/${encodeURIComponent(user.username)}`);
}
