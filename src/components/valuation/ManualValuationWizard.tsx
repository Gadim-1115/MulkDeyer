"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, Calculator, Loader2 } from "lucide-react";
import { FurnitureBuilder } from "@/components/valuation/FurnitureBuilder";
import {
  PhotoUploader,
  type UploadedPhotoClientItem,
} from "@/components/valuation/PhotoUploader";
import { ValuationReportView } from "@/components/valuation/ValuationReportView";
import {
  AREA_PROFILE_LABELS_AZ,
  BUILDING_PROJECT_LABELS_AZ,
  DOCUMENT_TYPE_LABELS_AZ,
  HEATING_TYPE_LABELS_AZ,
  PARKING_TYPE_LABELS_AZ,
  PROPERTY_TYPE_LABELS_AZ,
  REPAIR_LEVEL_LABELS_AZ,
  VIEW_TYPE_LABELS_AZ,
} from "@/lib/valuation/format";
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
  HeatingType,
  ParkingType,
  PropertyType,
  RepairLevel,
  ValuationInput,
  ValuationResult,
  ViewType,
} from "@/types/valuation";

export interface WizardInitialUser {
  fullName: string;
  credits: number;
  planTier: string;
  role: string;
}

interface ManualValuationWizardProps {
  initialUser: WizardInitialUser | null;
}

const PROPERTY_TYPES = Object.keys(PROPERTY_TYPE_LABELS_AZ) as PropertyType[];
const BUILDING_PROJECTS = Object.keys(
  BUILDING_PROJECT_LABELS_AZ,
) as BuildingProjectType[];
const MANUAL_DOCUMENT_TYPES: Array<Exclude<DocumentType, "namelum">> = [
  "cixaris",
  "muqavile",
  "belediyye",
  "senedsiz",
];
const REPAIR_LEVELS = Object.keys(REPAIR_LEVEL_LABELS_AZ) as RepairLevel[];
const HEATING_TYPES = Object.keys(HEATING_TYPE_LABELS_AZ) as HeatingType[];
const VIEW_TYPES = Object.keys(VIEW_TYPE_LABELS_AZ) as ViewType[];
const PARKING_TYPES = Object.keys(PARKING_TYPE_LABELS_AZ) as ParkingType[];
const AREA_PROFILES = Object.keys(AREA_PROFILE_LABELS_AZ) as AreaProfile[];

