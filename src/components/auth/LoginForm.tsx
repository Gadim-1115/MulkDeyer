"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Field, FormMessage, primaryButtonClass } from "@/components/ui/Field";
import { apiJson } from "@/lib/client/api";

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await apiJson("/api/auth/login", "POST", { email, password });
    if (res.ok) {
      router.replace(nextPath);
      router.refresh();
      return;
    }
    setBusy(false);
    setError(
      res.status === 429
        ? "Çox sayda uğursuz cəhd. Zəhmət olmasa bir az gözləyib yenidən cəhd edin."
        : (res.data.error ?? "Daxil olmaq mümkün olmadı"),
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormMessage kind="error">{error}</FormMessage> : null}
      <Field
        label="E-poçt ünvanı"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Field
        label="Şifrə"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        {busy ? "Yoxlanılır..." : "Daxil ol"}
      </button>
      <div className="flex items-center justify-between text-sm">
        <Link href="/sifre-sifirla" className="font-medium text-emerald-700 hover:underline">
          Şifrəni unutmusunuz?
        </Link>
        <Link href="/qeydiyyat" className="font-medium text-slate-600 hover:underline">
          Hesab yaradın
        </Link>
      </div>
    </form>
  );
}
