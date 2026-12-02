import { Layers } from "lucide-react";
import { formatAzn, formatSignedAzn } from "@/lib/valuation/format";
import type { WaterfallStep } from "@/types/valuation";

interface WaterfallReportProps {
  waterfall: WaterfallStep[];
  propertyOnlyAzn: number;
  furnitureValueAzn: number;
  estimatedPriceAzn: number;
}

export function WaterfallReport({
  waterfall,
  propertyOnlyAzn,
  furnitureValueAzn,
  estimatedPriceAzn,
}: WaterfallReportProps) {
  const maxAbsDelta = Math.max(
    1,
    ...waterfall.map((s) => Math.abs(s.deltaAzn)),
  );

  return (
    <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Qiymət Formalaşması
            </h3>
            <p className="text-xs text-slate-500">
              Hər bir amilin yekun AZN dəyərinə təsiri (şəffaf addım-addım bölgü)
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {waterfall.map((step) => {
          const isPositive = step.deltaAzn >= 0;
          const isFurniture = step.category === "furniture";
          const widthPct = Math.max(
            4,
            Math.min(100, Math.round((Math.abs(step.deltaAzn) / maxAbsDelta) * 100)),
          );

          return (
            <div key={step.key} className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-slate-800">{step.labelAz}</span>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-bold tabular-nums ${
                      isFurniture
                        ? "text-sky-700"
                        : isPositive
                          ? "text-emerald-700"
                          : "text-rose-700"
                    }`}
                  >
                    {formatSignedAzn(step.deltaAzn)}
                  </span>
                  <span className="min-w-[92px] text-right text-xs font-medium text-slate-500 tabular-nums">
                    Cəm: {formatAzn(step.runningTotalAzn)}
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${
                    isFurniture
                      ? "bg-sky-500"
                      : isPositive
                        ? "bg-emerald-500"
                        : "bg-rose-500"
                  }`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Əşyasız bazar dəyəri</p>
          <p className="mt-1 text-base font-bold text-slate-900">
            {formatAzn(propertyOnlyAzn)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Əşya və mebel dəyəri (ayrıca)</p>
          <p className="mt-1 text-base font-bold text-sky-700">
            + {formatAzn(furnitureValueAzn)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Yekun bazar dəyəri</p>
          <p className="mt-1 text-base font-extrabold text-emerald-700">
            {formatAzn(estimatedPriceAzn)}
          </p>
        </div>
      </div>
    </section>
  );
}
