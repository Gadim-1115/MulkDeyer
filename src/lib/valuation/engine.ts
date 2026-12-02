import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import { evaluateFurniture, roundToNearest500 } from "@/lib/valuation/furniture";
import {
  resolveBaselineFromGeography,
  validateAndNormalizeLocation,
  ValuationValidationError,
} from "@/lib/valuation/geography";
import { evaluateMortgageAndYield } from "@/lib/valuation/mortgage";
import { resolveStreetProfile } from "@/lib/valuation/streets";
import { analyzePhotos } from "@/lib/vision/analyzer";
import type {
  AreaProfile,
  AreaTransparencySummary,
  BuildingProjectType,
  ComparablesSummary,
  DocumentType,
  PhotoAnalysisSummary,
  PixelMetrics,
  PropertyType,
  RepairLevel,
  ValuationInput,
  ValuationResult,
  WaterfallStep,
} from "@/types/valuation";

export interface ResolvedBenchmark {
  citySlug: string;
  cityNameAz: string;
  districtSlug: string | null;
  districtNameAz: string | null;
  microDistrictSlug: string | null;
  microDistrictNameAz: string | null;
  basePricePerSqmAzn: number;
  landPricePerSotAzn: number;
  rentalYieldAnnualPct: number;
  annualTrendPct: number;
  minSpreadPct: number;
  maxSpreadPct: number;
  resolvedLevel: "micro_district" | "district" | "region";
  resolvedLabelAz: string;
  warningAz?: string;
}

const PROJECT_MULT: Record<BuildingProjectType, number> = {
  stalinka: 1.22,
  minsk: 1.08,
  leninqrad: 1.0,
  kiyev: 0.99,
  eksperimental: 0.97,
  xrusov: 0.86,
};

const PROJECT_LABELS_AZ: Record<BuildingProjectType, string> = {
  stalinka: "Stalinka layihəsi",
  minsk: "Minsk layihəsi",
  leninqrad: "Leninqrad layihəsi",
  kiyev: "Kiyev layihəsi",
  eksperimental: "Eksperimental layihə",
  xrusov: "Xruşşov layihəsi",
};

const DOC_MULT: Record<DocumentType, number> = {
  cixaris: 1.0,
  muqavile: 0.91,
  belediyye: 0.8,
  senedsiz: 0.68,
  namelum: 0.93,
};

const REPAIR_MULT: Record<RepairLevel, number> = {
  temirsiz: 0.84,
  orta: 1.0,
  yaxsi: 1.09,
  ela_dizayner: 1.2,
};

const REPAIR_RANK: Record<RepairLevel, number> = {
  temirsiz: 0,
  orta: 1,
  yaxsi: 2,
  ela_dizayner: 3,
};

const METRO_ELIGIBLE_BAKU_DISTRICTS = new Set([
  "sebail",
  "nerimanov",
  "nesimi",
  "yasamal",
  "xetai",
  "nizami",
  "bineqedi",
  "sabuncu",
]);

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function computeEffectiveSot(landSot: number): number {
  if (!Number.isFinite(landSot) || landSot <= 0) return 0;
  const t1 = Math.min(landSot, 6);
  const t2 = Math.max(0, Math.min(landSot, 15) - 6);
  const t3 = Math.max(0, landSot - 15);
  return t1 * 1.0 + t2 * 0.85 + t3 * 0.7;
}

