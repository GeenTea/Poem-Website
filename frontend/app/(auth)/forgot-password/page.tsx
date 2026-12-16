import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Reset password" };

export default async function ForgotPasswordPage() {
  // Уже вошёл — сброс пароля через почту не нужен (пароль меняется в настройках)
  if (await getCurrentUser()) redirect("/");

  return (
    <main>
      <ForgotPasswordForm />
    </main>
  );
}
