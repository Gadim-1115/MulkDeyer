import { Sofa } from "lucide-react";
import {
  formatAzn,
  FURNITURE_BRAND_LABELS_AZ,
  FURNITURE_CONDITION_LABELS_AZ,
} from "@/lib/valuation/format";
import type { FurnitureItemBreakdown } from "@/types/valuation";

interface FurnitureBreakdownTableProps {
  items: FurnitureItemBreakdown[];
  furnitureValueAzn: number;
}

export function FurnitureBreakdownTable({
  items,
  furnitureValueAzn,
}: FurnitureBreakdownTableProps) {
  if (items.length === 0) return null;

  return (
    <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
          <Sofa className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            Əşya dəyərləndirilməsi
          </h3>
          <p className="text-xs text-slate-500">
            Brend sinfi, vəziyyət və istifadə müddəti üzrə amortizasiya cədvəli
          </p>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
              <th className="py-2.5 pr-3">Kateqoriya</th>
              <th className="py-2.5 px-3">Brend sinfi</th>
              <th className="py-2.5 px-3">Vəziyyət</th>
              <th className="py-2.5 px-3">İstifadə müddəti</th>
              <th className="py-2.5 px-3">Say</th>
              <th className="py-2.5 pl-3 text-right">Təxmini dəyər (₼)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, idx) => (
              <tr key={idx} className="text-slate-700">
                <td className="py-3 pr-3 font-medium text-slate-900">
                  {item.categoryLabelAz}
                </td>
                <td className="py-3 px-3">
                  {FURNITURE_BRAND_LABELS_AZ[item.brandTier]}
                </td>
                <td className="py-3 px-3">
                  {FURNITURE_CONDITION_LABELS_AZ[item.condition]}
                </td>
                <td className="py-3 px-3">{item.ageYears} il</td>
                <td className="py-3 px-3">{item.quantity}</td>
                <td className="py-3 pl-3 text-right font-semibold text-slate-900 tabular-nums">
                  {formatAzn(item.totalValueAzn)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50/70">
              <td colSpan={5} className="py-3 pr-3 font-bold text-slate-900">
                Cəmi əşya dəyəri
              </td>
              <td className="py-3 pl-3 text-right text-base font-extrabold text-sky-700 tabular-nums">
                {formatAzn(furnitureValueAzn)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
