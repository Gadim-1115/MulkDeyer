import type { Metadata } from "next";
import Link from "next/link";
import { Eye, Heart, Share2 } from "lucide-react";
import { parseHistoryQuery, queryValuationHistory } from "@/lib/account/history";
import { requirePageSession } from "@/lib/auth/page-guard";
import { formatAzn, PROPERTY_TYPE_LABELS_AZ } from "@/lib/valuation/format";
import type { PropertyType } from "@/types/valuation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Qiymətləndirmələrim — MülkDəyər" };

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

function buildQuery(params: SearchParams, overrides: Record<string, string>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const val = firstValue(v);
    if (val) usp.set(k, val);
  }
  for (const [k, v] of Object.entries(overrides)) usp.set(k, v);
  return `?${usp.toString()}`;
}

const SORT_OPTIONS: Array<[string, string]> = [
  ["createdAt", "Tarix"],
  ["estimatedPriceAzn", "Qiymət"],
  ["areaSqm", "Sahə"],
  ["pricePerSqmAzn", "1 m² qiyməti"],
  ["confidenceScore", "Dəqiqlik"],
];

const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200";

export default async function AccountHomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePageSession("/hesabim");
  const params = await searchParams;

  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const val = firstValue(v);
    if (val) usp.set(k, val);
  }
  const query = parseHistoryQuery(usp);
  const history = await queryValuationHistory(session.userId, query);
  const totalPages = Math.max(1, Math.ceil(history.total / history.pageSize));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Xoş gəldiniz</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{session.fullName}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Qalan kredit</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">
            {session.role === "ADMIN" ? "Limitsiz" : session.credits}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Paket</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{session.planTier}</p>
        </div>
      </div>

      <form
        method="get"
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <label className="block text-xs font-medium text-slate-700 lg:col-span-1">
          Şəhər / Region
          <input name="city" defaultValue={query.city ?? ""} className={inputClass} />
        </label>
        <label className="block text-xs font-medium text-slate-700 lg:col-span-1">
          Rayon
          <input name="district" defaultValue={query.district ?? ""} className={inputClass} />
        </label>
        <label className="block text-xs font-medium text-slate-700 lg:col-span-1">
          Axtarış
          <input name="search" defaultValue={query.search ?? ""} className={inputClass} />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Sıralama
          <select name="sort" defaultValue={query.sort ?? "createdAt"} className={inputClass}>
            {SORT_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-700">
          İstiqamət
          <select name="dir" defaultValue={query.dir === "asc" ? "asc" : "desc"} className={inputClass}>
            <option value="desc">Azalan</option>
            <option value="asc">Artan</option>
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Filtrlə
          </button>
        </div>
      </form>

      {history.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            {history.total === 0 && !query.city && !query.district && !query.search
              ? "Hələ heç bir qiymətləndirməniz yoxdur."
              : "Filtrə uyğun qiymətləndirmə tapılmadı."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link
              href="/qiymetlendirme/manual"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Əl ilə qiymətləndir
            </Link>
            <Link
              href="/qiymetlendirme/elan-url"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Elan linki ilə təhlil et
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Tarix</th>
                <th className="px-4 py-3">Ərazi</th>
                <th className="px-4 py-3">Növ</th>
                <th className="px-4 py-3 text-right">Sahə</th>
                <th className="px-4 py-3 text-right">Dəyər</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {new Date(item.createdAt).toLocaleDateString("az-AZ")}
                  </td>
                  <td className="px-4 py-3 text-slate-900">
                    <span className="font-medium">{item.cityNameAz}</span>
                    {item.districtNameAz ? `, ${item.districtNameAz}` : ""}
                    {item.microDistrictNameAz ? ` — ${item.microDistrictNameAz}` : ""}
                    <span className="ml-2 inline-flex gap-1 align-middle">
                      {item.isFavorite ? <Heart className="h-3.5 w-3.5 text-rose-500" aria-label="Seçilmiş" /> : null}
                      {item.isShared ? <Share2 className="h-3.5 w-3.5 text-sky-500" aria-label="Paylaşılıb" /> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {PROPERTY_TYPE_LABELS_AZ[item.propertyType as PropertyType] ?? item.propertyType}
                    {item.mode === "url" ? " · elan" : ""}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700">
                    {item.areaSqm} m²
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                    {formatAzn(item.estimatedPriceAzn)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/hesabim/hesabat/${item.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      <Eye className="h-3.5 w-3.5" /> Hesabata bax
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <nav aria-label="Səhifələmə" className="flex items-center justify-between text-sm">
          {history.page > 1 ? (
            <Link
              href={buildQuery(params, { page: String(history.page - 1) })}
              className="font-medium text-emerald-700 hover:underline"
            >
              ← Əvvəlki
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-500">
            {history.page} / {totalPages}
          </span>
          {history.page < totalPages ? (
            <Link
              href={buildQuery(params, { page: String(history.page + 1) })}
              className="font-medium text-emerald-700 hover:underline"
            >
              Növbəti →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
