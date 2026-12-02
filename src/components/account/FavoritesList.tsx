"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Trash2 } from "lucide-react";
import { apiJson } from "@/lib/client/api";
import { formatAzn, PROPERTY_TYPE_LABELS_AZ } from "@/lib/valuation/format";
import type { PropertyType } from "@/types/valuation";

export interface FavoriteListItem {
  id: string;
  valuationId: string;
  note: string | null;
  createdAt: string;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz: string | null;
  propertyType: string;
  areaSqm: number;
  rooms: number;
  estimatedPriceAzn: number;
}

export function FavoritesList({ initialItems }: { initialItems: FavoriteListItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSaveNote(id: string) {
    setError(null);
    setBusyId(id);
    const res = await apiJson(`/api/account/favorites/${id}`, "PATCH", {
      note: draftNote.trim() ? draftNote.trim() : null,
    });
    setBusyId(null);

    if (res.ok) {
      const nextNote = draftNote.trim() ? draftNote.trim() : null;
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, note: nextNote } : it)));
      setEditingId(null);
      router.refresh();
    } else {
      setError(res.data.error ?? "Qeyd yenilənə bilmədi");
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setBusyId(id);
    const res = await apiJson(`/api/account/favorites/${id}`, "DELETE");
    setBusyId(null);

    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== id));
      router.refresh();
    } else {
      setError(res.data.error ?? "Seçilmişlərdən silinə bilmədi");
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-800">
          Hələ seçilmiş qiymətləndirməniz yoxdur.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link
            href="/hesabim"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Tarixçəyə bax
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item) => {
          const isEditing = editingId === item.id;
          const isBusy = busyId === item.id;
          return (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {item.cityNameAz}
                      {item.districtNameAz ? `, ${item.districtNameAz}` : ""}
                      {item.microDistrictNameAz ? ` — ${item.microDistrictNameAz}` : ""}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {PROPERTY_TYPE_LABELS_AZ[item.propertyType as PropertyType] ?? item.propertyType} ·{" "}
                      {item.areaSqm} m² · {item.rooms} otaq
                    </p>
                  </div>
                  <p className="text-lg font-extrabold tabular-nums text-emerald-700">
                    {formatAzn(item.estimatedPriceAzn)}
                  </p>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        aria-label="Qeyd"
                        className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveNote(item.id)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Yadda saxla
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Ləğv et
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700">
                      {item.note || "Qeyd əlavə edilməyib."}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <Link
                  href={`/hesabim/hesabat/${item.valuationId}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Hesabata bax
                </Link>

                <div className="flex items-center gap-2">
                  {!isEditing ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setDraftNote(item.note ?? "");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Qeydi düzəlt
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(item.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Sil
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
