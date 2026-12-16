import { redirect } from "next/navigation";
import RegisterForm from "@/components/auth/RegisterForm";
import { getCurrentUser } from "@/lib/auth";
import { getSafeRedirect } from "@/lib/utils";

export default async function RegisterPage(props: PageProps<"/register">) {
  const [user, { next }] = await Promise.all([getCurrentUser(), props.searchParams]);
  const target = getSafeRedirect(next);

  // Уже вошёл — регистрация не нужна
  if (user) redirect(target);

  return (
    <main>
      <RegisterForm next={target} />
    </main>
  );
}
