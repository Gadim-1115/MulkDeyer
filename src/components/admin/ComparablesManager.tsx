"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { apiJson } from "@/lib/client/api";
import {
  formatAzn,
  formatAzNumber,
  PROPERTY_TYPE_LABELS_AZ,
  REPAIR_LEVEL_LABELS_AZ,
} from "@/lib/valuation/format";
import type { PropertyType, RepairLevel } from "@/types/valuation";

export interface ComparableRowView {
  id: string;
  titleAz: string;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz?: string | null;
  propertyType: PropertyType;
  areaSqm: number;
  rooms: number;
  repairLevel?: RepairLevel;
  priceAzn: number;
  pricePerSqmAzn: number;
  sourcePortal: string;
  sourceUrl?: string | null;
}

export interface PortalCountView {
  portal: string;
  count: number;
}

export interface AdminComparablesInitialData {
  comparables: ComparableRowView[];
  totalCount: number;
  realPortalCount: number;
  filteredCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  portalCounts: PortalCountView[];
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

export function ComparablesManager({
  initialData,
}: {
  initialData: AdminComparablesInitialData;
}) {
  const router = useRouter();
  const [items, setItems] = useState<ComparableRowView[]>(initialData.comparables);
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [realPortalCount, setRealPortalCount] = useState(
    initialData.realPortalCount,
  );
  const [filteredCount, setFilteredCount] = useState(initialData.filteredCount);
  const [page, setPage] = useState(initialData.page);
  const [pageSize, setPageSize] = useState(initialData.pageSize);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [portalCounts, setPortalCounts] = useState<PortalCountView[]>(
    initialData.portalCounts,
  );

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [portalFilter, setPortalFilter] = useState("all");
  const [propertyTypeFilter, setPropertyTypeFilter] = useState("all");
  const [onlyReal, setOnlyReal] = useState(false);
  const [loadingList, setLoadingList] = useState(false);

  // Create form state
  const [title, setTitle] = useState("");
  const [cityOrRegion, setCityOrRegion] = useState("Bakı");
  const [district, setDistrict] = useState("Yasamal");
  const [propertyType, setPropertyType] = useState<PropertyType>("yeni_tikili");
  const [areaSqm, setAreaSqm] = useState("95");
  const [rooms, setRooms] = useState("3");
  const [priceAzn, setPriceAzn] = useState("220000");
  const [sourcePortal, setSourcePortal] = useState("bina.az");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function fetchList(next: {
    page?: number;
    pageSize?: number;
    search?: string;
    portal?: string;
    propertyType?: string;
    onlyReal?: boolean;
  }) {
    const p = next.page ?? page;
    const ps = next.pageSize ?? pageSize;
    const sq = next.search ?? searchQuery;
    const pf = next.portal ?? portalFilter;
    const ptf = next.propertyType ?? propertyTypeFilter;
    const orf = next.onlyReal ?? onlyReal;

    setLoadingList(true);
    const qs = new URLSearchParams({
      page: String(p),
      pageSize: String(ps),
    });
    if (sq.trim()) qs.set("search", sq.trim());
    if (pf && pf !== "all") qs.set("portal", pf);
    if (ptf && ptf !== "all") qs.set("propertyType", ptf);
    if (orf) qs.set("onlyReal", "true");

    const res = await apiJson<AdminComparablesInitialData>(
      `/api/admin/comparables?${qs.toString()}`,
      "GET",
    );
    setLoadingList(false);

    if (res.ok && res.data.comparables) {
      setItems(res.data.comparables);
      setTotalCount(res.data.totalCount);
      setRealPortalCount(res.data.realPortalCount);
      setFilteredCount(res.data.filteredCount);
      setPage(res.data.page);
      setPageSize(res.data.pageSize);
      setTotalPages(res.data.totalPages);
      if (Array.isArray(res.data.portalCounts)) {
        setPortalCounts(res.data.portalCounts);
      }
    } else {
      setError(res.data.error ?? "Elan siyahısı yüklənə bilmədi");
    }
  }

  async function handleFilterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await fetchList({ page: 1 });
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    const res = await apiJson<{ comparable?: ComparableRowView }>(
      "/api/admin/comparables",
      "POST",
      {
        title,
        cityOrRegion,
        district: cityOrRegion === "Bakı" ? district : null,
        propertyType,
        areaSqm: Number(areaSqm),
        rooms: Number(rooms),
        priceAzn: Number(priceAzn),
        sourcePortal,
      },
    );
    setBusy(false);

    if (res.ok && res.data.comparable) {
      setTitle("");
      setNotice("Yeni müqayisəli elan əlavə edildi.");
      await fetchList({ page: 1 });
      router.refresh();
    } else {
      setError(res.data.error ?? "Elan əlavə edilə bilmədi");
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setNotice(null);
    const res = await apiJson(`/api/admin/comparables/${id}`, "DELETE");
    if (res.ok) {
      setNotice("Elan silindi.");
      await fetchList({});
      router.refresh();
    } else {
      setError(res.data.error ?? "Elan silinə bilmədi");
    }
  }

  return (
    <div className="space-y-6">
      {/* Database Inventory Summary & Portal Distribution */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Cəmi aktiv müqayisəli elan
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
            {formatAzNumber(totalCount, 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Linkli real portal elanları
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
            {formatAzNumber(realPortalCount, 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Hazırkı filtrdə / səhifədə
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-sky-700">
            {formatAzNumber(filteredCount, 0)}{" "}
            <span className="text-xs font-medium text-slate-500">
              ({items.length} göstərilir)
            </span>
          </p>
        </div>
      </div>

      {portalCounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setPortalFilter("all");
              void fetchList({ portal: "all", page: 1 });
            }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              portalFilter === "all"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            Hamısı ({formatAzNumber(totalCount, 0)})
          </button>
          {portalCounts.map((pc) => (
            <button
              key={pc.portal}
              type="button"
              onClick={() => {
                setPortalFilter(pc.portal);
                void fetchList({ portal: pc.portal, page: 1 });
              }}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                portalFilter === pc.portal
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50"
              }`}
            >
              {pc.portal} ({formatAzNumber(pc.count, 0)})
            </button>
          ))}
        </div>
      )}

      {/* Add Comparable Form */}
      <form
        onSubmit={handleCreate}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700">
            Elan başlığı
            <input
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Məs: Yasamalda 3 otaqlı yeni tikili"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-700">
          Şəhər / Region
          <input
            required
            value={cityOrRegion}
            onChange={(e) => setCityOrRegion(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Rayon (Bakı üçün)
          <input
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Əmlak növü
          <select
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value as PropertyType)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {Object.entries(PROPERTY_TYPE_LABELS_AZ).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Sahə (m²)
          <input
            type="number"
            required
            min={10}
            value={areaSqm}
            onChange={(e) => setAreaSqm(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Otaq sayı
          <input
            type="number"
            required
            min={1}
            max={30}
            value={rooms}
            onChange={(e) => setRooms(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Qiymət (AZN)
          <input
            type="number"
            required
            min={1000}
            value={priceAzn}
            onChange={(e) => setPriceAzn(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>

        <label className="block text-xs font-medium text-slate-700">
          Mənbə portal
          <input
            value={sourcePortal}
            onChange={(e) => setSourcePortal(e.target.value)}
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
            Elan əlavə et
          </button>
        </div>
      </form>

      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {/* Search & Filter Toolbar */}
      <form
        onSubmit={handleFilterSubmit}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <label className="min-w-[200px] flex-1 text-xs font-medium text-slate-700">
          Axtarış (küçə, rayon, başlıq, link)
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Məs: Hüseyn Cavid, Yasamal, Ağ Şəhər..."
              className="block w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-sm text-slate-900"
            />
          </div>
        </label>

        <label className="text-xs font-medium text-slate-700">
          Əmlak növü
          <select
            value={propertyTypeFilter}
            onChange={(e) => {
              const v = e.target.value;
              setPropertyTypeFilter(v);
              void fetchList({ propertyType: v, page: 1 });
            }}
            className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">Bütün növlər</option>
            {Object.entries(PROPERTY_TYPE_LABELS_AZ).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-slate-700">
          Səhifədə sayı
          <select
            value={pageSize}
            onChange={(e) => {
              const nextSize = Number(e.target.value);
              setPageSize(nextSize);
              void fetchList({ pageSize: nextSize, page: 1 });
            }}
            className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value={50}>50 sətir</option>
            <option value={100}>100 sətir</option>
            <option value={200}>200 sətir</option>
          </select>
        </label>

        <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={onlyReal}
            onChange={(e) => {
              const nextReal = e.target.checked;
              setOnlyReal(nextReal);
              void fetchList({ onlyReal: nextReal, page: 1 });
            }}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
          />
          Yalnız real linkli elanlar
        </label>

        <button
          type="submit"
          disabled={loadingList}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {loadingList ? "Yüklənir..." : "Axtar"}
        </button>
      </form>

      {/* Listings Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Başlıq</th>
              <th className="px-4 py-3">Ərazi</th>
              <th className="px-4 py-3 text-right">Sahə / Otaq</th>
              <th className="px-4 py-3 text-right">Qiymət</th>
              <th className="px-4 py-3">Mənbə</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => {
              const safeHref = isSafeExternalHttpUrl(item.sourceUrl);
              const locText = [
                item.cityNameAz,
                item.districtNameAz,
                item.microDistrictNameAz,
              ]
                .filter(Boolean)
                .join(", ");

              return (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1 hover:text-emerald-700 hover:underline"
                      >
                        <span>{item.titleAz}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-emerald-600" />
                      </a>
                    ) : (
                      item.titleAz
                    )}
                    {item.repairLevel && (
                      <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                        {REPAIR_LEVEL_LABELS_AZ[item.repairLevel]}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{locText}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-700">
                    {item.areaSqm} m² · {item.rooms} otaq
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                    {formatAzn(item.priceAzn)}
                    <span className="block text-[11px] font-normal text-slate-500">
                      {formatAzn(item.pricePerSqmAzn)}/m²
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    <div>{item.sourcePortal}</div>
                    {safeHref && (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="mt-0.5 inline-flex items-center gap-0.5 font-semibold text-emerald-700 hover:underline"
                      >
                        Elana keç <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  Seçilmiş filtr üzrə elan tapılmadı.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
        <span>
          Səhifə <strong className="text-slate-900">{page}</strong> /{" "}
          <strong className="text-slate-900">{totalPages}</strong> • Cəmi{" "}
          <strong className="text-slate-900">
            {formatAzNumber(filteredCount, 0)}
          </strong>{" "}
          elan
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loadingList}
            onClick={() => void fetchList({ page: page - 1 })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Əvvəlki
          </button>
          <button
            type="button"
            disabled={page >= totalPages || loadingList}
            onClick={() => void fetchList({ page: page + 1 })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Növbəti
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
