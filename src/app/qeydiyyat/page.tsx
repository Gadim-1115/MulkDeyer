import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getOptionalSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Qeydiyyat — MülkDəyər" };

export default async function RegisterPage() {
  const session = await getOptionalSession().catch(() => null);
  if (session) redirect("/hesabim");

  return (
    <AuthShell
      title="Pulsuz hesab yaradın"
      subtitle="Qiymətləndirmələrinizi saxlayın, müqayisə edin və paylaşın."
    >
      <RegisterForm />
    </AuthShell>
  );
}
