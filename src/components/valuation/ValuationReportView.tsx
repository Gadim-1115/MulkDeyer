"use client";

import { AlertTriangle, Printer, ShieldCheck } from "lucide-react";
import { DistrictComparisonChart } from "@/components/charts/DistrictComparisonChart";
import { ComparablesTable } from "@/components/valuation/ComparablesTable";
import { FurnitureBreakdownTable } from "@/components/valuation/FurnitureBreakdownTable";
import { MortgageYieldCard } from "@/components/valuation/MortgageYieldCard";
import { PhotoAnalysisCard } from "@/components/valuation/PhotoAnalysisCard";
import { WaterfallReport } from "@/components/valuation/WaterfallReport";
import { formatAzn, PROPERTY_TYPE_LABELS_AZ, REPAIR_LEVEL_LABELS_AZ } from "@/lib/valuation/format";
import type { ValuationInput, ValuationResult } from "@/types/valuation";

interface ValuationReportViewProps {
  result: ValuationResult;
  input: ValuationInput;
  valuationId?: string | null;
  shareToken?: string | null;
  isRental?: boolean;
}

export function ValuationReportView({
  result,
  input,
  valuationId,
  shareToken,
  isRental = false,
}: ValuationReportViewProps) {
  return (
    <div className="space-y-6">
      <section className="print-card rounded-2xl border border-emerald-200 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Qiymətləndirmə Hesabatı
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
              {result.resolvedLocation?.resolvedLabelAz ?? input.cityOrRegion}
            </h2>
            <p className="mt-1.5 text-xs font-medium text-slate-300">
              {PROPERTY_TYPE_LABELS_AZ[input.propertyType] ?? input.propertyType} ·{" "}
              {input.areaSqm} m² · {input.rooms} otaq
              {input.floor !== undefined && input.totalFloors !== undefined
                ? ` · ${input.floor}/${input.totalFloors} mərtəbə`
                : ""}
              {" · "}
              {REPAIR_LEVEL_LABELS_AZ[input.repairLevel] ?? input.repairLevel}
            </p>
            {valuationId && (
              <p className="mt-1 text-xs text-slate-400">
                Hesabat ID: {valuationId}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Etibarlılıq / Dəqiqlik: {result.confidenceScore}% —{" "}
              {result.confidenceLabel}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="print:hidden inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <Printer className="h-3.5 w-3.5" />
              Çap et / PDF kimi saxla
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white/10 p-4 backdrop-blur">
            <p className="text-xs text-slate-300">Təxmini bazar dəyəri (Yekun)</p>
            <p className="mt-1.5 text-2xl font-extrabold text-emerald-300 tabular-nums">
              {formatAzn(result.estimatedPriceAzn)}
            </p>
          </div>

          <div className="rounded-xl bg-white/5 p-4">
            <p className="text-xs text-slate-300">Əşyasız əmlak dəyəri</p>
            <p className="mt-1.5 text-xl font-bold text-white tabular-nums">
              {formatAzn(result.propertyOnlyAzn)}
            </p>
          </div>

          <div className="rounded-xl bg-white/5 p-4">
            <p className="text-xs text-slate-300">Əşya və mebel dəyəri</p>
            <p className="mt-1.5 text-xl font-bold text-sky-300 tabular-nums">
              + {formatAzn(result.furnitureValueAzn)}
            </p>
          </div>

          <div className="rounded-xl bg-white/5 p-4">
            <p className="text-xs text-slate-300">1 m² orta qiyməti</p>
            <p className="mt-1.5 text-xl font-bold text-white tabular-nums">
              {formatAzn(result.pricePerSqmAzn)}/m²
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Rayon/zona ortalaması: {formatAzn(result.districtAvgPerSqmAzn)}/m²
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-slate-900/70 px-4 py-3 text-xs text-slate-200">
          <span className="font-semibold text-emerald-300">Qiymət diapazonu:</span>{" "}
          Minimum: {formatAzn(result.minPriceAzn)} — Gözlənilən:{" "}
          {formatAzn(result.estimatedPriceAzn)} — Maksimum:{" "}
          {formatAzn(result.maxPriceAzn)}
        </div>
      </section>

      {result.areaTransparency &&
        result.areaTransparency.effectiveAreaSqm <
          result.areaTransparency.declaredAreaSqm && (
          <section className="rounded-2xl border border-sky-200 bg-sky-50/80 p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Sahə Şəffaflığı Analizi (Elan vs Rəsmi Çıxarış Kvadratı)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              {result.areaTransparency.explanationAz}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-white p-3 shadow-xs">
                <p className="text-[11px] text-slate-500">Elan / Ümumi sahə</p>
                <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {result.areaTransparency.declaredAreaSqm} m²
                </p>
              </div>
              <div className="rounded-xl bg-white p-3 shadow-xs">
                <p className="text-[11px] text-slate-500">
                  Çıxarış (Rəsmi / Təxmini)
                </p>
                <p className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                  {result.areaTransparency.estimatedDeedAreaSqm} m²
                </p>
              </div>
              <div className="rounded-xl bg-white p-3 shadow-xs">
                <p className="text-[11px] text-slate-500">
                  Effektiv hesablama sahəsi
                </p>
                <p className="mt-0.5 text-base font-bold text-sky-700 tabular-nums">
                  {result.areaTransparency.effectiveAreaSqm} m² (
                  {result.areaTransparency.shrinkagePct}%)
                </p>
              </div>
              <div className="rounded-xl bg-white p-3 shadow-xs">
                <p className="text-[11px] text-slate-500">
                  Korreksiya təsiri
                </p>
                <p className="mt-0.5 text-base font-bold text-rose-700 tabular-nums">
                  {formatAzn(result.areaTransparency.adjustmentAzn)}
                </p>
              </div>
            </div>
          </section>
        )}

      {result.warnings.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1 text-xs text-amber-900">
              <p className="font-bold">Analitik xəbərdarlıqlar:</p>
              <ul className="list-disc space-y-1 pl-4">
                {result.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <WaterfallReport
        waterfall={result.waterfall}
        propertyOnlyAzn={result.propertyOnlyAzn}
        furnitureValueAzn={result.furnitureValueAzn}
        estimatedPriceAzn={result.estimatedPriceAzn}
      />

      {result.photoAnalysis && (
        <PhotoAnalysisCard
          photoAnalysis={result.photoAnalysis}
          declaredRepairLevel={input.repairLevel}
          photoIds={input.photoIds}
          shareToken={shareToken}
        />
      )}

      {input.isFurnished && (
        <FurnitureBreakdownTable
          items={result.furnitureBreakdown}
          furnitureValueAzn={result.furnitureValueAzn}
        />
      )}

      {result.comparablesSummary && (
        <ComparablesTable
          comparablesSummary={result.comparablesSummary}
          askingPriceAzn={input.askingPriceAzn}
          estimatedPriceAzn={result.estimatedPriceAzn}
          areaSqm={input.areaSqm}
          isRental={isRental}
        />
      )}

      <DistrictComparisonChart
        subjectPricePerSqmAzn={result.pricePerSqmAzn}
        subjectLabelAz={
          result.resolvedLocation?.resolvedLabelAz ?? input.cityOrRegion
        }
        currentDistrictBenchmarkSqm={result.districtAvgPerSqmAzn}
        citySlug={result.resolvedLocation?.citySlug ?? input.cityOrRegion}
        districtSlug={
          result.resolvedLocation?.districtSlug ?? input.district ?? null
        }
        propertyType={input.propertyType}
        comparablesSummary={result.comparablesSummary}
      />

      <MortgageYieldCard
        key={valuationId ?? `${result.estimatedPriceAzn}-${result.mortgageYield.isMortgageEligible}`}
        estimatedPriceAzn={result.estimatedPriceAzn}
        mortgageYield={result.mortgageYield}
      />

      <div className="rounded-xl border border-slate-200 bg-slate-100/70 px-4 py-3 text-xs text-slate-600">
        <strong>Məlumatlandırma:</strong> Bu qiymətləndirmə hesabatı MülkDəyər
        bazar indeksləri, daxil edilmiş texniki parametrlər və foto analizi
        əsasında hesablanmış analitik bazar təxminidir; rəsmi bank girovu və ya
        notarial ekspertiza sənədini əvəz etmir.
      </div>
    </div>
  );
}
