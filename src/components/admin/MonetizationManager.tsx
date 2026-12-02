"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { apiJson } from "@/lib/client/api";
import type { PlanTier, PromoCodeType } from "@/lib/db/types";
import { formatAzn, formatBakuDateTime } from "@/lib/valuation/format";

export interface PromoRowView {
  id: string;
  code: string;
  type: PromoCodeType;
  value: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
}

export interface AdminPaymentIntentView {
  id: string;
  userEmail: string;
  planCode: PlanTier;
  billingCycle: string;
  finalAmountAzn: number;
  creditsToGrant: number;
  status: string;
  createdAt: string;
}

export function MonetizationManager({
  initialPromos,
  initialIntents,
}: {
  initialPromos: PromoRowView[];
  initialIntents: AdminPaymentIntentView[];
}) {
  const router = useRouter();
  const [promos, setPromos] = useState(initialPromos);
  const [code, setCode] = useState("");
  const [type, setType] = useState<PromoCodeType>("BONUS_CREDITS");
  const [value, setValue] = useState("5");
  const [maxUses, setMaxUses] = useState("50");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleCreatePromo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    const payload =
      type === "BONUS_CREDITS"
        ? {
            code,
            type,
            bonusCredits: Number(value),
            maxUses: Number(maxUses),
          }
        : {
            code,
            type,
            value: Number(value),
            maxUses: Number(maxUses),
          };

    const res = await apiJson<{ promo?: PromoRowView }>("/api/admin/promos", "POST", payload);
    setBusy(false);

    if (res.ok && res.data.promo) {
      setPromos((prev) => [res.data.promo!, ...prev]);
      setCode("");
      setNotice(`Promo kod ${res.data.promo.code} yaradıldı.`);
      router.refresh();
    } else {
      setError(res.data.error ?? "Promo kod yaradıla bilmədi");
    }
  }

  async function handleToggle(promo: PromoRowView) {
    setError(null);
    const res = await apiJson<{ promo?: PromoRowView }>("/api/admin/promos", "PATCH", {
      id: promo.id,
      isActive: !promo.isActive,
    });
    if (res.ok && res.data.promo) {
      setPromos((prev) => prev.map((p) => (p.id === promo.id ? res.data.promo! : p)));
      router.refresh();
    } else {
      setError(res.data.error ?? "Status yenilənə bilmədi");
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreatePromo}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="block text-xs font-medium text-slate-700">
          Promo kod
          <input
            required
            minLength={2}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="BAKI2026"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Növ
          <select
            value={type}
            onChange={(e) => setType(e.target.value as PromoCodeType)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="BONUS_CREDITS">Bonus kredit</option>
            <option value="PERCENT_DISCOUNT">Faiz endirimi</option>
          </select>
        </label>

        <label className="block text-xs font-medium text-slate-700">
          {type === "BONUS_CREDITS" ? "Kredit sayı" : "Endirim (%)"}
          <input
            type="number"
            required
            min={1}
            max={type === "BONUS_CREDITS" ? 1000 : 90}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Maks. istifadə
          <input
            type="number"
            required
            min={1}
            max={100000}
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            Promo yarat
          </button>
        </div>
      </form>

      {notice ? (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Promo kodlar</h3>
        {promos.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Hələ promo kod yaradılmayıb.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Kod</th>
                  <th className="px-4 py-2.5">Dəyər</th>
                  <th className="px-4 py-2.5">İstifadə</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {promos.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{p.code}</td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {p.type === "BONUS_CREDITS" ? `+${p.value} kredit` : `${p.value}% endirim`}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-slate-600">
                      {p.usedCount} / {p.maxUses}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {p.isActive ? (
                        <span className="font-semibold text-emerald-700">Aktiv</span>
                      ) : (
                        <span className="text-slate-500">Deaktiv</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggle(p)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {p.isActive ? "Dayandır" : "Aktivləşdir"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Son ödəniş niyyətləri</h3>
        {initialIntents.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Hələ ödəniş sorğusu yoxdur.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Tarix</th>
                  <th className="px-4 py-2.5">İstifadəçi</th>
                  <th className="px-4 py-2.5">Paket</th>
                  <th className="px-4 py-2.5 text-right">Məbləğ</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {initialIntents.map((it) => (
                  <tr key={it.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                      {formatBakuDateTime(it.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-800">{it.userEmail}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-900">
                      {it.planCode} ({it.billingCycle})
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {formatAzn(it.finalAmountAzn)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">{it.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
