"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Field, FormMessage, primaryButtonClass } from "@/components/ui/Field";
import { apiJson } from "@/lib/client/api";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await apiJson("/api/auth/forgot-password", "POST", { email });
    setBusy(false);
    if (res.ok) {
      setNotice(
        res.data.message ??
          "Əgər bu e-poçt ünvanı sistemdə mövcuddursa, sıfırlama təlimatı göndərildi.",
      );
    } else {
      setError(res.data.error ?? "Sorğu göndərilə bilmədi");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormMessage kind="error">{error}</FormMessage> : null}
      {notice ? <FormMessage kind="success">{notice}</FormMessage> : null}
      <Field
        label="E-poçt ünvanı"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        {busy ? "Göndərilir..." : "Sıfırlama linki göndər"}
      </button>
      <p className="text-center text-sm">
        <Link href="/giris" className="font-medium text-emerald-700 hover:underline">
          Girişə qayıt
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldError(null);
    setBusy(true);
    const res = await apiJson("/api/auth/reset-password", "POST", { token, password });
    setBusy(false);
    if (res.ok) {
      setDone(true);
    } else {
      setFieldError(res.data.fieldErrors?.password?.[0] ?? null);
      setError(res.data.error ?? "Şifrə yenilənə bilmədi");
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <FormMessage kind="success">Şifrəniz uğurla yeniləndi. İndi daxil ola bilərsiniz.</FormMessage>
        <Link href="/giris" className={primaryButtonClass}>
          Daxil ol
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormMessage kind="error">{error}</FormMessage> : null}
      <Field
        label="Yeni şifrə"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint="Ən azı 8 simvol, hərf və rəqəm daxil olmalıdır"
        error={fieldError}
      />
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        {busy ? "Yenilənir..." : "Şifrəni yenilə"}
      </button>
    </form>
  );
}
