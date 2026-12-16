import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";
import { getSafeRedirect } from "@/lib/utils";

export default async function LoginPage(props: PageProps<"/login">) {
  // ?next=/poems/123#comments — куда вернуть пользователя после входа
  const [user, { next }] = await Promise.all([getCurrentUser(), props.searchParams]);
  const target = getSafeRedirect(next);

  // Уже вошёл — форма входа не нужна, сразу туда, куда он шёл
  if (user) redirect(target);

  return (
    <main>
      <LoginForm next={target} />
    </main>
  );
}
