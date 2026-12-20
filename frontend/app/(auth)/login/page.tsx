import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";
import { getSafeRedirect } from "@/lib/utils";

export default async function LoginPage(props: PageProps<"/login">) {
  // ?next=/poems/123#comments: where to send the user after login
  const [user, { next }] = await Promise.all([getCurrentUser(), props.searchParams]);
  const target = getSafeRedirect(next);

  // Already signed in: skip the form and go where they were heading
  if (user) redirect(target);

  return (
    <main>
      <LoginForm next={target} />
    </main>
  );
}