export async function resolveActiveBenchmark(params: {
  cityOrRegion: string;
  district?: string | null;
  microDistrict?: string | null;
  streetAddress?: string | null;
  propertyType: PropertyType;
}): Promise<ResolvedBenchmark> {
  const normalized = validateAndNormalizeLocation(params);
  let effectiveMicro = normalized.microDistrict;
  if (!effectiveMicro && params.streetAddress) {
    const preLoc = resolveBaselineFromGeography({
      cityOrRegion: normalized.cityOrRegion,
      district: normalized.district,
      propertyType: params.propertyType,
    });
    const streetMatch = resolveStreetProfile(params.streetAddress, preLoc.districtSlug);
    if (streetMatch?.microDistrictSlug && streetMatch.citySlug === preLoc.citySlug) {
      effectiveMicro = streetMatch.microDistrictSlug;
    }
  }
  const geoFallback = resolveBaselineFromGeography({
    cityOrRegion: normalized.cityOrRegion,
    district: normalized.district,
    microDistrict: effectiveMicro,
    propertyType: params.propertyType,
  });

  const db = await getDb();
  const t = getTables();

  // Step A: Micro-district match
  if (geoFallback.microDistrictSlug) {
    const rows = await db
      .select()
      .from(t.districtBenchmarks)
      .where(
        and(
          eq(t.districtBenchmarks.citySlug, geoFallback.citySlug),
          eq(t.districtBenchmarks.microDistrictSlug, geoFallback.microDistrictSlug),
          eq(t.districtBenchmarks.propertyType, params.propertyType),
          eq(t.districtBenchmarks.isActive, true),
        ),
      )
      .limit(1);

    if (rows.length > 0) {
      const row = rows[0];
      return {
        citySlug: row.citySlug,
        cityNameAz: row.cityNameAz,
        districtSlug: row.districtSlug,
        districtNameAz: row.districtNameAz,
        microDistrictSlug: row.microDistrictSlug,
        microDistrictNameAz: row.microDistrictNameAz,
        basePricePerSqmAzn: row.basePricePerSqmAzn,
        landPricePerSotAzn: row.landPricePerSotAzn,
        rentalYieldAnnualPct: row.rentalYieldAnnualPct,
        annualTrendPct: row.annualTrendPct,
        minSpreadPct: row.minSpreadPct,
        maxSpreadPct: row.maxSpreadPct,
        resolvedLevel: "micro_district",
        resolvedLabelAz: geoFallback.resolvedLabelAz,
      };
    }
  }

  // Step B: District match
  if (geoFallback.districtSlug) {
    const rows = await db
      .select()
      .from(t.districtBenchmarks)
      .where(
        and(
          eq(t.districtBenchmarks.citySlug, geoFallback.citySlug),
          eq(t.districtBenchmarks.districtSlug, geoFallback.districtSlug),
          isNull(t.districtBenchmarks.microDistrictSlug),
          eq(t.districtBenchmarks.propertyType, params.propertyType),
          eq(t.districtBenchmarks.isActive, true),
        ),
      )
      .limit(1);

    if (rows.length > 0) {
      const row = rows[0];
      return {
        citySlug: row.citySlug,
        cityNameAz: row.cityNameAz,
        districtSlug: row.districtSlug,
        districtNameAz: row.districtNameAz,
        microDistrictSlug: geoFallback.microDistrictSlug,
        microDistrictNameAz: geoFallback.microDistrictNameAz,
        basePricePerSqmAzn: row.basePricePerSqmAzn,
        landPricePerSotAzn: row.landPricePerSotAzn,
        rentalYieldAnnualPct: row.rentalYieldAnnualPct,
        annualTrendPct: row.annualTrendPct,
        minSpreadPct: row.minSpreadPct,
        maxSpreadPct: row.maxSpreadPct,
        resolvedLevel: "district",
        resolvedLabelAz: geoFallback.resolvedLabelAz,
        warningAz: geoFallback.warningAz,
      };
    }
  }

  // Step C: Regional city match
  if (geoFallback.citySlug !== "baki") {
    const rows = await db
      .select()
      .from(t.districtBenchmarks)
      .where(
        and(
          eq(t.districtBenchmarks.citySlug, geoFallback.citySlug),
          isNull(t.districtBenchmarks.districtSlug),
          isNull(t.districtBenchmarks.microDistrictSlug),
          eq(t.districtBenchmarks.propertyType, params.propertyType),
          eq(t.districtBenchmarks.isActive, true),
        ),
      )
      .limit(1);

    if (rows.length > 0) {
      const row = rows[0];
      return {
        citySlug: row.citySlug,
        cityNameAz: row.cityNameAz,
        districtSlug: null,
        districtNameAz: null,
        microDistrictSlug: null,
        microDistrictNameAz: null,
        basePricePerSqmAzn: row.basePricePerSqmAzn,
        landPricePerSotAzn: row.landPricePerSotAzn,
        rentalYieldAnnualPct: row.rentalYieldAnnualPct,
        annualTrendPct: row.annualTrendPct,
        minSpreadPct: row.minSpreadPct,
        maxSpreadPct: row.maxSpreadPct,
        resolvedLevel: "region",
        resolvedLabelAz: geoFallback.resolvedLabelAz,
        warningAz: geoFallback.warningAz,
      };
    }
  }

  // Step D: Baku citywide average when district omitted
  if (
    geoFallback.citySlug === "baki" &&
    !geoFallback.districtSlug &&
    !geoFallback.microDistrictSlug
  ) {
    const rows = await db
      .select()
      .from(t.districtBenchmarks)
      .where(
        and(
          eq(t.districtBenchmarks.citySlug, "baki"),
          isNull(t.districtBenchmarks.microDistrictSlug),
          eq(t.districtBenchmarks.propertyType, params.propertyType),
          eq(t.districtBenchmarks.isActive, true),
        ),
      );

    if (rows.length > 0) {
      const n = rows.length;
      const avgSqm = Math.round(
        rows.reduce((s, r) => s + r.basePricePerSqmAzn, 0) / n,
      );
      const avgLand = Math.round(
        rows.reduce((s, r) => s + r.landPricePerSotAzn, 0) / n,
      );
      const avgYield =
        Math.round(
          (rows.reduce((s, r) => s + r.rentalYieldAnnualPct, 0) / n) * 10,
        ) / 10;
      const avgTrend =
        Math.round((rows.reduce((s, r) => s + r.annualTrendPct, 0) / n) * 10) /
        10;
      return {
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: null,
        districtNameAz: null,
        microDistrictSlug: null,
        microDistrictNameAz: null,
        basePricePerSqmAzn: avgSqm,
        landPricePerSotAzn: avgLand,
        rentalYieldAnnualPct: avgYield,
        annualTrendPct: avgTrend,
        minSpreadPct: 9,
        maxSpreadPct: 15,
        resolvedLevel: "region",
        resolvedLabelAz: geoFallback.resolvedLabelAz,
      };
    }
  }

  // Step E: Static geography.ts fallback
  return geoFallback;
}

