"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Field, FormMessage, primaryButtonClass } from "@/components/ui/Field";
import { apiJson } from "@/lib/client/api";
import type { PublicUserDto } from "@/lib/security/sanitize";

export function ProfileForms({
  user,
  regionOptions,
}: {
  user: PublicUserDto;
  regionOptions: Array<{ value: string; label: string }>;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [preferredRegion, setPreferredRegion] = useState(user.preferredRegion ?? "");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [passBusy, setPassBusy] = useState(false);

  async function onProfileSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileBusy(true);

    const res = await apiJson("/api/account/profile", "PATCH", {
      fullName,
      phone: phone.trim() ? phone.trim() : null,
      preferredRegion: preferredRegion.trim() ? preferredRegion.trim() : null,
    });
    setProfileBusy(false);

    if (res.ok) {
      setProfileSuccess("Profil məlumatları uğurla yeniləndi");
      router.refresh();
    } else {
      setProfileError(res.data.error ?? "Profil yenilənə bilmədi");
    }
  }

  async function onPasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);
    setPassBusy(true);

    const res = await apiJson("/api/account/password", "POST", {
      currentPassword,
      newPassword,
    });
    setPassBusy(false);

    if (res.ok) {
      setPassSuccess("Şifrəniz uğurla yeniləndi");
      setCurrentPassword("");
      setNewPassword("");
    } else {
      setPassError(res.data.error ?? "Şifrə dəyişdirilə bilmədi");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Şəxsi məlumatlar</h2>
        <p className="mt-1 text-xs text-slate-500">
          E-poçt ünvanı: <span className="font-medium text-slate-700">{user.email}</span>
        </p>

        <form onSubmit={onProfileSubmit} className="mt-5 space-y-4">
          {profileError ? <FormMessage kind="error">{profileError}</FormMessage> : null}
          {profileSuccess ? <FormMessage kind="success">{profileSuccess}</FormMessage> : null}

          <Field
            label="Ad soyad"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />

          <Field
            label="Telefon"
            type="tel"
            placeholder="+994 50 000 00 00"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <div>
            <label
              htmlFor="preferredRegionSelect"
              className="block text-sm font-medium text-slate-800"
            >
              Üstünlük verilən region
            </label>
            <select
              id="preferredRegionSelect"
              value={preferredRegion}
              onChange={(e) => setPreferredRegion(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
            >
              <option value="">Seçilməyib</option>
              {regionOptions.map((opt) => (
                <option key={opt.value} value={opt.label}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" disabled={profileBusy} className={primaryButtonClass}>
            {profileBusy ? "Yadda saxlanılır..." : "Yadda saxla"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Şifrəni dəyişdir</h2>
        <p className="mt-1 text-xs text-slate-500">
          Şifrə yeniləndikdən sonra digər cihazlardakı aktiv sessiyalar bağlanacaq.
        </p>

        <form onSubmit={onPasswordSubmit} className="mt-5 space-y-4">
          {passError ? <FormMessage kind="error">{passError}</FormMessage> : null}
          {passSuccess ? <FormMessage kind="success">{passSuccess}</FormMessage> : null}

          <Field
            label="Cari şifrə"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />

          <Field
            label="Yeni şifrə"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="Ən azı 8 simvol, hərf və rəqəm daxil olmalıdır"
          />

          <button type="submit" disabled={passBusy} className={primaryButtonClass}>
            {passBusy ? "Yenilənir..." : "Şifrəni yenilə"}
          </button>
        </form>
      </section>
    </div>
  );
}