export function ManualValuationWizard({
  initialUser,
}: ManualValuationWizardProps) {
  const reportAnchorRef = useRef<HTMLDivElement | null>(null);

  const cityOptions = getCityOrRegionOptions();

  // Section 1: Location
  const [cityOrRegion, setCityOrRegion] = useState<string>("baki");
  const [district, setDistrict] = useState<string>("yasamal");
  const [microDistrict, setMicroDistrict] = useState<string>("");
  const [streetAddress, setStreetAddress] = useState<string>("");
  const [metroMinutes, setMetroMinutes] = useState<string>("8");

  // Section 2: Property parameters
  const [propertyType, setPropertyType] = useState<PropertyType>("yeni_tikili");
  const [buildingProject, setBuildingProject] =
    useState<BuildingProjectType>("leninqrad");
  const [areaSqm, setAreaSqm] = useState<string>("90");
  const [areaProfile, setAreaProfile] = useState<AreaProfile>("cixaris_xalis");
  const [deedAreaSqm, setDeedAreaSqm] = useState<string>("");
  const [balconyAreaSqm, setBalconyAreaSqm] = useState<string>("");
  const [landSot, setLandSot] = useState<string>("4");
  const [rooms, setRooms] = useState<string>("3");
  const [floor, setFloor] = useState<string>("7");
  const [totalFloors, setTotalFloors] = useState<string>("16");
  const [hasElevator, setHasElevator] = useState<boolean>(true);
  const [ceilingHeightM, setCeilingHeightM] = useState<string>("3.0");
  const [buildingAgeYears, setBuildingAgeYears] = useState<string>("6");

  // Section 3: Legal & condition
  const [documentType, setDocumentType] =
    useState<Exclude<DocumentType, "namelum">>("cixaris");
  const [repairLevel, setRepairLevel] = useState<RepairLevel>("yaxsi");
  const [heatingType, setHeatingType] = useState<HeatingType>("kombi");
  const [viewType, setViewType] = useState<ViewType>("seher_heyet");
  const [parkingType, setParkingType] = useState<ParkingType>("heyet_parkinq");
  const [isMortgageEligible, setIsMortgageEligible] = useState<boolean>(true);

  // Section 4: Photos
  const [photos, setPhotos] = useState<UploadedPhotoClientItem[]>([]);

  // Section 5: Furniture
  const [isFurnished, setIsFurnished] = useState<boolean>(false);
  const [quickFurnishedMode, setQuickFurnishedMode] = useState<boolean>(false);
  const [quickFurnitureCondition, setQuickFurnitureCondition] =
    useState<FurnitureCondition>("yaxsi");
  const [furnitureItems, setFurnitureItems] = useState<FurnitureItemInput[]>([]);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [insufficientCredits, setInsufficientCredits] = useState(false);
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(
    initialUser ? initialUser.credits : null,
  );
  const [reportData, setReportData] = useState<{
    valuationId: string;
    result: ValuationResult;
    input: ValuationInput;
  } | null>(null);

  const districtOptions = getDistrictOptions(cityOrRegion);
  const microDistrictOptions = getMicroDistrictOptions(
    cityOrRegion,
    cityOrRegion === "baki" ? district || null : null,
  );
  const showMicroSelect =
    cityOrRegion === "baki" || cityOrRegion === "xirdalan-abseron";
  const isBuilding =
    propertyType === "yeni_tikili" ||
    propertyType === "kohne_tikili" ||
    propertyType === "ofis_kommersiya";
  const isLandProperty =
    propertyType === "heyet_evi" || propertyType === "bag_evi";
  const mortgageAllowed = documentType === "cixaris";

  function handleCityChange(nextCity: string) {
    setCityOrRegion(nextCity);
    if (nextCity === "baki") {
      setDistrict("yasamal");
    } else {
      setDistrict("");
    }
    setMicroDistrict("");
  }

  function handleDistrictChange(nextDist: string) {
    setDistrict(nextDist);
    setMicroDistrict("");
  }

  function handleDocumentChange(nextDoc: Exclude<DocumentType, "namelum">) {
    setDocumentType(nextDoc);
    if (nextDoc !== "cixaris") {
      setIsMortgageEligible(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setInsufficientCredits(false);

    const parsedArea = Number(areaSqm);
    const parsedDeedArea =
      deedAreaSqm.trim() !== "" ? Number(deedAreaSqm) : undefined;
    const parsedBalconyArea =
      balconyAreaSqm.trim() !== "" ? Number(balconyAreaSqm) : undefined;
    if (
      parsedDeedArea !== undefined &&
      (!Number.isFinite(parsedDeedArea) || parsedDeedArea < 8 || parsedDeedArea > parsedArea)
    ) {
      setErrorMessage(
        "Çıxarışdakı rəsmi kvadrat 8 m²-dən kiçik və ya ümumi sahədən böyük ola bilməz.",
      );
      return;
    }
    if (
      parsedBalconyArea !== undefined &&
      (!Number.isFinite(parsedBalconyArea) ||
        parsedBalconyArea < 0 ||
        parsedBalconyArea >= parsedArea * 0.6)
    ) {
      setErrorMessage(
        "Eyvan / balkon kvadratı ümumi sahənin 60%-dən çox ola bilməz.",
      );
      return;
    }

    const parsedRooms = Math.round(Number(rooms));
    if (!Number.isFinite(parsedArea) || parsedArea < 10 || parsedArea > 5000) {
      setErrorMessage("Ümumi sahə 10 ilə 5000 m² arasında olmalıdır.");
      return;
    }
    if (!Number.isInteger(parsedRooms) || parsedRooms < 1 || parsedRooms > 30) {
      setErrorMessage("Otaq sayı 1 ilə 30 arasında olmalıdır.");
      return;
    }

    let parsedFloor: number | undefined;
    let parsedTotalFloors: number | undefined;
    if (isBuilding) {
      parsedFloor = Math.round(Number(floor));
      parsedTotalFloors = Math.round(Number(totalFloors));
      if (!Number.isFinite(parsedFloor) || !Number.isFinite(parsedTotalFloors)) {
        setErrorMessage("Mərtəbə və ümumi mərtəbə sayı daxil edilməlidir.");
        return;
      }
      if (parsedFloor === 0) {
        setErrorMessage("Mərtəbə 0 ola bilməz.");
        return;
      }
      if (parsedFloor < 1 && propertyType !== "ofis_kommersiya") {
        setErrorMessage("Yaşayış əmlakı üçün mərtəbə minimum 1 olmalıdır.");
        return;
      }
      if (parsedFloor > parsedTotalFloors) {
        setErrorMessage(
          "Mərtəbə binanın ümumi mərtəbə sayından böyük ola bilməz.",
        );
        return;
      }
    }

    let parsedLandSot: number | undefined;
    if (isLandProperty) {
      parsedLandSot = Number(landSot);
      if (!Number.isFinite(parsedLandSot) || parsedLandSot < 0.5 || parsedLandSot > 200) {
        setErrorMessage("Torpaq sahəsi 0.5 ilə 200 sot arasında olmalıdır.");
        return;
      }
    }

    const payload: ValuationInput = {
      cityOrRegion,
      district: cityOrRegion === "baki" && district ? district : undefined,
      microDistrict: microDistrict || undefined,
      streetAddress: streetAddress.trim() ? streetAddress.trim() : undefined,
      metroMinutes:
        cityOrRegion === "baki" && metroMinutes.trim() !== ""
          ? Math.max(0, Math.min(120, Math.round(Number(metroMinutes))))
          : undefined,
      propertyType,
      buildingProject:
        propertyType === "kohne_tikili" ? buildingProject : undefined,
      areaSqm: parsedArea,
      areaProfile,
      ...(parsedDeedArea !== undefined ? { deedAreaSqm: parsedDeedArea } : {}),
      ...(parsedBalconyArea !== undefined
        ? { balconyAreaSqm: parsedBalconyArea }
        : {}),
      landSot: parsedLandSot,
      rooms: parsedRooms,
      floor: parsedFloor,
      totalFloors: parsedTotalFloors,
      hasElevator: isBuilding ? hasElevator : undefined,
      documentType,
      repairLevel,
      heatingType,
      ceilingHeightM:
        ceilingHeightM.trim() !== ""
          ? Math.max(2.2, Math.min(6.0, Number(ceilingHeightM)))
          : undefined,
      buildingAgeYears:
        buildingAgeYears.trim() !== ""
          ? Math.max(0, Math.min(120, Math.round(Number(buildingAgeYears))))
          : undefined,
      viewType,
      parkingType,
      isMortgageEligible: mortgageAllowed ? isMortgageEligible : false,
      isFurnished,
      quickFurnishedMode: isFurnished ? quickFurnishedMode : undefined,
      quickFurnitureCondition:
        isFurnished && quickFurnishedMode ? quickFurnitureCondition : undefined,
      furnitureItems:
        isFurnished && !quickFurnishedMode && furnitureItems.length > 0
          ? furnitureItems
          : undefined,
      photoIds: photos.length > 0 ? photos.map((p) => p.id) : undefined,
    };

    setSubmitting(true);
    try {
      const res = await fetch("/api/valuations/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as {
        valuationId?: string;
        remainingCredits?: number | null;
        result?: ValuationResult;
        error?: string;
        code?: string;
      };

      if (res.status === 402 || body.code === "INSUFFICIENT_CREDITS") {
        setInsufficientCredits(true);
        setErrorMessage(
          body.error ??
            "Kifayət qədər kreditiniz yoxdur. Kredit əlavə etmək üçün paketlərə keçin.",
        );
        return;
      }

      if (!res.ok || !body.result || !body.valuationId) {
        setErrorMessage(
          body.error ?? "Qiymətləndirmə hesablanarkən xəta baş verdi.",
        );
        return;
      }

      if (typeof body.remainingCredits === "number") {
        setCreditsRemaining(body.remainingCredits);
      }

      setReportData({
        valuationId: body.valuationId,
        result: body.result,
        input: payload,
      });

      setTimeout(() => {
        reportAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch {
      setErrorMessage("Serverlə əlaqə zamanı xəta baş verdi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
        {initialUser ? (
          <span>
            Hesab: <strong className="text-slate-900">{initialUser.fullName}</strong>{" "}
            • Qalıq kredit:{" "}
            <strong className="text-emerald-700">
              {initialUser.role === "ADMIN"
                ? "Limitsiz (Admin)"
                : (creditsRemaining ?? initialUser.credits)}
            </strong>{" "}
            {initialUser.role === "ADMIN" ? "" : "(hər qiymətləndirmə 1 kredit)"}
          </span>
        ) : (
          <span>
            Qonaq ilkin baxış rejimi aktivdir. Tam tarixçə və sertifikat üçün{" "}
            <Link href="/qeydiyyat" className="font-semibold text-emerald-700 underline">
              pulsuz hesab açın (5 kredit)
            </Link>
            .
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 print:hidden" noValidate>
        {/* 1. Location */}
        <section
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="sec-location" className="text-lg font-bold text-slate-900">
            1. Yerləşmə və ünvan
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="cityOrRegion"
                className="block text-xs font-semibold text-slate-700"
              >
                Şəhər / Region
              </label>
              <select
                id="cityOrRegion"
                value={cityOrRegion}
                onChange={(e) => handleCityChange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {cityOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.nameAz}
                  </option>
                ))}
              </select>
            </div>

            {cityOrRegion === "baki" && (
              <div>
                <label
                  htmlFor="district"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Rayon
                </label>
                <select
                  id="district"
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">Ümumi Bakı</option>
                  {districtOptions.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.nameAz}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showMicroSelect && (
              <div>
                <label
                  htmlFor="microDistrict"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Qəsəbə / Mikrorayon / Metro
                </label>
                <select
                  id="microDistrict"
                  value={microDistrict}
                  onChange={(e) => setMicroDistrict(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">Digər / Qeyd olunmayıb</option>
                  {microDistrictOptions.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.nameAz}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {cityOrRegion === "baki" && (
              <div>
                <label
                  htmlFor="metroMinutes"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Metroya məsafə (piyada, dəq)
                </label>
                <input
                  id="metroMinutes"
                  type="number"
                  min={0}
                  max={120}
                  value={metroMinutes}
                  onChange={(e) => setMetroMinutes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-4">
              <label
                htmlFor="streetAddress"
                className="block text-xs font-semibold text-slate-700"
              >
                Küçə / Prospekt / Kompleks (istəyə bağlı — dəqiq zona qiyməti üçün)
              </label>
              <input
                id="streetAddress"
                type="text"
                maxLength={160}
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                placeholder="Məs: Hüseyn Cavid pr., Əsəd Əhmədov küç., Grand Hayat, Mərkəzi Bulvar..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>
        </section>

        {/* 2. Property attributes */}
        <section
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="sec-attributes" className="text-lg font-bold text-slate-900">
            2. Əmlakın əsas göstəriciləri
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="propertyType"
                className="block text-xs font-semibold text-slate-700"
              >
                Əmlakın növü
              </label>
              <select
                id="propertyType"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {PROPERTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {PROPERTY_TYPE_LABELS_AZ[pt]}
                  </option>
                ))}
              </select>
            </div>

            {propertyType === "kohne_tikili" && (
              <div>
                <label
                  htmlFor="buildingProject"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Bina layihəsi
                </label>
                <select
                  id="buildingProject"
                  value={buildingProject}
                  onChange={(e) =>
                    setBuildingProject(e.target.value as BuildingProjectType)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
                htmlFor="areaSqm"
                className="block text-xs font-semibold text-slate-700"
              >
                Ümumi sahə (m²)
              </label>
              <input
                id="areaSqm"
                type="number"
                min={10}
                max={5000}
                step="0.5"
                required
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="areaProfile"
                className="block text-xs font-semibold text-slate-700"
              >
                Kvadrat / sahə mənbəyi
              </label>
              <select
                id="areaProfile"
                value={areaProfile}
                onChange={(e) => setAreaProfile(e.target.value as AreaProfile)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
                htmlFor="deedAreaSqm"
                className="block text-xs font-semibold text-slate-700"
              >
                Çıxarışda rəsmi kvadrat, m² (məlumdursa)
              </label>
              <input
                id="deedAreaSqm"
                type="number"
                min={8}
                max={5000}
                step="0.5"
                placeholder="Məs: 64"
                value={deedAreaSqm}
                onChange={(e) => setDeedAreaSqm(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="balconyAreaSqm"
                className="block text-xs font-semibold text-slate-700"
              >
                Eyvan / balkon kvadratı, m² (daxildirsə)
              </label>
              <input
                id="balconyAreaSqm"
                type="number"
                min={0}
                max={500}
                step="0.5"
                placeholder="Məs: 8"
                value={balconyAreaSqm}
                onChange={(e) => setBalconyAreaSqm(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {isLandProperty && (
              <div>
                <label
                  htmlFor="landSot"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Torpaq sahəsi (sot)
                </label>
                <input
                  id="landSot"
                  type="number"
                  min={0.5}
                  max={200}
                  step="0.5"
                  required
                  value={landSot}
                  onChange={(e) => setLandSot(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="rooms"
                className="block text-xs font-semibold text-slate-700"
              >
                Otaq sayı
              </label>
              <input
                id="rooms"
                type="number"
                min={1}
                max={30}
                required
                value={rooms}
                onChange={(e) => setRooms(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {isBuilding && (
              <>
                <div>
                  <label
                    htmlFor="floor"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Mərtəbə
                  </label>
                  <input
                    id="floor"
                    type="number"
                    min={propertyType === "ofis_kommersiya" ? -1 : 1}
                    max={60}
                    required
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="totalFloors"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Binanın mərtəbə sayı
                  </label>
                  <input
                    id="totalFloors"
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={totalFloors}
                    onChange={(e) => setTotalFloors(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="ceilingHeightM"
                className="block text-xs font-semibold text-slate-700"
              >
                Tavan hündürlüyü (m)
              </label>
              <input
                id="ceilingHeightM"
                type="number"
                min={2.2}
                max={6.0}
                step="0.05"
                value={ceilingHeightM}
                onChange={(e) => setCeilingHeightM(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="buildingAgeYears"
                className="block text-xs font-semibold text-slate-700"
              >
                Binanın yaşı (il)
              </label>
              <input
                id="buildingAgeYears"
                type="number"
                min={0}
                max={120}
                value={buildingAgeYears}
                onChange={(e) => setBuildingAgeYears(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          {isBuilding && (
            <div className="mt-4 flex items-center gap-2.5">
              <input
                id="hasElevator"
                type="checkbox"
                checked={hasElevator}
                onChange={(e) => setHasElevator(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <label
                htmlFor="hasElevator"
                className="cursor-pointer text-sm font-medium text-slate-800"
              >
                Lift mövcuddur
              </label>
            </div>
          )}
        </section>

        {/* 3. Document & Repair */}
        <section
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="sec-condition" className="text-lg font-bold text-slate-900">
            3. Sənəd və təmir vəziyyəti
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="documentType"
                className="block text-xs font-semibold text-slate-700"
              >
                Sənəd növü
              </label>
              <select
                id="documentType"
                value={documentType}
                onChange={(e) =>
                  handleDocumentChange(
                    e.target.value as Exclude<DocumentType, "namelum">,
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {MANUAL_DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {DOCUMENT_TYPE_LABELS_AZ[dt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="repairLevel"
                className="block text-xs font-semibold text-slate-700"
              >
                Təmir səviyyəsi
              </label>
              <select
                id="repairLevel"
                value={repairLevel}
                onChange={(e) => setRepairLevel(e.target.value as RepairLevel)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
                htmlFor="heatingType"
                className="block text-xs font-semibold text-slate-700"
              >
                İstilik sistemi
              </label>
              <select
                id="heatingType"
                value={heatingType}
                onChange={(e) => setHeatingType(e.target.value as HeatingType)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {HEATING_TYPES.map((ht) => (
                  <option key={ht} value={ht}>
                    {HEATING_TYPE_LABELS_AZ[ht]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="viewType"
                className="block text-xs font-semibold text-slate-700"
              >
                Mənzərə
              </label>
              <select
                id="viewType"
                value={viewType}
                onChange={(e) => setViewType(e.target.value as ViewType)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {VIEW_TYPES.map((vt) => (
                  <option key={vt} value={vt}>
                    {VIEW_TYPE_LABELS_AZ[vt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="parkingType"
                className="block text-xs font-semibold text-slate-700"
              >
                Parkinq / Qaraj
              </label>
              <select
                id="parkingType"
                value={parkingType}
                onChange={(e) => setParkingType(e.target.value as ParkingType)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {PARKING_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {PARKING_TYPE_LABELS_AZ[pt]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <div className="flex items-center gap-2.5">
                <input
                  id="isMortgageEligible"
                  type="checkbox"
                  disabled={!mortgageAllowed}
                  checked={mortgageAllowed && isMortgageEligible}
                  onChange={(e) => setIsMortgageEligible(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-50"
                />
                <label
                  htmlFor="isMortgageEligible"
                  className={`text-sm font-medium ${
                    mortgageAllowed
                      ? "cursor-pointer text-slate-800"
                      : "text-slate-400"
                  }`}
                >
                  İpotekaya yararlı
                </label>
              </div>
              {!mortgageAllowed && (
                <p className="mt-1 text-xs text-amber-700">
                  İpoteka üçün Çıxarış (Kupça) tələb olunur
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 4. Photos */}
        <section
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="sec-photos" className="text-lg font-bold text-slate-900">
            4. İnteryer fotoları
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Yüklənən fotolar təmir səviyyəsini və mebel mövcudluğunu obyektiv
            dəqiqləşdirməyə kömək edir.
          </p>
          <div className="mt-4">
            <PhotoUploader photos={photos} onChange={setPhotos} />
          </div>
        </section>

        {/* 5. Furniture */}
        <section
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="sec-furniture" className="text-lg font-bold text-slate-900">
            5. Əşya və mebel dəyərləndirilməsi
          </h2>
          <div className="mt-4">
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
          </div>
        </section>

        {errorMessage && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
            {insufficientCredits && (
              <div className="flex gap-2">
                <Link
                  href="/paketler"
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Paketlərə bax
                </Link>
                <Link
                  href="/hesabim/balans"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Balans
                </Link>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-7 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-900/15 transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Hesablanır...
              </>
            ) : (
              <>
                <Calculator className="h-4 w-4" />
                Bazar dəyərini hesabla
              </>
            )}
          </button>
        </div>
      </form>

      {reportData && (
        <div ref={reportAnchorRef} className="pt-2">
          <ValuationReportView
            key={reportData.valuationId}
            result={reportData.result}
            input={reportData.input}
            valuationId={reportData.valuationId}
          />
        </div>
      )}
    </div>
  );
}
