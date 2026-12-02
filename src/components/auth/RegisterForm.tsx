"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Field, FormMessage, primaryButtonClass } from "@/components/ui/Field";
import { apiJson } from "@/lib/client/api";

export function RegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setBusy(true);
    const res = await apiJson("/api/auth/register", "POST", { fullName, email, password });
    if (res.ok) {
      router.replace("/hesabim");
      router.refresh();
      return;
    }
    setBusy(false);
    setFieldErrors(res.data.fieldErrors ?? {});
    setError(
      res.status === 429
        ? "Qeydiyyat limiti dolub. Bir az sonra yenidən cəhd edin."
        : (res.data.error ?? "Qeydiyyat mümkün olmadı"),
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormMessage kind="error">{error}</FormMessage> : null}
      <Field
        label="Ad soyad"
        autoComplete="name"
        required
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        error={fieldErrors.fullName?.[0]}
      />
      <Field
        label="E-poçt ünvanı"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email?.[0]}
      />
      <Field
        label="Şifrə"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint="Ən azı 8 simvol, hərf və rəqəm daxil olmalıdır"
        error={fieldErrors.password?.[0]}
      />
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        {busy ? "Hesab yaradılır..." : "Qeydiyyatdan keç"}
      </button>
      <p className="text-center text-sm text-slate-600">
        Hesabınız var?{" "}
        <Link href="/giris" className="font-medium text-emerald-700 hover:underline">
          Daxil olun
        </Link>
      </p>
      <p className="text-center text-xs text-slate-500">
        Qeydiyyatdan sonra 5 pulsuz qiymətləndirmə krediti hesabınıza əlavə olunur.
      </p>
    </form>
  );
}
