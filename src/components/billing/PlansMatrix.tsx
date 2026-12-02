"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CreditCard, Sparkles } from "lucide-react";
import type { PublicPlanDto } from "@/lib/billing/plans";
import { apiJson } from "@/lib/client/api";
import type { PlanTier } from "@/lib/db/types";
import { formatAzn } from "@/lib/valuation/format";

interface CheckoutIntentResult {
  intentId: string;
  planCode: PlanTier;
  billingCycle: "monthly" | "annual";
  finalAmountAzn: number;
  creditsToGrant: number;
  status: string;
}

export function PlansMatrix({
  plans,
  currentPlanTier,
  isAuthenticated,
}: {
  plans: PublicPlanDto[];
  currentPlanTier: PlanTier | null;
  isAuthenticated: boolean;
}) {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [promoCode, setPromoCode] = useState("");
  const [busyPlan, setBusyPlan] = useState<PlanTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingIntent, setPendingIntent] = useState<CheckoutIntentResult | null>(null);

  async function handleSelectPlan(planCode: "PRO" | "AGENCY") {
    setError(null);
    setPendingIntent(null);
    setBusyPlan(planCode);

    const payload: Record<string, unknown> = {
      planCode,
      billingCycle,
    };
    if (promoCode.trim()) {
      payload.promoCode = promoCode.trim();
    }

    const res = await apiJson<CheckoutIntentResult>("/api/billing/checkout", "POST", payload);
    setBusyPlan(null);

    if (res.ok && res.data.intentId) {
      setPendingIntent(res.data);
    } else {
      setError(res.data.error ?? "Ödəniş sorğusu yaradıla bilmədi");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              billingCycle === "monthly"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Aylıq ödəniş
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("annual")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              billingCycle === "annual"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            İllik ödəniş (2 ay hədiyyə)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="checkoutPromo" className="text-xs font-medium text-slate-600">
            Endirim promo kodu:
          </label>
          <input
            id="checkoutPromo"
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value)}
            placeholder="Məs: ENDIRIM20"
            className="w-40 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs uppercase text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {pendingIntent ? (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950"
        >
          <div className="flex items-start gap-3">
            <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="space-y-1.5">
              <p className="font-bold">Ödəniş sorğusu yaradıldı (Gözləmədə)</p>
              <p className="text-xs text-emerald-900">
                Sorğu ID: <span className="font-mono font-semibold">{pendingIntent.intentId}</span>{" "}
                · Paket: <span className="font-semibold">{pendingIntent.planCode}</span> ·
                Məbləğ:{" "}
                <span className="font-semibold">
                  {formatAzn(pendingIntent.finalAmountAzn)}
                </span>{" "}
                · Veriləcək kredit:{" "}
                <span className="font-semibold">{pendingIntent.creditsToGrant}</span>
              </p>
              <p className="text-xs text-emerald-800">
                Ödəniş provayderi server-to-server webhook təsdiqini göndərdikdən sonra paketiniz və kreditləriniz avtomatik aktivləşəcək.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((plan) => {
          const price =
            billingCycle === "annual" ? plan.annualPriceAzn : plan.monthlyPriceAzn;
          const isCurrent = currentPlanTier === plan.code;
          const isFeatured = plan.code === "PRO";

          return (
            <section
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 shadow-sm ${
                isFeatured
                  ? "border-emerald-500 bg-white ring-2 ring-emerald-500/20"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-slate-900">{plan.nameAz}</h2>
                  {isFeatured ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      <Sparkles className="h-3 w-3" />
                      Populyar
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-sm text-slate-600">{plan.descriptionAz}</p>

                <div className="mt-5 border-b border-slate-100 pb-5">
                  <p className="text-3xl font-extrabold tabular-nums text-slate-900">
                    {formatAzn(price)}
                    <span className="ml-1.5 text-xs font-medium text-slate-500">
                      {price === 0
                        ? "/ başlanğıc"
                        : billingCycle === "annual"
                          ? "/ il"
                          : "/ ay"}
                    </span>
                  </p>
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    {billingCycle === "annual"
                      ? `${plan.monthlyCredits * 12} kredit / il`
                      : `${plan.monthlyCredits} kredit / ay`}{" "}
                    · Maks. {plan.maxPhotosPerValuation} foto
                  </p>
                </div>

                <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                  {plan.featuresAz.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7">
                {plan.code === "FREE" ? (
                  isAuthenticated ? (
                    <Link
                      href="/hesabim/balans"
                      className="block w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isCurrent ? "Cari paketiniz" : "Balansıma bax"}
                    </Link>
                  ) : (
                    <Link
                      href="/qeydiyyat"
                      className="block w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Pulsuz başla
                    </Link>
                  )
                ) : isAuthenticated ? (
                  <button
                    type="button"
                    disabled={busyPlan !== null}
                    onClick={() => handleSelectPlan(plan.code as "PRO" | "AGENCY")}
                    className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 ${
                      isFeatured
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {busyPlan === plan.code
                      ? "Sorğu yaradılır..."
                      : isCurrent
                        ? "Paketi yenilə"
                        : `${plan.nameAz} paketini seç`}
                  </button>
                ) : (
                  <Link
                    href={`/giris?next=${encodeURIComponent("/paketler")}`}
                    className={`block w-full rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition-colors ${
                      isFeatured
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    Seçmək üçün daxil olun
                  </Link>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
