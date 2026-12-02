"use client";

import { Plus, Sofa, Trash2 } from "lucide-react";
import {
  FURNITURE_BRAND_LABELS_AZ,
  FURNITURE_CATEGORY_LABELS_AZ,
  FURNITURE_CONDITION_LABELS_AZ,
} from "@/lib/valuation/format";
import { FURNITURE_MAX_QTY } from "@/lib/valuation/furniture";
import type {
  FurnitureBrandTier,
  FurnitureCategory,
  FurnitureCondition,
  FurnitureItemInput,
} from "@/types/valuation";

interface FurnitureBuilderProps {
  isFurnished: boolean;
  onIsFurnishedChange: (value: boolean) => void;
  quickFurnishedMode: boolean;
  onQuickFurnishedModeChange: (value: boolean) => void;
  quickFurnitureCondition: FurnitureCondition;
  onQuickFurnitureConditionChange: (value: FurnitureCondition) => void;
  items: FurnitureItemInput[];
  onItemsChange: (items: FurnitureItemInput[]) => void;
}

const CATEGORIES = Object.keys(
  FURNITURE_CATEGORY_LABELS_AZ,
) as FurnitureCategory[];
const BRAND_TIERS = Object.keys(
  FURNITURE_BRAND_LABELS_AZ,
) as FurnitureBrandTier[];
const CONDITIONS = Object.keys(
  FURNITURE_CONDITION_LABELS_AZ,
) as FurnitureCondition[];

export function FurnitureBuilder({
  isFurnished,
  onIsFurnishedChange,
  quickFurnishedMode,
  onQuickFurnishedModeChange,
  quickFurnitureCondition,
  onQuickFurnitureConditionChange,
  items,
  onItemsChange,
}: FurnitureBuilderProps) {
  function handleAddRow() {
    if (items.length >= 30) return;
    onItemsChange([
      ...items,
      {
        category: "qonaq_otagi",
        brandTier: "standart",
        condition: "yaxsi",
        ageYears: 2,
        quantity: 1,
      },
    ]);
  }

  function handleUpdateRow(index: number, patch: Partial<FurnitureItemInput>) {
    const next = items.map((row, idx) => {
      if (idx !== index) return row;
      const merged = { ...row, ...patch };
      const maxQty = FURNITURE_MAX_QTY[merged.category];
      if (merged.quantity > maxQty) {
        merged.quantity = maxQty;
      }
      return merged;
    });
    onItemsChange(next);
  }

  function handleRemoveRow(index: number) {
    onItemsChange(items.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-center gap-3">
          <input
            id="isFurnished"
            type="checkbox"
            checked={isFurnished}
            onChange={(e) => onIsFurnishedChange(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          <label
            htmlFor="isFurnished"
            className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900"
          >
            <Sofa className="h-4 w-4 text-emerald-600" />
            Əşyalı / Mebelli
          </label>
        </div>
        <span className="text-xs text-slate-500">
          Əşya dəyəri əmlakın əşyasız qiymətindən ayrıca hesablanır (maks. 35%).
        </span>
      </div>

      {isFurnished && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <input
                id="quickFurnishedMode"
                type="checkbox"
                checked={quickFurnishedMode}
                onChange={(e) => onQuickFurnishedModeChange(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <label
                htmlFor="quickFurnishedMode"
                className="cursor-pointer text-sm font-medium text-slate-800"
              >
                Ümumi əşyalı qiymətləndirmə (Sürətli paket)
              </label>
            </div>
            {!quickFurnishedMode && (
              <button
                type="button"
                onClick={handleAddRow}
                disabled={items.length >= 30}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Əşya əlavə et
              </button>
            )}
          </div>

          {quickFurnishedMode ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="quickFurnitureCondition"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Əşyaların ümumi vəziyyəti
                </label>
                <select
                  id="quickFurnitureCondition"
                  value={quickFurnitureCondition}
                  onChange={(e) =>
                    onQuickFurnitureConditionChange(
                      e.target.value as FurnitureCondition,
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {FURNITURE_CONDITION_LABELS_AZ[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <p className="text-xs text-slate-500">
                  Otaq sayı və seçilmiş ümumi vəziyyət əsasında təxmini mebel paketi
                  hesablanacaq.
                </p>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-600">
              Siyahıda əşya yoxdur. &ldquo;Əşya əlavə et&rdquo; düyməsi ilə mebel və
              texnika əlavə edin (əks halda otaq sayına uyğun təxmini paket tətbiq
              olunacaq).
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item, idx) => {
                const maxQty = FURNITURE_MAX_QTY[item.category];
                return (
                  <div
                    key={idx}
                    className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`furniture-cat-${idx}`}
                        className="block text-xs font-medium text-slate-600"
                      >
                        Kateqoriya
                      </label>
                      <select
                        id={`furniture-cat-${idx}`}
                        value={item.category}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            category: e.target.value as FurnitureCategory,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {FURNITURE_CATEGORY_LABELS_AZ[cat]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor={`furniture-brand-${idx}`}
                        className="block text-xs font-medium text-slate-600"
                      >
                        Brend sinfi
                      </label>
                      <select
                        id={`furniture-brand-${idx}`}
                        value={item.brandTier}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            brandTier: e.target.value as FurnitureBrandTier,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        {BRAND_TIERS.map((b) => (
                          <option key={b} value={b}>
                            {FURNITURE_BRAND_LABELS_AZ[b]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`furniture-cond-${idx}`}
                        className="block text-xs font-medium text-slate-600"
                      >
                        Vəziyyət
                      </label>
                      <select
                        id={`furniture-cond-${idx}`}
                        value={item.condition}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            condition: e.target.value as FurnitureCondition,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        {CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {FURNITURE_CONDITION_LABELS_AZ[c]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor={`furniture-age-${idx}`}
                        className="block text-xs font-medium text-slate-600"
                      >
                        İstifadə müddəti (il)
                      </label>
                      <input
                        id={`furniture-age-${idx}`}
                        type="number"
                        min={0}
                        max={50}
                        value={item.ageYears}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            ageYears: Math.max(
                              0,
                              Math.min(50, Number(e.target.value) || 0),
                            ),
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div className="flex items-end gap-2 sm:col-span-2">
                      <div className="flex-1">
                        <label
                          htmlFor={`furniture-qty-${idx}`}
                          className="block text-xs font-medium text-slate-600"
                        >
                          Say
                        </label>
                        <input
                          id={`furniture-qty-${idx}`}
                          type="number"
                          min={1}
                          max={maxQty}
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              quantity: Math.max(
                                1,
                                Math.min(maxQty, Number(e.target.value) || 1),
                              ),
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        aria-label="Əşyanı sil"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
