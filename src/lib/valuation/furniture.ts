import { FURNITURE_CATEGORY_LABELS_AZ } from "@/lib/valuation/format";
import type {
  FurnitureBrandTier,
  FurnitureCategory,
  FurnitureCondition,
  FurnitureItemBreakdown,
  FurnitureItemInput,
  FurnitureValuationSummary,
  PhotoAnalysisSummary,
} from "@/types/valuation";

export const FURNITURE_BASE_PRICES_AZN: Record<
  FurnitureCategory,
  Record<FurnitureBrandTier, number>
> = {
  metbex: { ekonom: 1200, standart: 2800, premium: 6000 },
  qonaq_otagi: { ekonom: 1400, standart: 3000, premium: 6500 },
  yataq_otagi: { ekonom: 1000, standart: 2200, premium: 5000 },
  meiset_texnikasi: { ekonom: 500, standart: 950, premium: 1800 },
  kombi_istilik: { ekonom: 750, standart: 1250, premium: 2100 },
  ofis_diger: { ekonom: 450, standart: 1000, premium: 2400 },
};

export const FURNITURE_MAX_QTY: Record<FurnitureCategory, number> = {
  metbex: 2,
  qonaq_otagi: 2,
  yataq_otagi: 5,
  meiset_texnikasi: 12,
  kombi_istilik: 3,
  ofis_diger: 10,
};

export const FURNITURE_CONDITION_MULTIPLIERS: Record<FurnitureCondition, number> = {
  yeni_ela: 0.85,
  yaxsi: 0.65,
  orta: 0.42,
  kohne_temire_ehtiyacli: 0.18,
};

export function getAgeDepreciationFactor(ageYears: number): number {
  const safeAge = Math.max(0, Math.min(50, Math.round(ageYears)));
  if (safeAge <= 1) return 1.0;
  if (safeAge <= 3) return 0.85;
  if (safeAge <= 6) return 0.68;
  if (safeAge <= 10) return 0.48;
  return 0.3;
}

export function roundToNearest50(val: number): number {
  return Math.round(val / 50) * 50;
}

export function roundToNearest500(val: number): number {
  return Math.round(val / 500) * 500;
}

export function evaluateFurniture(params: {
  isFurnished: boolean;
  quickFurnishedMode?: boolean;
  quickFurnitureCondition?: FurnitureCondition;
  furnitureItems?: FurnitureItemInput[];
  rooms: number;
  propertyOnlyAzn: number;
  photoAnalysis?: PhotoAnalysisSummary | null;
}): FurnitureValuationSummary {
  const {
    isFurnished,
    quickFurnishedMode,
    quickFurnitureCondition,
    furnitureItems,
    rooms,
    propertyOnlyAzn,
    photoAnalysis,
  } = params;

  const capLimitAzn = Math.max(0, Math.floor((propertyOnlyAzn * 0.35) / 500) * 500);

  if (!isFurnished) {
    return {
      mode: "none",
      totalRawAzn: 0,
      totalCappedAzn: 0,
      capApplied: false,
      capLimitAzn,
      items: [],
      confidenceDelta: 0,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  let confidenceDelta = 0;
  const validItems = (furnitureItems ?? []).slice(0, 30);
  const useQuickPackage = Boolean(quickFurnishedMode) || validItems.length === 0;

  let mode: "itemized" | "quick_package" = "itemized";
  let breakdown: FurnitureItemBreakdown[] = [];
  let rawTotal = 0;

  if (!useQuickPackage) {
    mode = "itemized";
    for (const item of validItems) {
      const category = item.category;
      const brandTier = item.brandTier;
      const condition = item.condition;
      const maxQty = FURNITURE_MAX_QTY[category];
      const quantity = Math.max(1, Math.min(maxQty, Math.round(item.quantity)));
      const ageYears = Math.max(0, Math.min(50, Math.round(item.ageYears)));

      const baseUnitPriceAzn = FURNITURE_BASE_PRICES_AZN[category][brandTier];
      const conditionMultiplier = FURNITURE_CONDITION_MULTIPLIERS[condition];
      const ageDepreciationFactor = getAgeDepreciationFactor(ageYears);

      const unitRaw = baseUnitPriceAzn * conditionMultiplier * ageDepreciationFactor;
      const unitValueAzn = Math.round(unitRaw);
      const totalValueAzn = Math.max(0, roundToNearest50(unitRaw * quantity));

      rawTotal += totalValueAzn;

      breakdown.push({
        category,
        categoryLabelAz: FURNITURE_CATEGORY_LABELS_AZ[category],
        nameAz: item.nameAz?.trim() || FURNITURE_CATEGORY_LABELS_AZ[category],
        brandTier,
        condition,
        ageYears,
        quantity,
        baseUnitPriceAzn,
        conditionMultiplier,
        ageDepreciationFactor,
        unitValueAzn,
        totalValueAzn,
        isQuickPackage: false,
      });
    }
    confidenceDelta += 2;
  } else {
    mode = "quick_package";
    const cond: FurnitureCondition = quickFurnitureCondition ?? "orta";
    const condMult = FURNITURE_CONDITION_MULTIPLIERS[cond];
    const basePackage = Math.max(1, rooms) * 2200 + 2500;
    let quickVal = Math.max(0, roundToNearest50(basePackage * condMult));

    if (photoAnalysis && !photoAnalysis.detectedFurniturePresent) {
      quickVal = Math.max(0, roundToNearest50(quickVal * 0.5));
    }

    rawTotal = quickVal;
    confidenceDelta -= 5;

    breakdown = [
      {
        category: "qonaq_otagi",
        categoryLabelAz: "Təxmini əşya paketi",
        nameAz: `Təxmini əşya paketi (${Math.max(1, rooms)} otaq)`,
        brandTier: "standart",
        condition: cond,
        ageYears: 3,
        quantity: 1,
        baseUnitPriceAzn: basePackage,
        conditionMultiplier: condMult,
        ageDepreciationFactor: 1.0,
        unitValueAzn: quickVal,
        totalValueAzn: quickVal,
        isQuickPackage: true,
      },
    ];
  }

  if (photoAnalysis) {
    if (photoAnalysis.detectedFurniturePresent) {
      confidenceDelta += 3;
    } else {
      warnings.push(
        "Fotolarda mebel müşahidə olunmadı; əşya dəyəri ayrıca təsdiq tələb edir",
      );
      confidenceDelta -= 4;
    }
  }

  const roundedRaw = Math.max(0, roundToNearest50(rawTotal));
  let totalCappedAzn = Math.min(capLimitAzn, roundedRaw);
  let capApplied = false;

  if (rawTotal > capLimitAzn) {
    totalCappedAzn = capLimitAzn;
    capApplied = true;
    warnings.push(
      "Əşya və mebel dəyəri əmlakın əşyasız dəyərinin 35%-lik maksimum həddi ilə məhdudlaşdırıldı",
    );
  }

  if (totalCappedAzn === 0) {
    warnings.push(
      "Əşyaların qalıq bazar dəyəri minimal olduğu üçün 0 ₼ kimi qiymətləndirildi",
    );
  }

  return {
    mode,
    totalRawAzn: rawTotal,
    totalCappedAzn,
    capApplied,
    capLimitAzn,
    items: breakdown,
    confidenceDelta,
    warnings,
  };
}
