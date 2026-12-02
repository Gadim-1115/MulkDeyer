"use client";

import { ExternalLink, Scale } from "lucide-react";
import {
  DOCUMENT_TYPE_LABELS_AZ,
  formatAzn,
  formatAzNumber,
  REPAIR_LEVEL_LABELS_AZ,
} from "@/lib/valuation/format";
import type { ComparablesSummary } from "@/types/valuation";

interface ComparablesTableProps {
  comparablesSummary: ComparablesSummary | null;
  askingPriceAzn?: number | null;
  estimatedPriceAzn: number;
  areaSqm: number;
  isRental?: boolean;
}

function isSafeExternalHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const u = new URL(rawUrl);
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function ComparablesTable({
  comparablesSummary,
  askingPriceAzn,
  estimatedPriceAzn,
  areaSqm,
  isRental = false,
}: ComparablesTableProps) {
  if (!comparablesSummary || comparablesSummary.count === 0) {
    return (
      <section className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <Scale className="h-5 w-5 text-emerald-600" />
          <h3 className="text-base font-bold text-slate-900">
            Oxşar elanlarla müqayisə (Oxşar elanlar)
          </h3>
        </div>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm font-medium text-slate-600">
          Kifayət qədər oxşar elan tapılmadı
        </div>
      </section>
    );
  }

  const hasAskingSale =
    !isRental &&
    askingPriceAzn !== undefined &&
    askingPriceAzn !== null &&
    askingPriceAzn > 0;
  const askingPerSqm =
    hasAskingSale && areaSqm > 0
      ? Math.round(askingPriceAzn / areaSqm)
      : null;

  const badgeTone =
    comparablesSummary.verdict === "baha"
      ? "border-rose-200 bg-rose-50 text-rose-800"
      : comparablesSummary.verdict === "ucuz"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-sky-200 bg-sky-50 text-sky-800";

  return (
    <section className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-emerald-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Oxşar elanlarla müqayisə (Oxşar elanlar)
            </h3>
            {comparablesSummary.scopeLabelAz && (
              <p className="text-xs text-slate-500">
                {comparablesSummary.scopeLabelAz}
              </p>
            )}
          </div>
        </div>

        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${badgeTone}`}
        >
          {comparablesSummary.verdictLabelAz}
        </span>
      </div>

      {comparablesSummary.deduplicationStats &&
        comparablesSummary.deduplicationStats.mergedDuplicatesCount > 0 && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
            <span className="font-bold">Makler təkrarları təmizləndi:</span>{" "}
            {comparablesSummary.deduplicationStats.rawCount} xam elandan{" "}
            {comparablesSummary.deduplicationStats.mergedDuplicatesCount} təkrar
            makler yerləşdirməsi birləşdirildi (
            {comparablesSummary.deduplicationStats.uniqueCount} unikal mülk üzrə
            süni qiymət artımı kənarlaşdırıldı).
          </div>
        )}

      {hasAskingSale && (
        <div className={`mt-4 rounded-xl border p-4 text-xs sm:text-sm ${badgeTone}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold">Elan qiyməti:</span>{" "}
              <span className="font-extrabold tabular-nums">
                {formatAzn(askingPriceAzn)}
              </span>
              {askingPerSqm !== null && (
                <span className="ml-1 text-xs opacity-80 tabular-nums">
                  ({formatAzn(askingPerSqm)}/m²)
                </span>
              )}
              <span className="mx-2 opacity-60">•</span>
              <span className="font-bold">Hesablanmış bazar dəyəri:</span>{" "}
              <span className="font-extrabold tabular-nums">
                {formatAzn(estimatedPriceAzn)}
              </span>
            </div>
            {comparablesSummary.askingDiffPct !== null && (
              <span className="font-bold tabular-nums">
                {comparablesSummary.askingDiffPct > 0
                  ? `Bazar medianından ${formatAzNumber(comparablesSummary.askingDiffPct, 1)}% yuxarı`
                  : comparablesSummary.askingDiffPct < 0
                    ? `Bazar medianından ${formatAzNumber(Math.abs(comparablesSummary.askingDiffPct), 1)}% aşağı`
                    : "Bazar medianı ilə eyni səviyyədə"}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Müqayisə sayı</p>
          <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {comparablesSummary.count} elan
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Minimum ₼/m²</p>
          <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {formatAzn(comparablesSummary.minPricePerSqmAzn)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Median ₼/m²</p>
          <p className="mt-1 text-lg font-extrabold text-emerald-700 tabular-nums">
            {formatAzn(comparablesSummary.medianPricePerSqmAzn)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Maksimum ₼/m²</p>
          <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {formatAzn(comparablesSummary.maxPricePerSqmAzn)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Bazardakı mövqeyiniz</p>
          <p className="mt-1 text-lg font-extrabold text-sky-700 tabular-nums">
            {comparablesSummary.percentileRank !== null
              ? `${comparablesSummary.percentileRank}% faiz dilimi`
              : "—"}
          </p>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <th className="px-3 py-2.5">Elan / Mənbə</th>
              <th className="px-3 py-2.5">Ərazi</th>
              <th className="px-3 py-2.5">Otaq</th>
              <th className="px-3 py-2.5">Sahə</th>
              <th className="px-3 py-2.5">Mərtəbə</th>
              <th className="px-3 py-2.5">Qiymət (₼)</th>
              <th className="px-3 py-2.5">1 m² (₼)</th>
              <th className="px-3 py-2.5">Oxşarlıq</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {comparablesSummary.items.map((item) => {
              const safeHref = isSafeExternalHttpUrl(item.sourceUrl);
              const locLabel = [
                item.cityNameAz,
                item.districtNameAz,
                item.microDistrictNameAz,
              ]
                .filter(Boolean)
                .join(", ");
              const floorLabel =
                item.floor && item.totalFloors
                  ? `${item.floor}/${item.totalFloors}`
                  : item.floor
                    ? `${item.floor}`
                    : "—";

              return (
                <tr
                  key={item.id}
                  onClick={
                    safeHref
                      ? (e) => {
                          if ((e.target as HTMLElement).closest("a, button")) {
                            return;
                          }
                          window.open(safeHref, "_blank", "noopener,noreferrer");
                        }
                      : undefined
                  }
                  title={safeHref ? "Orijinal elana keçid" : undefined}
                  className={
                    safeHref
                      ? "cursor-pointer transition-colors hover:bg-emerald-50/40"
                      : "hover:bg-slate-50/80"
                  }
                >
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {safeHref ? (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex items-center gap-1 text-slate-900 hover:text-emerald-700 hover:underline"
                        >
                          <span>{item.titleAz}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-emerald-600" />
                        </a>
                      ) : (
                        item.titleAz
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>{item.sourcePortal}</span>
                      {item.duplicateCount && item.duplicateCount > 1 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {item.duplicateCount} makler/portal
                          {item.priceSpreadAzn && item.priceSpreadAzn > 0
                            ? ` · fərq ${formatAzn(item.priceSpreadAzn)}`
                            : ""}
                        </span>
                      )}
                      <span>•</span>
                      <span>{REPAIR_LEVEL_LABELS_AZ[item.repairLevel]}</span>
                      <span>•</span>
                      <span>{DOCUMENT_TYPE_LABELS_AZ[item.documentType]}</span>
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 hover:underline"
                        >
                          Elana keç <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{locLabel}</td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700">
                    {item.rooms}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700">
                    {formatAzNumber(item.areaSqm, 1)} m²
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700">
                    {floorLabel}
                  </td>
                  <td className="px-3 py-2.5 font-bold tabular-nums text-slate-900">
                    {formatAzn(item.priceAzn)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-emerald-700">
                    {formatAzn(item.pricePerSqmAzn)}/m²
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                      {item.similarityScore}%
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