export function calculateValuation(
  input: ValuationInput,
  benchmark: ResolvedBenchmark,
  photoAnalysis: PhotoAnalysisSummary | null,
  comparablesSummary: ComparablesSummary | null = null,
): ValuationResult {
  const warnings: string[] = [];
  if (benchmark.warningAz) {
    warnings.push(benchmark.warningAz);
  }

  const areaSqm = input.areaSqm;
  const rooms = input.rooms;
  const propertyType = input.propertyType;

  // Validate domain invariants defensively for pure calls
  if (propertyType === "kohne_tikili" && !input.buildingProject) {
    throw new ValuationValidationError(
      "Köhnə tikili üçün bina layihəsi seçilməlidir",
      "buildingProject",
    );
  }
  if (
    (propertyType === "heyet_evi" || propertyType === "bag_evi") &&
    (!input.landSot || input.landSot <= 0)
  ) {
    throw new ValuationValidationError(
      "Həyət evi və bağ evi üçün torpaq sahəsi (sot) daxil edilməlidir",
      "landSot",
    );
  }
  if (
    (propertyType === "yeni_tikili" ||
      propertyType === "kohne_tikili" ||
      propertyType === "ofis_kommersiya") &&
    (input.floor === undefined || input.totalFloors === undefined)
  ) {
    throw new ValuationValidationError(
      "Mərtəbə və binanın ümumi mərtəbə sayı daxil edilməlidir",
      "floor",
    );
  }
  if (input.floor !== undefined && input.totalFloors !== undefined) {
    if (input.floor === 0) {
      throw new ValuationValidationError("Mərtəbə 0 ola bilməz", "floor");
    }
    if (input.floor < 1 && propertyType !== "ofis_kommersiya") {
      throw new ValuationValidationError(
        "Yaşayış əmlakı üçün mərtəbə 1-dən kiçik ola bilməz",
        "floor",
      );
    }
    if (input.floor > input.totalFloors) {
      throw new ValuationValidationError(
        "Mərtəbə binanın ümumi mərtəbə sayından böyük ola bilməz",
        "floor",
      );
    }
  }

  // 1. Base, Project & Area Transparency (Elan vs Rəsmi Çıxarış / Eyvan korreksiyası)
  const baseDelta = Math.round(areaSqm * benchmark.basePricePerSqmAzn);
  const projectMult =
    propertyType === "kohne_tikili" && input.buildingProject
      ? PROJECT_MULT[input.buildingProject]
      : 1.0;
  const projectDelta =
    propertyType === "kohne_tikili" && input.buildingProject
      ? Math.round(areaSqm * benchmark.basePricePerSqmAzn * projectMult) - baseDelta
      : 0;

  const areaProfile: AreaProfile = input.areaProfile ?? "cixaris_xalis";
  const balconySqm =
    input.balconyAreaSqm !== undefined &&
    Number.isFinite(input.balconyAreaSqm) &&
    input.balconyAreaSqm > 0
      ? Number(Math.min(input.balconyAreaSqm, areaSqm * 0.5).toFixed(1))
      : null;

  let estimatedDeedAreaSqm = Number(areaSqm.toFixed(1));
  let effectiveAreaSqm = Number(areaSqm.toFixed(1));
  let areaExplanationAz =
    "Daxil edilən sahə rəsmi Çıxarış (xalis yaşayış sahəsi) kimi qəbul edilib.";

  if (
    input.deedAreaSqm !== undefined &&
    Number.isFinite(input.deedAreaSqm) &&
    input.deedAreaSqm > 0 &&
    input.deedAreaSqm < areaSqm
  ) {
    estimatedDeedAreaSqm = Number(input.deedAreaSqm.toFixed(1));
    const gapSqm = areaSqm - estimatedDeedAreaSqm;
    const balconyUtility =
      balconySqm !== null
        ? Math.min(gapSqm, balconySqm) * 0.35
        : gapSqm * 0.2;
    effectiveAreaSqm = Number((estimatedDeedAreaSqm + balconyUtility).toFixed(1));
    areaExplanationAz = `Elandakı ${areaSqm} m² ümumi sahənin qarşısında Çıxarış üzrə rəsmi xalis sahə ${estimatedDeedAreaSqm} m² təşkil edir. Fərqin (${gapSqm.toFixed(1)} m²) eyvan/lodciya və çöl divar payı bazar əmsalı ilə tarazlaşdırılaraq effektiv ${effectiveAreaSqm} m² əsas götürüldü.`;
  } else if (balconySqm !== null && balconySqm > 0 && areaProfile !== "cixaris_xalis") {
    const interiorRaw = areaSqm - balconySqm;
    const netInterior =
      propertyType === "yeni_tikili" && areaProfile === "mtk_muqavile"
        ? interiorRaw * 0.92
        : interiorRaw;
    estimatedDeedAreaSqm = Number((netInterior + balconySqm * 0.3).toFixed(1));
    effectiveAreaSqm = Number((netInterior + balconySqm * 0.35).toFixed(1));
    areaExplanationAz = `Ümumi ${areaSqm} m² sahəyə daxil olan ${balconySqm} m² eyvan/balkon sahəsi 0.35 faydalılıq əmsalı ilə qiymətləndirildi (təxmini Çıxarış sahəsi ~${estimatedDeedAreaSqm} m²).`;
  } else if (propertyType === "yeni_tikili") {
    if (
      areaProfile === "mtk_muqavile" ||
      (areaProfile === "elan_umumi" && input.documentType !== "cixaris")
    ) {
      estimatedDeedAreaSqm = Number((areaSqm * 0.85).toFixed(1));
      effectiveAreaSqm = Number((areaSqm * 0.92).toFixed(1));
      areaExplanationAz = `Yeni tikililərdə elan və MTK müqavilə kvadratı çöl divar, şaxta və eyvanları tam daxil etdiyindən, ${areaSqm} m² elan sahəsi rəsmi Çıxarışda adətən ~${estimatedDeedAreaSqm} m² olur; qiymətləndirmədə bazar tarazlığı üçün effektiv ${effectiveAreaSqm} m² götürüldü.`;
    } else if (areaProfile === "elan_umumi") {
      estimatedDeedAreaSqm = Number((areaSqm * 0.87).toFixed(1));
      effectiveAreaSqm = Number((areaSqm * 0.95).toFixed(1));
      areaExplanationAz = `Elan saytlarında qeyd olunan ümumi sahə adətən eyvan və perimetr payını əhatə edir (${areaSqm} m² elan ≈ ~${estimatedDeedAreaSqm} m² Çıxarış); süni qiymət şişirdilməsinin qarşısını almaq üçün effektiv ${effectiveAreaSqm} m² tətbiq olundu.`;
    }
  } else if (
    propertyType === "kohne_tikili" &&
    (areaProfile === "elan_umumi" || areaProfile === "mtk_muqavile")
  ) {
    estimatedDeedAreaSqm = Number((areaSqm * 0.92).toFixed(1));
    effectiveAreaSqm = Number((areaSqm * 0.96).toFixed(1));
    areaExplanationAz = `Köhnə tikili elanlarında qapalı eyvan/artırma sahəsi tam kvadrat kimi göstərildiyi üçün ${areaSqm} m² elan sahəsi rəsmi ~${estimatedDeedAreaSqm} m² Çıxarış ekvivalenti (effektiv ${effectiveAreaSqm} m²) ilə tarazlaşdırıldı.`;
  }

  const areaAdjustmentDelta =
    effectiveAreaSqm < areaSqm
      ? Math.round(
          (effectiveAreaSqm - areaSqm) * benchmark.basePricePerSqmAzn * projectMult,
        )
      : 0;
  const shrinkagePct =
    areaSqm > 0
      ? Number((((effectiveAreaSqm - areaSqm) / areaSqm) * 100).toFixed(1))
      : 0;

  if (shrinkagePct <= -5) {
    warnings.push(
      `Elan/MTK kvadratı (${areaSqm} m²) rəsmi Çıxarış və eyvan fərqinə görə effektiv ${effectiveAreaSqm} m² (Çıxarış ~${estimatedDeedAreaSqm} m²) kimi qiymətləndirildi.`,
    );
  }

  const areaTransparency: AreaTransparencySummary = {
    declaredAreaSqm: Number(areaSqm.toFixed(1)),
    effectiveAreaSqm,
    estimatedDeedAreaSqm,
    areaProfile,
    balconyAreaSqm: balconySqm,
    shrinkagePct,
    adjustmentAzn: areaAdjustmentDelta,
    explanationAz: areaExplanationAz,
  };

  const structureBase = baseDelta + projectDelta + areaAdjustmentDelta;

  // Street / complex micro-corridor precision
  const rawStreetMatch = input.streetAddress
    ? resolveStreetProfile(input.streetAddress, benchmark.districtSlug)
    : null;
  const streetMatch =
    rawStreetMatch &&
    rawStreetMatch.citySlug === benchmark.citySlug &&
    (!benchmark.districtSlug ||
      !rawStreetMatch.districtSlug ||
      rawStreetMatch.districtSlug === benchmark.districtSlug)
      ? rawStreetMatch
      : null;

  let streetDelta = 0;
  if (streetMatch && streetMatch.priceMultiplier !== 1 && structureBase > 0) {
    const candidateStreetDelta = Math.round(
      structureBase * (streetMatch.priceMultiplier - 1),
    );
    if (Math.abs(candidateStreetDelta) >= 500) {
      streetDelta = candidateStreetDelta;
    }
  }

  // Repair- & document-normalized live scraped comparables blending (only when >= 3 similar listings exist)
  let marketCompDelta = 0;
  let normalizedMedianCompSqm = comparablesSummary?.medianPricePerSqmAzn ?? 0;
  if (comparablesSummary && comparablesSummary.items.length >= 3) {
    const normSqms = comparablesSummary.items
      .map((item) => {
        const rMult = REPAIR_MULT[item.repairLevel] ?? 1.0;
        const dMult = DOC_MULT[item.documentType] ?? 1.0;
        return item.pricePerSqmAzn / Math.max(0.4, rMult * dMult);
      })
      .sort((a, b) => a - b);
    const mid = Math.floor(normSqms.length / 2);
    normalizedMedianCompSqm = Math.round(
      normSqms.length % 2 === 1
        ? normSqms[mid]
        : (normSqms[mid - 1] + normSqms[mid]) / 2,
    );
  }

  if (
    comparablesSummary &&
    comparablesSummary.count >= 3 &&
    normalizedMedianCompSqm > 0 &&
    (propertyType === "yeni_tikili" ||
      propertyType === "kohne_tikili" ||
      propertyType === "ofis_kommersiya") &&
    structureBase > 0 &&
    benchmark.basePricePerSqmAzn > 0
  ) {
    const adjustedCompSqm = clamp(
      normalizedMedianCompSqm * 0.95,
      benchmark.basePricePerSqmAzn * 0.78,
      benchmark.basePricePerSqmAzn * 1.28,
    );
    const blendWeight = comparablesSummary.count >= 5 ? 0.25 : 0.15;
    const blendedSqm =
      benchmark.basePricePerSqmAzn * (1 - blendWeight) +
      adjustedCompSqm * blendWeight;
    const candidateDelta = Math.round(
      structureBase * (blendedSqm / benchmark.basePricePerSqmAzn - 1),
    );
    if (Math.abs(candidateDelta) >= 500) {
      marketCompDelta = candidateDelta;
    }
  }
  const calibratedStructureBase = structureBase + streetDelta + marketCompDelta;

  // 2. Land (for heyet_evi / bag_evi; note bag_evi benchmark already includes 1.05x)
  const effectiveSot =
    propertyType === "heyet_evi" || propertyType === "bag_evi"
      ? computeEffectiveSot(input.landSot ?? 0)
      : 0;
  const landDelta =
    propertyType === "heyet_evi" || propertyType === "bag_evi"
      ? Math.round(effectiveSot * benchmark.landPricePerSotAzn)
      : 0;

  // 3. Repair & Photo Reconciliation
  const declaredRepairMult = REPAIR_MULT[input.repairLevel];
  let effectiveRepairMult = declaredRepairMult;
  let photoConfDelta = 0;

  if (photoAnalysis) {
    const rankDiff = Math.abs(
      REPAIR_RANK[photoAnalysis.repairLevel] - REPAIR_RANK[input.repairLevel],
    );
    const photoMult = REPAIR_MULT[photoAnalysis.repairLevel];
    const conf = photoAnalysis.confidence;

    if (rankDiff === 0) {
      effectiveRepairMult = declaredRepairMult;
      photoConfDelta += 5;
    } else if (rankDiff === 1 && conf >= 0.7) {
      effectiveRepairMult = 0.6 * declaredRepairMult + 0.4 * photoMult;
      warnings.push(
        "Yüklənmiş fotolar elan edilən təmir səviyyəsindən cüzi fərqlənir; qiymətləndirmədə hər iki göstərici tarazlaşdırıldı.",
      );
    } else if (rankDiff >= 2 && conf >= 0.75) {
      effectiveRepairMult = 0.35 * declaredRepairMult + 0.65 * photoMult;
      photoConfDelta -= 14;
      warnings.push(
        "Fotolardakı interyer vəziyyəti seçilmiş təmir səviyyəsindən fərqlənir",
      );
    } else if (rankDiff >= 2 && conf >= 0.5) {
      effectiveRepairMult = 0.6 * declaredRepairMult + 0.4 * photoMult;
      photoConfDelta -= 10;
      warnings.push(
        "Fotolardakı interyer vəziyyəti seçilmiş təmir səviyyəsindən fərqlənir",
      );
    }
  } else {
    photoConfDelta -= 8;
  }

  const repairDelta = Math.round(calibratedStructureBase * (effectiveRepairMult - 1.0));
  const afterRepair = calibratedStructureBase + landDelta + repairDelta;

  // 4. Legal document (Sənəd)
  const docMult = DOC_MULT[input.documentType];
  const docDelta = Math.round(afterRepair * (docMult - 1.0));
  const afterDoc = afterRepair + docDelta;

  const effectiveMortgageEligible =
    input.documentType === "cixaris" && Boolean(input.isMortgageEligible);
  if (input.isMortgageEligible && input.documentType !== "cixaris") {
    warnings.push("İpoteka üçün Çıxarış (Kupça) tələb olunur");
  }

  // 5. Physical & location multipliers on afterDoc
  let areaEffPct = 0;
  if (areaSqm < 42) areaEffPct = 0.05;
  else if (areaSqm <= 58) areaEffPct = 0.025;
  else if (areaSqm <= 110) areaEffPct = 0;
  else if (areaSqm <= 155) areaEffPct = -0.03;
  else if (areaSqm <= 230) areaEffPct = -0.06;
  else areaEffPct = -0.09;

  const areaPerRoom = areaSqm / Math.max(1, rooms);
  let roomEffPct = 0;
  if (areaPerRoom >= 22 && areaPerRoom <= 38) roomEffPct = 0.01;
  else if (areaPerRoom < 16 || areaPerRoom > 60) roomEffPct = -0.02;

  let agePct = 0;
  if (input.buildingAgeYears !== undefined) {
    const age = input.buildingAgeYears;
    if (age <= 5) agePct = 0.03;
    else if (age <= 15) agePct = 0;
    else if (age <= 35) agePct = -0.03;
    else agePct = input.buildingProject === "stalinka" ? 0 : -0.05;
  }

  let floorElevPct = 0;
  if (
    propertyType === "ofis_kommersiya" &&
    input.floor !== undefined &&
    input.totalFloors !== undefined
  ) {
    if (input.floor === -1) floorElevPct -= 0.25;
    else if (input.floor === 1) floorElevPct += 0.15;
    if (input.floor > 5 && input.hasElevator === false) floorElevPct -= 0.05;
  } else if (
    (propertyType === "yeni_tikili" || propertyType === "kohne_tikili") &&
    input.floor !== undefined &&
    input.totalFloors !== undefined
  ) {
    const elev =
      input.hasElevator ??
      (propertyType === "yeni_tikili" ? true : input.totalFloors >= 6);
    if (input.floor === 1) {
      floorElevPct += propertyType === "kohne_tikili" ? -0.06 : -0.04;
    } else if (input.floor === input.totalFloors && input.totalFloors > 1) {
      floorElevPct += elev ? -0.02 : -0.06;
    } else if (input.floor >= 2 && input.floor < input.totalFloors) {
      floorElevPct += 0.02;
    }
    if (input.totalFloors > 5 && !elev) {
      floorElevPct -= 0.05;
    }
  }

  let ceilingPct = 0;
  if (input.ceilingHeightM !== undefined) {
    const h = input.ceilingHeightM;
    if (h < 2.65) ceilingPct = -0.03;
    else if (h <= 3.05) ceilingPct = 0;
    else if (h <= 3.35) ceilingPct = 0.025;
    else ceilingPct = 0.045;
  }

  let metroPct = 0;
  if (input.metroMinutes !== undefined && benchmark.citySlug === "baki") {
    const m = input.metroMinutes;
    if (m <= 5) metroPct = 0.06;
    else if (m <= 10) metroPct = 0.03;
    else if (m <= 18) metroPct = 0;
    else if (
      benchmark.districtSlug &&
      METRO_ELIGIBLE_BAKU_DISTRICTS.has(benchmark.districtSlug)
    ) {
      metroPct = -0.03;
    }
  }

  let viewPct = 0;
  if (input.viewType === "deniz") viewPct = 0.08;
  else if (input.viewType === "park") viewPct = 0.04;

  let heatingPct = 0;
  if (input.heatingType === "kombi") heatingPct = 0.015;
  else if (input.heatingType === "merkezi") heatingPct = 0.005;
  else if (input.heatingType === "kondisioner") heatingPct = -0.02;
  else if (input.heatingType === "yoxdur") heatingPct = -0.05;

  let parkingDelta = 0;
  if (input.parkingType === "yeralti_qaraj") {
    parkingDelta = Math.round(
      Math.max(afterDoc * 0.03, Math.min(8000, afterDoc * 0.12)),
    );
  } else if (input.parkingType === "heyet_parkinq") {
    parkingDelta = Math.round(afterDoc * 0.01);
  }

  const mortgagePct = effectiveMortgageEligible ? 0.01 : 0;

  const areaRoomAgeDelta =
    Math.round(afterDoc * areaEffPct) +
    Math.round(afterDoc * roomEffPct) +
    Math.round(afterDoc * agePct);
  const floorElevCeilDelta =
    Math.round(afterDoc * floorElevPct) + Math.round(afterDoc * ceilingPct);
  const metroViewDelta =
    Math.round(afterDoc * metroPct) + Math.round(afterDoc * viewPct);
  let heatParkMortDelta =
    Math.round(afterDoc * heatingPct) +
    parkingDelta +
    Math.round(afterDoc * mortgagePct);

  const rawPropertyOnly =
    baseDelta +
    projectDelta +
    areaAdjustmentDelta +
    streetDelta +
    marketCompDelta +
    landDelta +
    repairDelta +
    docDelta +
    areaRoomAgeDelta +
    floorElevCeilDelta +
    metroViewDelta +
    heatParkMortDelta;

  const propertyOnlyAzn = Math.max(1000, roundToNearest500(rawPropertyOnly));
  const roundingDelta = propertyOnlyAzn - rawPropertyOnly;

  let appendRoundingStep = false;
  if (roundingDelta !== 0) {
    if (heatParkMortDelta !== 0) {
      heatParkMortDelta += roundingDelta;
    } else {
      appendRoundingStep = true;
    }
  }

  // Build property waterfall steps with strict runningTotalAzn & exact integer sum
  const propertySteps: Array<{
    key: string;
    labelAz: string;
    deltaAzn: number;
    multiplier?: number;
    category: "property";
    noteAz?: string;
  }> = [
    {
      key: "base",
      labelAz: `${benchmark.resolvedLabelAz} baza qiyməti (${Math.round(benchmark.basePricePerSqmAzn)} ₼/m²)`,
      deltaAzn: baseDelta,
      category: "property",
    },
  ];

  if (propertyType === "kohne_tikili" && input.buildingProject && projectDelta !== 0) {
    propertySteps.push({
      key: "project",
      labelAz: `Bina layihəsi (${PROJECT_LABELS_AZ[input.buildingProject]})`,
      deltaAzn: projectDelta,
      multiplier: projectMult,
      category: "property",
    });
  }

  if (areaAdjustmentDelta !== 0) {
    propertySteps.push({
      key: "area_transparency",
      labelAz: `Sahə şəffaflığı (${areaSqm} m² → effektiv ${effectiveAreaSqm} m², Çıxarış ~${estimatedDeedAreaSqm} m²)`,
      deltaAzn: areaAdjustmentDelta,
      category: "property",
      noteAz: areaExplanationAz,
    });
  }

  if (streetDelta !== 0 && streetMatch) {
    propertySteps.push({
      key: "street_corridor",
      labelAz: `Küçə / kompleks yerləşmə korreksiyası (${streetMatch.labelAz})`,
      deltaAzn: streetDelta,
      multiplier: streetMatch.priceMultiplier,
      category: "property",
      noteAz: streetMatch.tierNoteAz,
    });
  }

  if (marketCompDelta !== 0 && comparablesSummary) {
    propertySteps.push({
      key: "market_comparables",
      labelAz: `Real bazar elanları ilə uyğunlaşdırma (${comparablesSummary.count} oxşar elan medianı: ${Math.round(comparablesSummary.medianPricePerSqmAzn)} ₼/m²)`,
      deltaAzn: marketCompDelta,
      category: "property",
    });
  }

  if ((propertyType === "heyet_evi" || propertyType === "bag_evi") && landDelta !== 0) {
    propertySteps.push({
      key: "land",
      labelAz: `Torpaq sahəsi (${input.landSot} sot, effektiv ${effectiveSot.toFixed(2)} sot)`,
      deltaAzn: landDelta,
      category: "property",
    });
  }

  if (repairDelta !== 0) {
    propertySteps.push({
      key: "repair",
      labelAz: "Təmir səviyyəsi və foto uzlaşdırması",
      deltaAzn: repairDelta,
      multiplier: Number(effectiveRepairMult.toFixed(3)),
      category: "property",
    });
  }

  if (docDelta !== 0) {
    propertySteps.push({
      key: "document",
      labelAz: "Hüquqi sənəd statusu",
      deltaAzn: docDelta,
      multiplier: docMult,
      category: "property",
    });
  }

  if (areaRoomAgeDelta !== 0) {
    propertySteps.push({
      key: "area_room_age",
      labelAz: "Sahə səmərəliliyi, otaq planı və bina yaşı",
      deltaAzn: areaRoomAgeDelta,
      category: "property",
    });
  }

  if (floorElevCeilDelta !== 0) {
    propertySteps.push({
      key: "floor_elev_ceil",
      labelAz: "Mərtəbə, lift və tavan hündürlüyü",
      deltaAzn: floorElevCeilDelta,
      category: "property",
    });
  }

  if (metroViewDelta !== 0) {
    propertySteps.push({
      key: "metro_view",
      labelAz: "Metro yaxınlığı və mənzərə",
      deltaAzn: metroViewDelta,
      category: "property",
    });
  }

  if (heatParkMortDelta !== 0) {
    propertySteps.push({
      key: "heat_park_mort",
      labelAz: "İstilik, parkinq və ipoteka uyğunluğu",
      deltaAzn: heatParkMortDelta,
      category: "property",
    });
  }

  if (appendRoundingStep) {
    propertySteps.push({
      key: "rounding",
      labelAz: "Bazar addımı yuvarlaqlaşdırması",
      deltaAzn: roundingDelta,
      category: "property",
    });
  }

  // Evaluate furniture against propertyOnlyAzn
  const furnitureSummary = evaluateFurniture({
    isFurnished: input.isFurnished,
    quickFurnishedMode: input.quickFurnishedMode,
    quickFurnitureCondition: input.quickFurnitureCondition,
    furnitureItems: input.furnitureItems,
    rooms,
    propertyOnlyAzn,
    photoAnalysis,
  });

  for (const w of furnitureSummary.warnings) {
    warnings.push(w);
  }

  const furnitureValueAzn = furnitureSummary.totalCappedAzn;
  const estimatedPriceAzn = propertyOnlyAzn + furnitureValueAzn;

  const waterfall: WaterfallStep[] = [];
  let running = 0;
  for (const step of propertySteps) {
    running += step.deltaAzn;
    waterfall.push({
      key: step.key,
      labelAz: step.labelAz,
      deltaAzn: step.deltaAzn,
      multiplier: step.multiplier,
      runningTotalAzn: running,
      category: "property",
      noteAz: step.noteAz,
    });
  }

  if (input.isFurnished) {
    running += furnitureValueAzn;
    waterfall.push({
      key: "furniture",
      labelAz: "Əşya və mebel dəyəri (ayrıca)",
      deltaAzn: furnitureValueAzn,
      runningTotalAzn: running,
      category: "furniture",
    });
  }

  // Confidence Score (25..98)
  const baseConf = input.sourceUrl ? 68 : 78;
  const levelBonus =
    benchmark.resolvedLevel === "micro_district"
      ? 6
      : benchmark.resolvedLevel === "district"
        ? 2
        : benchmark.citySlug === "baki"
          ? -4
          : 0;
  const optionalCount = [
    input.metroMinutes !== undefined,
    input.ceilingHeightM !== undefined,
    input.buildingAgeYears !== undefined,
    input.heatingType !== undefined,
    input.viewType !== undefined,
    input.parkingType !== undefined,
  ].filter(Boolean).length;
  const optionalBonus = Math.min(6, optionalCount);
  const docConfDelta = input.documentType === "namelum" ? -10 : 0;
  const compConfDelta =
    comparablesSummary && comparablesSummary.count >= 3 ? 4 : 0;

  const confidenceScore = Math.round(
    clamp(
      baseConf +
        levelBonus +
        optionalBonus +
        docConfDelta +
        photoConfDelta +
        furnitureSummary.confidenceDelta +
        compConfDelta,
      25,
      98,
    ),
  );

  const confidenceLabel =
    confidenceScore >= 80
      ? "Yüksək etibarlılıq"
      : confidenceScore >= 60
        ? "Orta etibarlılıq"
        : "İlkin təxmin";

  // Price Range (min / max)
  const spread = clamp(
    0.18 - 0.1 * (confidenceScore / 100),
    benchmark.minSpreadPct / 100,
    benchmark.maxSpreadPct / 100,
  );
  const minPriceAzn = Math.min(
    estimatedPriceAzn - 500,
    Math.max(500, roundToNearest500(estimatedPriceAzn * (1 - spread))),
  );
  const maxPriceAzn = Math.max(
    estimatedPriceAzn + 500,
    roundToNearest500(estimatedPriceAzn * (1 + spread)),
  );

  const mortgageYield = evaluateMortgageAndYield({
    estimatedPriceAzn,
    documentType: input.documentType,
    repairLevel: input.repairLevel,
    isFurnished: input.isFurnished,
    furnitureValueAzn,
    baseRentalYieldAnnualPct: benchmark.rentalYieldAnnualPct,
  });

  return {
    minPriceAzn,
    estimatedPriceAzn,
    maxPriceAzn,
    propertyOnlyAzn,
    furnitureValueAzn,
    pricePerSqmAzn: Math.round(propertyOnlyAzn / Math.max(1, effectiveAreaSqm)),
    districtAvgPerSqmAzn: Math.round(benchmark.basePricePerSqmAzn),
    confidenceScore,
    confidenceLabel,
    waterfall,
    photoAnalysis,
    furnitureBreakdown: furnitureSummary.items,
    comparablesSummary,
    mortgageYield,
    areaTransparency,
    warnings: Array.from(new Set(warnings)),
    resolvedLocation: {
      citySlug: benchmark.citySlug,
      cityNameAz: benchmark.cityNameAz,
      districtSlug: benchmark.districtSlug,
      districtNameAz: benchmark.districtNameAz,
      microDistrictSlug: benchmark.microDistrictSlug,
      microDistrictNameAz: benchmark.microDistrictNameAz,
      resolvedLevel: benchmark.resolvedLevel,
      resolvedLabelAz: benchmark.resolvedLabelAz,
    },
  };
}

export async function evaluateProperty(
  input: ValuationInput,
  options?: {
    photoRecords?: Array<{
      id: string;
      storageKey: string;
      pixelMetrics: PixelMetrics | null;
      inferredRepairLevel: RepairLevel | null;
      inferredRepairScore: number | null;
      detectedFurniture: boolean | null;
    }>;
    comparablesSummary?: ComparablesSummary | null;
    allowAiVision?: boolean;
  },
): Promise<{
  result: ValuationResult;
  benchmark: ResolvedBenchmark;
}> {
  const benchmark = await resolveActiveBenchmark({
    cityOrRegion: input.cityOrRegion,
    district: input.district,
    microDistrict: input.microDistrict,
    streetAddress: input.streetAddress,
    propertyType: input.propertyType,
  });

  const photoRecords = options?.photoRecords ?? [];
  const photoAnalysis =
    photoRecords.length > 0
      ? await analyzePhotos(photoRecords, {
          allowAiVision: options?.allowAiVision,
          propertyTypeLabelAz: input.propertyType,
        })
      : null;

  const result = calculateValuation(
    input,
    benchmark,
    photoAnalysis,
    options?.comparablesSummary ?? null,
  );

  return { result, benchmark };
}
