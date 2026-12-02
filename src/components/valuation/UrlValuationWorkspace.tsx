"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ClipboardPaste,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { FurnitureBuilder } from "@/components/valuation/FurnitureBuilder";
import type { WizardInitialUser } from "@/components/valuation/ManualValuationWizard";
import { ValuationReportView } from "@/components/valuation/ValuationReportView";
import {
  DEMO_LISTING_PRESETS,
  type DemoListingPreset,
} from "@/lib/scraper/demoPresets";
import type { ParsedListingResult } from "@/lib/scraper/listingParser";
import {
  AREA_PROFILE_LABELS_AZ,
  BUILDING_PROJECT_LABELS_AZ,
  DOCUMENT_TYPE_LABELS_AZ,
  PROPERTY_TYPE_LABELS_AZ,
  REPAIR_LEVEL_LABELS_AZ,
} from "@/lib/valuation/format";
import { buildUrlValuationPayload } from "@/lib/valuation/urlPayload";
import {
  getCityOrRegionOptions,
  getDistrictOptions,
  getMicroDistrictOptions,
} from "@/lib/valuation/geography";
import type {
  AreaProfile,
  BuildingProjectType,
  DocumentType,
  FurnitureCondition,
  FurnitureItemInput,
  PropertyType,
  RepairLevel,
  ValuationInput,
  ValuationResult,
} from "@/types/valuation";

interface UrlValuationWorkspaceProps {
  initialUser: WizardInitialUser | null;
  urlScrapingEnabled: boolean;
}

const PROPERTY_TYPES = Object.keys(PROPERTY_TYPE_LABELS_AZ) as PropertyType[];
const BUILDING_PROJECTS = Object.keys(
  BUILDING_PROJECT_LABELS_AZ,
) as BuildingProjectType[];
const URL_DOCUMENT_TYPES = Object.keys(
  DOCUMENT_TYPE_LABELS_AZ,
) as DocumentType[];
const REPAIR_LEVELS = Object.keys(REPAIR_LEVEL_LABELS_AZ) as RepairLevel[];
const AREA_PROFILES = Object.keys(AREA_PROFILE_LABELS_AZ) as AreaProfile[];

export { buildUrlValuationPayload };

