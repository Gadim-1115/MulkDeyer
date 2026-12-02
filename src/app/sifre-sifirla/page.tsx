import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm, ResetPasswordForm } from "@/components/auth/PasswordResetForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Şifrənin sıfırlanması — MülkDəyər",
  robots: { index: false },
  // Keep the reset token out of Referer headers sent to third parties.
  referrer: "no-referrer",
};

export default async function PasswordResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const token = rawToken && /^[A-Za-z0-9_-]{16,256}$/.test(rawToken) ? rawToken : null;

  return token ? (
    <AuthShell title="Yeni şifrə təyin edin" subtitle="Hesabınız üçün yeni şifrə daxil edin.">
      <ResetPasswordForm token={token} />
    </AuthShell>
  ) : (
    <AuthShell
      title="Şifrəni sıfırlayın"
      subtitle="E-poçt ünvanınızı daxil edin, sıfırlama təlimatı göndərək."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
