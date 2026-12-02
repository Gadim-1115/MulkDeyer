import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { getOptionalSession } from "@/lib/auth/session";
import { sanitizeSafeNextPath } from "@/lib/security/sanitize";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daxil ol — MülkDəyər" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  // Open-redirect guard: only same-origin relative paths are honoured.
  const nextPath = sanitizeSafeNextPath(rawNext, "/hesabim");

  const session = await getOptionalSession().catch(() => null);
  if (session) redirect(nextPath);

  return (
    <AuthShell title="Hesabınıza daxil olun" subtitle="Qiymətləndirmə tarixçənizə və kreditlərinizə çıxış əldə edin.">
      <LoginForm nextPath={nextPath} />
    </AuthShell>
  );
}