export function UrlValuationWorkspace({
  initialUser,
  urlScrapingEnabled,
}: UrlValuationWorkspaceProps) {
  const pasteRef = useRef<HTMLTextAreaElement | null>(null);
  const reportAnchorRef = useRef<HTMLDivElement | null>(null);

  const cityOptions = getCityOrRegionOptions();

  // Source inputs
  const [listingUrl, setListingUrl] = useState("");
  const [pastedHtml, setPastedHtml] = useState("");
  const [activeDemoPresetId, setActiveDemoPresetId] = useState<string | null>(
    null,
  );

  // Furniture options
  const [isFurnished, setIsFurnished] = useState(false);
  const [quickFurnishedMode, setQuickFurnishedMode] = useState(false);
  const [quickFurnitureCondition, setQuickFurnitureCondition] =
    useState<FurnitureCondition>("yaxsi");
  const [furnitureItems, setFurnitureItems] = useState<FurnitureItemInput[]>(
    [],
  );

  // Editable review / override fields (populated after first analysis or toggled)
  const [showOverrides, setShowOverrides] = useState(false);
  const [ovCityOrRegion, setOvCityOrRegion] = useState("baki");
  const [ovDistrict, setOvDistrict] = useState("yasamal");
  const [ovMicroDistrict, setOvMicroDistrict] = useState("");
  const [ovPropertyType, setOvPropertyType] =
    useState<PropertyType>("yeni_tikili");
  const [ovBuildingProject, setOvBuildingProject] =
    useState<BuildingProjectType>("leninqrad");
  const [ovAreaSqm, setOvAreaSqm] = useState("85");
  const [ovAreaProfile, setOvAreaProfile] =
    useState<AreaProfile>("elan_umumi");
  const [ovDeedAreaSqm, setOvDeedAreaSqm] = useState("");
  const [ovBalconyAreaSqm, setOvBalconyAreaSqm] = useState("");
  const [ovLandSot, setOvLandSot] = useState("3");
  const [ovRooms, setOvRooms] = useState("3");
  const [ovFloor, setOvFloor] = useState("5");
  const [ovTotalFloors, setOvTotalFloors] = useState("12");
  const [ovDocumentType, setOvDocumentType] =
    useState<DocumentType>("namelum");
  const [ovRepairLevel, setOvRepairLevel] = useState<RepairLevel>("orta");
  const [ovAskingPriceAzn, setOvAskingPriceAzn] = useState("");

  // Submission & report state
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fetchWarningAz, setFetchWarningAz] = useState<string | null>(null);
  const [insufficientCredits, setInsufficientCredits] = useState(false);
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(
    initialUser ? initialUser.credits : null,
  );
  const [reportData, setReportData] = useState<{
    valuationId: string;
    fetchStatus: "OK" | "PASTE" | "DEMO";
    parsedListing: ParsedListingResult;
    input: ValuationInput;
    result: ValuationResult;
  } | null>(null);

  const districtOptions = getDistrictOptions(ovCityOrRegion);
  const microDistrictOptions = getMicroDistrictOptions(
    ovCityOrRegion,
    ovDistrict,
  );

  function syncOverrideFieldsFromInput(norm: ValuationInput) {
    setOvCityOrRegion(norm.cityOrRegion);
    setOvDistrict(norm.district ?? "");
    setOvMicroDistrict(norm.microDistrict ?? "");
    setOvPropertyType(norm.propertyType);
    if (norm.buildingProject) {
      setOvBuildingProject(norm.buildingProject);
    }
    setOvAreaSqm(String(norm.areaSqm));
    setOvAreaProfile(norm.areaProfile ?? "elan_umumi");
    setOvDeedAreaSqm(
      norm.deedAreaSqm !== undefined ? String(norm.deedAreaSqm) : "",
    );
    setOvBalconyAreaSqm(
      norm.balconyAreaSqm !== undefined ? String(norm.balconyAreaSqm) : "",
    );
    if (norm.landSot !== undefined) {
      setOvLandSot(String(norm.landSot));
    }
    setOvRooms(String(norm.rooms));
    if (norm.floor !== undefined) {
      setOvFloor(String(norm.floor));
    }
    if (norm.totalFloors !== undefined) {
      setOvTotalFloors(String(norm.totalFloors));
    }
    setOvDocumentType(norm.documentType);
    setOvRepairLevel(norm.repairLevel);
    setOvAskingPriceAzn(
      norm.askingPriceAzn !== undefined ? String(norm.askingPriceAzn) : "",
    );
    setIsFurnished(norm.isFurnished);
  }

  function buildOverridesPayload() {
    const areaNum = Number(ovAreaSqm);
    const deedNum = Number(ovDeedAreaSqm);
    const balconyNum = Number(ovBalconyAreaSqm);
    const roomsNum = Number(ovRooms);
    const floorNum = Number(ovFloor);
    const totalFloorsNum = Number(ovTotalFloors);
    const landSotNum = Number(ovLandSot);
    const askingNum = Number(ovAskingPriceAzn);

    const isMultiFloor =
      ovPropertyType === "yeni_tikili" ||
      ovPropertyType === "kohne_tikili" ||
      ovPropertyType === "ofis_kommersiya";
    const isHouse =
      ovPropertyType === "heyet_evi" || ovPropertyType === "bag_evi";

    return {
      cityOrRegion: ovCityOrRegion,
      district: ovCityOrRegion === "baki" ? ovDistrict || null : null,
      microDistrict: ovMicroDistrict || null,
      propertyType: ovPropertyType,
      ...(ovPropertyType === "kohne_tikili"
        ? { buildingProject: ovBuildingProject }
        : {}),
      ...(Number.isFinite(areaNum) && areaNum >= 10
        ? { areaSqm: areaNum }
        : {}),
      areaProfile: ovAreaProfile,
      deedAreaSqm:
        ovDeedAreaSqm.trim() && Number.isFinite(deedNum) && deedNum >= 8
          ? deedNum
          : null,
      balconyAreaSqm:
        ovBalconyAreaSqm.trim() &&
        Number.isFinite(balconyNum) &&
        balconyNum >= 0
          ? balconyNum
          : null,
      ...(isHouse && Number.isFinite(landSotNum) && landSotNum >= 0.5
        ? { landSot: landSotNum }
        : {}),
      ...(Number.isInteger(roomsNum) && roomsNum >= 1
        ? { rooms: roomsNum }
        : {}),
      ...(isMultiFloor && Number.isInteger(floorNum) && floorNum !== 0
        ? { floor: floorNum }
        : {}),
      ...(isMultiFloor &&
      Number.isInteger(totalFloorsNum) &&
      totalFloorsNum >= 1
        ? { totalFloors: totalFloorsNum }
        : {}),
      documentType: ovDocumentType,
      repairLevel: ovRepairLevel,
      askingPriceAzn:
        ovAskingPriceAzn.trim() && Number.isFinite(askingNum) && askingNum > 0
          ? askingNum
          : null,
    };
  }

  async function submitAnalysis(options: {
    demoPreset?: DemoListingPreset;
    applyOverrides?: boolean;
  }) {
    setErrorMessage(null);
    setFetchWarningAz(null);
    setInsufficientCredits(false);

    const trimmedUrl = listingUrl.trim();
    const trimmedPaste = pastedHtml.trim();
    const demoId = options.demoPreset?.id ?? (options.applyOverrides ? activeDemoPresetId : null);

    if (!demoId && !trimmedUrl && !trimmedPaste) {
      setErrorMessage(
        "Zəhmət olmasa elan linkini daxil edin, elan mətnini yapışdırın və ya nümunə elanlardan birini seçin.",
      );
      return;
    }

    if (!demoId && !trimmedUrl && trimmedPaste.length < 10) {
      setErrorMessage("Yapışdırılan elan mətni minimum 10 simvol olmalıdır.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = buildUrlValuationPayload({
        listingUrl,
        pastedHtml,
        activeDemoPresetId,
        demoPreset: options.demoPreset,
        applyOverrides: options.applyOverrides,
        overrides: options.applyOverrides ? buildOverridesPayload() : undefined,
        isFurnished,
        quickFurnishedMode: options.demoPreset ? false : quickFurnishedMode,
        quickFurnitureCondition,
        furnitureItems: options.demoPreset ? [] : furnitureItems,
      });

      if (demoId) {
        setActiveDemoPresetId(demoId);
        if (options.demoPreset) {
          setListingUrl(options.demoPreset.sourceUrl);
          setIsFurnished(options.demoPreset.isFurnishedDefault);
          setQuickFurnishedMode(false);
          setFurnitureItems([]);
        }
      } else {
        setActiveDemoPresetId(null);
      }

      const res = await fetch("/api/valuations/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        errorAz?: string;
        code?: string;
        fetchStatus?: "OK" | "PASTE" | "DEMO" | "BLOCKED" | "TIMEOUT" | "SSRF_BLOCKED" | "INVALID" | "DISABLED";
        valuationId?: string;
        remainingCredits?: number | null;
        parsedListing?: ParsedListingResult;
        normalizedInput?: ValuationInput;
        result?: ValuationResult;
      };

      if (res.status === 402 || body.code === "INSUFFICIENT_CREDITS") {
        setInsufficientCredits(true);
        setErrorMessage(
          body.error ?? "Qiymətləndirmə üçün kifayət qədər kreditiniz yoxdur.",
        );
        return;
      }

      if (!res.ok) {
        const msg =
          body.errorAz ??
          body.error ??
          "Elan təhlil edilə bilmədi. Zəhmət olmasa mətni yapışdıraraq yoxlayın.";
        if (
          body.fetchStatus === "BLOCKED" ||
          body.fetchStatus === "TIMEOUT" ||
          body.fetchStatus === "DISABLED"
        ) {
          setFetchWarningAz(msg);
          pasteRef.current?.focus();
        } else {
          setErrorMessage(msg);
        }
        return;
      }

      if (
        body.valuationId &&
        body.result &&
        body.normalizedInput &&
        body.parsedListing
      ) {
        if (typeof body.remainingCredits === "number") {
          setCreditsRemaining(body.remainingCredits);
        }
        syncOverrideFieldsFromInput(body.normalizedInput);
        setPastedHtml("");
        setReportData({
          valuationId: body.valuationId,
          fetchStatus:
            body.fetchStatus === "PASTE" || body.fetchStatus === "DEMO"
              ? body.fetchStatus
              : "OK",
          parsedListing: body.parsedListing,
          input: body.normalizedInput,
          result: body.result,
        });

        setTimeout(() => {
          reportAnchorRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 100);
      }
    } catch {
      setErrorMessage(
        "Serverə qoşularkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {initialUser ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
          <div>
            <span className="font-bold">{initialUser.fullName}</span> • Paket:{" "}
            <span className="font-semibold">{initialUser.planTier}</span>
          </div>
          <div className="font-bold">
            Qalan kredit:{" "}
            <span className="text-emerald-700 tabular-nums">
              {initialUser.role === "ADMIN"
                ? "Limitsiz (Admin)"
                : (creditsRemaining ?? initialUser.credits)}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
          <span>
            Qonaq rejimində elan linki təhlili aktivdir. Hesabat tarixçəsini
            saxlamaq üçün{" "}
            <Link
              href="/qeydiyyat"
              className="font-semibold text-emerald-700 hover:underline"
            >
              pulsuz qeydiyyatdan keçin (5 kredit hədiyyə)
            </Link>
            .
          </span>
        </div>
      )}

      {!urlScrapingEnabled && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Elan linkindən avtomatik oxuma müvəqqəti dayandırılıb
            </p>
            <p className="mt-0.5">
              Elanın mətnini və ya HTML kodunu aşağıdakı sahəyə yapışdıraraq və
              ya{" "}
              <Link
                href="/qiymetlendirme/manual"
                className="font-semibold underline"
              >
                əl ilə qiymətləndirmədən
              </Link>{" "}
              istifadə edərək davam edə bilərsiniz.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="space-y-6">
          {/* 1. URL Input */}
          <div>
            <label
              htmlFor="listingUrl"
              className="flex items-center gap-2 text-sm font-bold text-slate-900"
            >
              <Link2 className="h-4 w-4 text-emerald-600" />
              Elan linki (URL)
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="listingUrl"
                type="url"
                value={listingUrl}
                onChange={(e) => setListingUrl(e.target.value)}
                placeholder="bina.az, tap.az, lalafo.az və ya digər elan keçidini daxil edin..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAnalysis({ applyOverrides: false })}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Təhlil edilir...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Elanı təhlil et
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Dəstəklənən portallar: bina.az, tap.az, lalafo.az, arenda.az,
              yeniemlak.az, evler.az. Uğursuz və ya bloklanan linklərdə kredit
              çıxılmır.
            </p>
          </div>

          {/* 2. Paste Fallback Textarea */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <label
              htmlFor="pastedHtml"
              className="flex items-center gap-2 text-xs font-bold text-slate-800"
            >
              <ClipboardPaste className="h-4 w-4 text-emerald-600" />
              Elan mətni və ya HTML yapışdır (alternativ / bloklanma ehtiyatı)
            </label>
            <textarea
              ref={pasteRef}
              id="pastedHtml"
              rows={4}
              value={pastedHtml}
              onChange={(e) => setPastedHtml(e.target.value)}
              placeholder="Keçid açılmadı? Elan səhifəsinin mətnini və ya HTML kodunu bura yapışdırın..."
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          {/* 3. Demo Presets */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">
                Hazır nümunələr:
              </span>
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Nümunə elan (demo)
              </span>
            </div>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {DEMO_LISTING_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => submitAnalysis({ demoPreset: preset })}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 disabled:opacity-50"
                >
                  <div className="text-xs font-bold text-slate-900">
                    {preset.labelAz}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {preset.descriptionAz}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 4. Furniture Options */}
          <FurnitureBuilder
            isFurnished={isFurnished}
            onIsFurnishedChange={setIsFurnished}
            quickFurnishedMode={quickFurnishedMode}
            onQuickFurnishedModeChange={setQuickFurnishedMode}
            quickFurnitureCondition={quickFurnitureCondition}
            onQuickFurnitureConditionChange={setQuickFurnitureCondition}
            items={furnitureItems}
            onItemsChange={setFurnitureItems}
          />

          {/* Fetch Fallback Warning */}
          {fetchWarningAz && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">
                  Sayt avtomatik oxunuşa məhdudiyyət qoydu (kredit çıxılmadı)
                </p>
                <p className="mt-1">{fetchWarningAz}</p>
              </div>
            </div>
          )}

          {/* Error / 402 Banner */}
          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="space-y-1.5">
                <p className="font-bold">{errorMessage}</p>
                {insufficientCredits && (
                  <p>
                    <Link
                      href="/paketler"
                      className="font-semibold text-rose-800 underline"
                    >
                      Paketlərə bax
                    </Link>{" "}
                    və ya{" "}
                    <Link
                      href="/hesabim/balans"
                      className="font-semibold text-rose-800 underline"
                    >
                      balansı artır
                    </Link>
                    .
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Editable Parsed Parameters Toggle + Review Panel */}
      {reportData && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowOverrides((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {showOverrides
              ? "Düzəliş panelini gizlət"
              : "Elandan çıxarılan parametrlərə düzəliş et"}
          </button>
        </div>
      )}

      {showOverrides && reportData && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Elandan çıxarılan parametrləri yoxlayın və düzəliş edin
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Əgər elanda bəzi sahələr natamam idisə, aşağıdan düzəliş edib
                qiyməti yenidən hesablaya bilərsiniz.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitAnalysis({ applyOverrides: true })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Parametrləri yenilə və hesabla
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="ovCityOrRegion"
                className="block text-xs font-semibold text-slate-700"
              >
                Şəhər / Region
              </label>
              <select
                id="ovCityOrRegion"
                value={ovCityOrRegion}
                onChange={(e) => {
                  const next = e.target.value;
                  setOvCityOrRegion(next);
                  setOvDistrict(next === "baki" ? "yasamal" : "");
                  setOvMicroDistrict("");
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {cityOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.nameAz}
                  </option>
                ))}
              </select>
            </div>

            {districtOptions.length > 0 && (
              <div>
                <label
                  htmlFor="ovDistrict"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Rayon
                </label>
                <select
                  id="ovDistrict"
                  value={ovDistrict}
                  onChange={(e) => {
                    setOvDistrict(e.target.value);
                    setOvMicroDistrict("");
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="">Ümumi şəhər üzrə</option>
                  {districtOptions.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.nameAz}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {microDistrictOptions.length > 0 && (
              <div>
                <label
                  htmlFor="ovMicroDistrict"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Qəsəbə / Mikrorayon / Metro
                </label>
                <select
                  id="ovMicroDistrict"
                  value={ovMicroDistrict}
                  onChange={(e) => setOvMicroDistrict(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="">Qeyd olunmayıb</option>
                  {microDistrictOptions.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.nameAz}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="ovPropertyType"
                className="block text-xs font-semibold text-slate-700"
              >
                Əmlak növü
              </label>
              <select
                id="ovPropertyType"
                value={ovPropertyType}
                onChange={(e) =>
                  setOvPropertyType(e.target.value as PropertyType)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {PROPERTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {PROPERTY_TYPE_LABELS_AZ[pt]}
                  </option>
                ))}
              </select>
            </div>

            {ovPropertyType === "kohne_tikili" && (
              <div>
                <label
                  htmlFor="ovBuildingProject"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Bina layihəsi
                </label>
                <select
                  id="ovBuildingProject"
                  value={ovBuildingProject}
                  onChange={(e) =>
                    setOvBuildingProject(e.target.value as BuildingProjectType)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {BUILDING_PROJECTS.map((bp) => (
                    <option key={bp} value={bp}>
                      {BUILDING_PROJECT_LABELS_AZ[bp]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="ovAreaSqm"
                className="block text-xs font-semibold text-slate-700"
              >
                Ümumi sahə (m²)
              </label>
              <input
                id="ovAreaSqm"
                type="number"
                min={10}
                max={5000}
                value={ovAreaSqm}
                onChange={(e) => setOvAreaSqm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="ovAreaProfile"
                className="block text-xs font-semibold text-slate-700"
              >
                Kvadrat / sahə mənbəyi
              </label>
              <select
                id="ovAreaProfile"
                value={ovAreaProfile}
                onChange={(e) =>
                  setOvAreaProfile(e.target.value as AreaProfile)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {AREA_PROFILES.map((ap) => (
                  <option key={ap} value={ap}>
                    {AREA_PROFILE_LABELS_AZ[ap]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ovDeedAreaSqm"
                className="block text-xs font-semibold text-slate-700"
              >
                Çıxarışda rəsmi kvadrat (m²)
              </label>
              <input
                id="ovDeedAreaSqm"
                type="number"
                min={8}
                max={5000}
                step="0.5"
                placeholder="Məs: 64"
                value={ovDeedAreaSqm}
                onChange={(e) => setOvDeedAreaSqm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="ovBalconyAreaSqm"
                className="block text-xs font-semibold text-slate-700"
              >
                Eyvan / balkon sahəsi (m²)
              </label>
              <input
                id="ovBalconyAreaSqm"
                type="number"
                min={0}
                max={500}
                step="0.5"
                placeholder="Məs: 8"
                value={ovBalconyAreaSqm}
                onChange={(e) => setOvBalconyAreaSqm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            {(ovPropertyType === "heyet_evi" || ovPropertyType === "bag_evi") && (
              <div>
                <label
                  htmlFor="ovLandSot"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Torpaq sahəsi (sot)
                </label>
                <input
                  id="ovLandSot"
                  type="number"
                  min={0.5}
                  max={200}
                  step="0.5"
                  value={ovLandSot}
                  onChange={(e) => setOvLandSot(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="ovRooms"
                className="block text-xs font-semibold text-slate-700"
              >
                Otaq sayı
              </label>
              <input
                id="ovRooms"
                type="number"
                min={1}
                max={30}
                value={ovRooms}
                onChange={(e) => setOvRooms(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            {ovPropertyType !== "heyet_evi" && ovPropertyType !== "bag_evi" && (
              <>
                <div>
                  <label
                    htmlFor="ovFloor"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Mərtəbə
                  </label>
                  <input
                    id="ovFloor"
                    type="number"
                    min={-1}
                    max={60}
                    value={ovFloor}
                    onChange={(e) => setOvFloor(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ovTotalFloors"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Ümumi mərtəbə
                  </label>
                  <input
                    id="ovTotalFloors"
                    type="number"
                    min={1}
                    max={60}
                    value={ovTotalFloors}
                    onChange={(e) => setOvTotalFloors(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="ovDocumentType"
                className="block text-xs font-semibold text-slate-700"
              >
                Sənəd növü
              </label>
              <select
                id="ovDocumentType"
                value={ovDocumentType}
                onChange={(e) =>
                  setOvDocumentType(e.target.value as DocumentType)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {URL_DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {DOCUMENT_TYPE_LABELS_AZ[dt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ovRepairLevel"
                className="block text-xs font-semibold text-slate-700"
              >
                Təmir səviyyəsi
              </label>
              <select
                id="ovRepairLevel"
                value={ovRepairLevel}
                onChange={(e) =>
                  setOvRepairLevel(e.target.value as RepairLevel)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {REPAIR_LEVELS.map((rl) => (
                  <option key={rl} value={rl}>
                    {REPAIR_LEVEL_LABELS_AZ[rl]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ovAskingPriceAzn"
                className="block text-xs font-semibold text-slate-700"
              >
                Elan qiyməti (AZN)
              </label>
              <input
                id="ovAskingPriceAzn"
                type="number"
                min={0}
                value={ovAskingPriceAzn}
                onChange={(e) => setOvAskingPriceAzn(e.target.value)}
                placeholder="Məs: 185000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>
        </div>
      )}

      {/* Report Section */}
      {reportData && (
        <div ref={reportAnchorRef} className="space-y-4">
          {reportData.fetchStatus === "DEMO" && (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-900">
              Nümunə elan (demo)
              {reportData.parsedListing.title && (
                <span className="font-normal text-amber-800">
                  — {reportData.parsedListing.title}
                </span>
              )}
            </div>
          )}

          {reportData.parsedListing.isRental && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">
                  {reportData.parsedListing.rentalWarningAz ??
                    "Bu elan satış deyil, kirayə elanıdır"}
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  Aylıq kirayə məbləği satış elanları ilə müqayisə olunmayıb;
                  hesabatda əmlakın bazar satış dəyəri və təxmini aylıq kirayə
                  gəliri hesablanıb.
                </p>
              </div>
            </div>
          )}

          <ValuationReportView
            key={reportData.valuationId}
            result={reportData.result}
            input={reportData.input}
            valuationId={reportData.valuationId}
            isRental={reportData.parsedListing.isRental}
          />
        </div>
      )}
    </div>
  );
}
