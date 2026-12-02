"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Search } from "lucide-react";
import { apiJson } from "@/lib/client/api";
import { formatAzn, PROPERTY_TYPE_LABELS_AZ } from "@/lib/valuation/format";
import type { PropertyType } from "@/types/valuation";

export interface BenchmarkRowView {
  id: string;
  benchmarkKey: string;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz: string | null;
  propertyType: PropertyType;
  basePricePerSqmAzn: number;
  landPricePerSotAzn: number;
  isActive: boolean;
}

export function BenchmarksManager({
  initialBenchmarks,
}: {
  initialBenchmarks: BenchmarkRowView[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialBenchmarks);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Record<string, { sqm: string; sot: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleRows = rows
    .filter((r) => (typeFilter === "all" ? true : r.propertyType === typeFilter))
    .filter((r) => {
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return `${r.cityNameAz} ${r.districtNameAz ?? ""} ${r.microDistrictNameAz ?? ""}`
        .toLowerCase()
        .includes(q);
    })
    .slice(0, 80);

  async function handleSave(row: BenchmarkRowView) {
    setError(null);
    setNotice(null);
    const draft = editing[row.id];
    const sqm = Number(draft?.sqm ?? row.basePricePerSqmAzn);
    const sot = Number(draft?.sot ?? row.landPricePerSotAzn);

    setBusyId(row.id);
    const res = await apiJson<{ benchmark?: { basePricePerSqmAzn: number; landPricePerSotAzn: number } }>(
      `/api/admin/benchmarks/${row.id}`,
      "PATCH",
      {
        basePricePerSqmAzn: sqm,
        landPricePerSotAzn: sot,
        reason: "Admin panel bazar kalibrləməsi",
      },
    );
    setBusyId(null);

    if (res.ok) {
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...item, basePricePerSqmAzn: sqm, landPricePerSotAzn: sot }
            : item,
        ),
      );
      setNotice(`${row.microDistrictNameAz ?? row.districtNameAz ?? row.cityNameAz} indeksi yeniləndi.`);
      router.refresh();
    } else {
      setError(res.data.error ?? "İndeks yenilənə bilmədi");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rayon, mikrorayon və ya şəhər axtar..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Əmlak növü filtri"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
        >
          <option value="all">Bütün əmlak növləri</option>
          {Object.entries(PROPERTY_TYPE_LABELS_AZ).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
      </div>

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

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Ərazi</th>
              <th className="px-4 py-3">Növ</th>
              <th className="px-4 py-3">1 m² (AZN)</th>
              <th className="px-4 py-3">1 sot torpaq (AZN)</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.map((row) => {
              const draft = editing[row.id] ?? {
                sqm: String(row.basePricePerSqmAzn),
                sot: String(row.landPricePerSotAzn),
              };
              return (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {row.microDistrictNameAz ?? row.districtNameAz ?? row.cityNameAz}
                    </p>
                    <p className="text-xs text-slate-500">
                      {row.cityNameAz}
                      {row.districtNameAz ? ` · ${row.districtNameAz}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {PROPERTY_TYPE_LABELS_AZ[row.propertyType] ?? row.propertyType}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min={100}
                      max={100000}
                      value={draft.sqm}
                      onChange={(e) =>
                        setEditing((prev) => ({
                          ...prev,
                          [row.id]: { ...draft, sqm: e.target.value },
                        }))
                      }
                      aria-label={`${row.benchmarkKey} m2 qiyməti`}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums text-slate-900"
                    />
                    <span className="ml-2 text-xs text-slate-400">
                      ({formatAzn(row.basePricePerSqmAzn)})
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min={500}
                      max={5000000}
                      value={draft.sot}
                      onChange={(e) =>
                        setEditing((prev) => ({
                          ...prev,
                          [row.id]: { ...draft, sot: e.target.value },
                        }))
                      }
                      aria-label={`${row.benchmarkKey} sot qiyməti`}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums text-slate-900"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => handleSave(row)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Saxla
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
