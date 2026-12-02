"use client";

import { useState } from "react";
import { AlertTriangle, Calculator } from "lucide-react";
import { formatAzn } from "@/lib/valuation/format";
import { calculateCustomMortgage } from "@/lib/valuation/mortgage";
import type { MortgageYieldSummary } from "@/types/valuation";

interface MortgageYieldCardProps {
  estimatedPriceAzn: number;
  mortgageYield: MortgageYieldSummary;
}

export function MortgageYieldCard({
  estimatedPriceAzn,
  mortgageYield,
}: MortgageYieldCardProps) {
  const [preset, setPreset] = useState<"standart" | "mida">("standart");
  const [annualRatePct, setAnnualRatePct] = useState<number>(
    mortgageYield.standart.annualRatePct,
  );
  const [downPaymentPct, setDownPaymentPct] = useState<number>(
    mortgageYield.standart.downPaymentPct,
  );
  const [termYears, setTermYears] = useState<number>(
    mortgageYield.standart.termYears,
  );

  function selectPreset(next: "standart" | "mida") {
    setPreset(next);
    if (next === "standart") {
      setAnnualRatePct(mortgageYield.standart.annualRatePct);
      setDownPaymentPct(mortgageYield.standart.downPaymentPct);
      setTermYears(mortgageYield.standart.termYears);
    } else {
      setAnnualRatePct(mortgageYield.mida.annualRatePct);
      setDownPaymentPct(mortgageYield.mida.downPaymentPct);
      setTermYears(mortgageYield.mida.termYears);
    }
  }

  const calc = calculateCustomMortgage({
    propertyPriceAzn: estimatedPriceAzn,
    annualRatePct,
    downPaymentPct,
    termYears,
  });

  return (
    <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              İpoteka və Kirayə Gəliri
            </h3>
            <p className="text-xs text-slate-500">
              Standart və MİDA kredit proqramları + investisiya gəlirliliyi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            aria-pressed={preset === "standart"}
            onClick={() => selectPreset("standart")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              preset === "standart"
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Standart ({mortgageYield.standart.annualRatePct}% / {mortgageYield.standart.downPaymentPct}% / {mortgageYield.standart.termYears} il)
          </button>
          <button
            type="button"
            aria-pressed={preset === "mida"}
            onClick={() => selectPreset("mida")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              preset === "mida"
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            MİDA / Güzəştli ({mortgageYield.mida.annualRatePct}% / {mortgageYield.mida.downPaymentPct}% / {mortgageYield.mida.termYears} il)
          </button>
        </div>
      </div>

      {!mortgageYield.isMortgageEligible && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Bu əmlakda Çıxarış (Kupça) olmadığı üçün bank ipotekası
            rəsmiləşdirilmir; rəqəmlər məlumat xarakterlidir.
          </span>
        </div>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="mortgageRate"
                className="block text-xs font-semibold text-slate-700"
              >
                İllik faiz dərəcəsi (%)
              </label>
              <input
                id="mortgageRate"
                type="number"
                min={1}
                max={20}
                step={0.5}
                value={annualRatePct}
                onChange={(e) =>
                  setAnnualRatePct(Math.max(0.5, Math.min(25, Number(e.target.value) || 0)))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="mortgageDownPct"
                className="block text-xs font-semibold text-slate-700"
              >
                İlkin ödəniş (%)
              </label>
              <input
                id="mortgageDownPct"
                type="number"
                min={5}
                max={80}
                step={1}
                value={downPaymentPct}
                onChange={(e) =>
                  setDownPaymentPct(Math.max(5, Math.min(85, Number(e.target.value) || 5)))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="mortgageYears"
                className="block text-xs font-semibold text-slate-700"
              >
                Müddət (il)
              </label>
              <input
                id="mortgageYears"
                type="number"
                min={1}
                max={30}
                step={1}
                value={termYears}
                onChange={(e) =>
                  setTermYears(Math.max(1, Math.min(35, Math.round(Number(e.target.value) || 1))))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Aylıq ödəniş</p>
              <p className="mt-1 text-lg font-extrabold text-emerald-700 tabular-nums">
                {formatAzn(calc.monthlyPaymentAzn)}/ay
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">İlkin ödəniş məbləği</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatAzn(calc.downPaymentAzn)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Kredit məbləği</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatAzn(calc.loanAmountAzn)}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 lg:col-span-5">
          <h4 className="text-sm font-bold text-slate-900">
            Kirayə və Özünüödəmə Göstəriciləri
          </h4>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">Təxmini aylıq kirayə gəliri</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatAzn(mortgageYield.estimatedMonthlyRentAzn)}/ay
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">İllik kirayə gəlirliliyi</span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {mortgageYield.grossRentalYieldPct}%
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">Xalis illik gəlirlilik</span>
            <span className="font-semibold text-slate-800 tabular-nums">
              {mortgageYield.netRentalYieldPct}%
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm">
            <span className="text-slate-600">Özünüödəmə müddəti</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {mortgageYield.paybackYears} il
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
