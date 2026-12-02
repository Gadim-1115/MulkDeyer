import { describe, expect, it } from "vitest";
import {
  FURNITURE_BASE_PRICES_AZN,
  FURNITURE_MAX_QTY,
  evaluateFurniture,
  getAgeDepreciationFactor,
} from "@/lib/valuation/furniture";
import type {
  FurnitureBrandTier,
  FurnitureCategory,
  FurnitureCondition,
  PhotoAnalysisSummary,
} from "@/types/valuation";

const CATEGORIES: FurnitureCategory[] = [
  "metbex",
  "qonaq_otagi",
  "yataq_otagi",
  "meiset_texnikasi",
  "kombi_istilik",
  "ofis_diger",
];
const BRANDS: FurnitureBrandTier[] = ["ekonom", "standart", "premium"];
const CONDITIONS: FurnitureCondition[] = [
  "yeni_ela",
  "yaxsi",
  "orta",
  "kohne_temire_ehtiyacli",
];

describe("Furniture & Household Items Estimator (F6)", () => {
  it("returns 0 and empty breakdown when property is unfurnished", () => {
    const res = evaluateFurniture({
      isFurnished: false,
      furnitureItems: [
        {
          category: "metbex",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 0,
          quantity: 1,
        },
      ],
      rooms: 3,
      propertyOnlyAzn: 200_000,
    });

    expect(res.mode).toBe("none");
    expect(res.totalCappedAzn).toBe(0);
    expect(res.totalRawAzn).toBe(0);
    expect(res.items).toHaveLength(0);
    expect(res.warnings).toHaveLength(0);
  });

  it("covers all 6 categories x 3 brand tiers x 4 conditions x 5 age brackets monotonically", () => {
    for (const cat of CATEGORIES) {
      expect(FURNITURE_MAX_QTY[cat]).toBeGreaterThan(0);

      // Brand monotonicity: premium > standart > ekonom
      const brandValues = BRANDS.map(
        (b) =>
          evaluateFurniture({
            isFurnished: true,
            furnitureItems: [
              {
                category: cat,
                brandTier: b,
                condition: "yaxsi",
                ageYears: 2,
                quantity: 1,
              },
            ],
            rooms: 2,
            propertyOnlyAzn: 500_000,
          }).totalRawAzn,
      );
      expect(brandValues[2]).toBeGreaterThan(brandValues[1]);
      expect(brandValues[1]).toBeGreaterThan(brandValues[0]);

      // Condition monotonicity: yeni_ela > yaxsi > orta > kohne_temire_ehtiyacli
      const condValues = CONDITIONS.map(
        (c) =>
          evaluateFurniture({
            isFurnished: true,
            furnitureItems: [
              {
                category: cat,
                brandTier: "standart",
                condition: c,
                ageYears: 1,
                quantity: 1,
              },
            ],
            rooms: 2,
            propertyOnlyAzn: 500_000,
          }).totalRawAzn,
      );
      expect(condValues[0]).toBeGreaterThan(condValues[1]);
      expect(condValues[1]).toBeGreaterThan(condValues[2]);
      expect(condValues[2]).toBeGreaterThan(condValues[3]);
    }

    // 5 age depreciation brackets: 0-1 (1.00) > 2-3 (0.85) > 4-6 (0.68) > 7-10 (0.48) > >10 (0.30)
    const ages = [1, 3, 5, 8, 12];
    const ageFactors = ages.map((a) => getAgeDepreciationFactor(a));
    expect(ageFactors).toEqual([1.0, 0.85, 0.68, 0.48, 0.3]);

    expect(FURNITURE_BASE_PRICES_AZN.metbex.standart).toBe(2800);
    expect(FURNITURE_BASE_PRICES_AZN.qonaq_otagi.premium).toBe(6500);
  });

  it("evaluates quick package mode and halves value when photos show no furniture", () => {
    const noPhoto = evaluateFurniture({
      isFurnished: true,
      quickFurnishedMode: true,
      quickFurnitureCondition: "yaxsi",
      rooms: 3,
      propertyOnlyAzn: 250_000,
      photoAnalysis: null,
    });
    expect(noPhoto.mode).toBe("quick_package");
    expect(noPhoto.items).toHaveLength(1);
    expect(noPhoto.items[0].isQuickPackage).toBe(true);
    // (3 * 2200 + 2500) * 0.65 = 9100 * 0.65 = 5915 -> rounded to 50 = 5900
    expect(noPhoto.totalRawAzn).toBe(5900);

    const emptyPhotoAnalysis: PhotoAnalysisSummary = {
      photoCount: 2,
      repairLevel: "orta",
      repairScore: 50,
      detectedFurniturePresent: false,
      confidence: 0.76,
      source: "pixel_heuristic",
      notesAz: [],
    };
    const withMismatch = evaluateFurniture({
      isFurnished: true,
      quickFurnishedMode: true,
      quickFurnitureCondition: "yaxsi",
      rooms: 3,
      propertyOnlyAzn: 250_000,
      photoAnalysis: emptyPhotoAnalysis,
    });
    expect(withMismatch.totalRawAzn).toBe(2950);
    expect(withMismatch.warnings.some((w) => w.includes("Fotolarda mebel"))).toBe(true);
  });

  it("enforces the strict 35% safety cap rounded down to 500 AZN", () => {
    const propertyOnlyAzn = 40_000; // 35% = 14,000
    const res = evaluateFurniture({
      isFurnished: true,
      furnitureItems: [
        {
          category: "metbex",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 0,
          quantity: 2,
        },
        {
          category: "qonaq_otagi",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 0,
          quantity: 2,
        },
        {
          category: "yataq_otagi",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 0,
          quantity: 4,
        },
      ],
      rooms: 4,
      propertyOnlyAzn,
    });

    expect(res.capLimitAzn).toBe(14_000);
    expect(res.capApplied).toBe(true);
    expect(res.totalCappedAzn).toBe(14_000);
    expect(res.totalCappedAzn).toBeLessThanOrEqual(propertyOnlyAzn * 0.35);
    expect(res.totalCappedAzn % 500).toBe(0);
    expect(res.warnings.some((w) => w.includes("35%"))).toBe(true);
  });

  it("emits a residual value warning when tiny old ekonom items round to 0 AZN", () => {
    const res = evaluateFurniture({
      isFurnished: true,
      furnitureItems: [
        {
          category: "ofis_diger",
          brandTier: "ekonom",
          condition: "kohne_temire_ehtiyacli",
          ageYears: 15,
          quantity: 1,
        },
      ],
      rooms: 1,
      propertyOnlyAzn: 60_000,
    });

    expect(res.totalCappedAzn).toBe(0);
    expect(res.items).toHaveLength(1);
    expect(res.warnings.some((w) => w.includes("0 ₼"))).toBe(true);
  });
});
