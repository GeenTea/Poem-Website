import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Reset password" };

export default async function ForgotPasswordPage() {
  // Already signed in: no email reset needed (password is changed in settings)
  if (await getCurrentUser()) redirect("/");

  return (
    <main>
      <ForgotPasswordForm />
    </main>
  );
}
