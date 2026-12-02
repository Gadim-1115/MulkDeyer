import { describe, expect, it } from "vitest";
import {
  calculateValuation,
  computeEffectiveSot,
  type ResolvedBenchmark,
} from "@/lib/valuation/engine";
import { ValuationValidationError } from "@/lib/valuation/geography";
import type {
  BuildingProjectType,
  DocumentType,
  PhotoAnalysisSummary,
  ValuationInput,
  ValuationResult,
} from "@/types/valuation";

const BASE_BENCHMARK: ResolvedBenchmark = {
  citySlug: "baki",
  cityNameAz: "Bakı",
  districtSlug: "yasamal",
  districtNameAz: "Yasamal",
  microDistrictSlug: null,
  microDistrictNameAz: null,
  basePricePerSqmAzn: 2950,
  landPricePerSotAzn: 65000,
  rentalYieldAnnualPct: 5.8,
  annualTrendPct: 7.5,
  minSpreadPct: 7,
  maxSpreadPct: 12,
  resolvedLevel: "district",
  resolvedLabelAz: "Bakı, Yasamal rayonu",
};

function assertWaterfallInvariants(result: ValuationResult, isFurnished: boolean) {
  const propertySteps = result.waterfall.filter((s) => s.category !== "furniture");
  const propertySum = propertySteps.reduce((acc, s) => acc + s.deltaAzn, 0);
  expect(propertySum).toBe(result.propertyOnlyAzn);
  expect(result.propertyOnlyAzn + result.furnitureValueAzn).toBe(result.estimatedPriceAzn);
  expect(result.propertyOnlyAzn % 500).toBe(0);
  expect(result.estimatedPriceAzn % 50).toBe(0);
  expect(result.minPriceAzn).toBeLessThan(result.estimatedPriceAzn);
  expect(result.maxPriceAzn).toBeGreaterThan(result.estimatedPriceAzn);
  expect(result.confidenceScore).toBeGreaterThanOrEqual(25);
  expect(result.confidenceScore).toBeLessThanOrEqual(98);

  const lastStep = result.waterfall[result.waterfall.length - 1];
  expect(lastStep?.runningTotalAzn).toBe(result.estimatedPriceAzn);
  if (isFurnished) {
    expect(result.waterfall.some((s) => s.key === "furniture")).toBe(true);
  } else {
    expect(result.furnitureValueAzn).toBe(0);
  }
}

describe("Core Valuation Engine pure calculation (F4)", () => {
  it("preserves exact integer waterfall invariants across all 5 property types", () => {
    const inputs: ValuationInput[] = [
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "yeni_tikili",
        areaSqm: 93.7,
        rooms: 3,
        floor: 8,
        totalFloors: 16,
        hasElevator: true,
        documentType: "cixaris",
        repairLevel: "yaxsi",
        heatingType: "kombi",
        ceilingHeightM: 3.1,
        buildingAgeYears: 4,
        viewType: "park",
        parkingType: "yeralti_qaraj",
        isMortgageEligible: true,
        isFurnished: true,
        furnitureItems: [
          {
            category: "metbex",
            brandTier: "standart",
            condition: "yaxsi",
            ageYears: 2,
            quantity: 1,
          },
        ],
      },
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "kohne_tikili",
        buildingProject: "stalinka",
        areaSqm: 78,
        rooms: 3,
        floor: 3,
        totalFloors: 5,
        hasElevator: false,
        documentType: "cixaris",
        repairLevel: "orta",
        isFurnished: false,
      },
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "heyet_evi",
        areaSqm: 180,
        landSot: 8,
        rooms: 5,
        documentType: "belediyye",
        repairLevel: "yaxsi",
        isFurnished: false,
      },
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "bag_evi",
        areaSqm: 220,
        landSot: 16,
        rooms: 6,
        documentType: "cixaris",
        repairLevel: "ela_dizayner",
        isFurnished: true,
        quickFurnishedMode: true,
        quickFurnitureCondition: "yeni_ela",
      },
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "ofis_kommersiya",
        areaSqm: 120,
        rooms: 4,
        floor: 1,
        totalFloors: 12,
        hasElevator: true,
        documentType: "cixaris",
        repairLevel: "yaxsi",
        isFurnished: false,
      },
    ];

    for (const input of inputs) {
      const res = calculateValuation(input, BASE_BENCHMARK, null);
      assertWaterfallInvariants(res, input.isFurnished);
    }
  });

  it("orders Köhnə tikili projects strictly: stalinka > minsk > leninqrad > kiyev > eksperimental > xrusov", () => {
    const order: BuildingProjectType[] = [
      "stalinka",
      "minsk",
      "leninqrad",
      "kiyev",
      "eksperimental",
      "xrusov",
    ];
    const values = order.map((bp) =>
      calculateValuation(
        {
          cityOrRegion: "baki",
          district: "yasamal",
          propertyType: "kohne_tikili",
          buildingProject: bp,
          areaSqm: 75,
          rooms: 3,
          floor: 3,
          totalFloors: 5,
          documentType: "cixaris",
          repairLevel: "orta",
          isFurnished: false,
        },
        BASE_BENCHMARK,
        null,
      ).propertyOnlyAzn,
    );

    for (let i = 0; i < values.length - 1; i++) {
      expect(values[i]).toBeGreaterThan(values[i + 1]);
    }
  });

  it("applies diminishing marginal sot for heyet_evi and does not double-multiply bag_evi by 1.05", () => {
    expect(computeEffectiveSot(4)).toBeCloseTo(4, 5);
    expect(computeEffectiveSot(6)).toBeCloseTo(6, 5);
    expect(computeEffectiveSot(15)).toBeCloseTo(6 + 9 * 0.85, 5);
    expect(computeEffectiveSot(30)).toBeCloseTo(6 + 9 * 0.85 + 15 * 0.7, 5);

    const bagBenchmark: ResolvedBenchmark = {
      ...BASE_BENCHMARK,
      basePricePerSqmAzn: Math.round((BASE_BENCHMARK.basePricePerSqmAzn * 1.05) / 10) * 10,
    };
    const res = calculateValuation(
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "bag_evi",
        areaSqm: 100,
        landSot: 6,
        rooms: 4,
        documentType: "cixaris",
        repairLevel: "orta",
        isFurnished: false,
      },
      bagBenchmark,
      null,
    );

    const baseStep = res.waterfall.find((s) => s.key === "base");
    expect(baseStep?.deltaAzn).toBe(100 * bagBenchmark.basePricePerSqmAzn);
  });

  it("applies commercial floor rules and rejects invalid residential floors", () => {
    const officeFloor1 = calculateValuation(
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "ofis_kommersiya",
        areaSqm: 100,
        rooms: 3,
        floor: 1,
        totalFloors: 10,
        documentType: "cixaris",
        repairLevel: "orta",
        isFurnished: false,
      },
      BASE_BENCHMARK,
      null,
    );

    const officeBasement = calculateValuation(
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "ofis_kommersiya",
        areaSqm: 100,
        rooms: 3,
        floor: -1,
        totalFloors: 10,
        documentType: "cixaris",
        repairLevel: "orta",
        isFurnished: false,
      },
      BASE_BENCHMARK,
      null,
    );

    expect(officeFloor1.propertyOnlyAzn).toBeGreaterThan(officeBasement.propertyOnlyAzn);

    expect(() =>
      calculateValuation(
        {
          cityOrRegion: "baki",
          district: "yasamal",
          propertyType: "yeni_tikili",
          areaSqm: 80,
          rooms: 2,
          floor: -1,
          totalFloors: 10,
          documentType: "cixaris",
          repairLevel: "orta",
          isFurnished: false,
        },
        BASE_BENCHMARK,
        null,
      ),
    ).toThrow(ValuationValidationError);

    expect(() =>
      calculateValuation(
        {
          cityOrRegion: "baki",
          district: "yasamal",
          propertyType: "yeni_tikili",
          areaSqm: 80,
          rooms: 2,
          floor: 12,
          totalFloors: 10,
          documentType: "cixaris",
          repairLevel: "orta",
          isFurnished: false,
        },
        BASE_BENCHMARK,
        null,
      ),
    ).toThrow(ValuationValidationError);
  });

  it("orders Sənəd multipliers and disables mortgage on non-Çıxarış documents", () => {
    const docs: DocumentType[] = ["cixaris", "muqavile", "belediyye", "senedsiz"];
    const results = docs.map((doc) =>
      calculateValuation(
        {
          cityOrRegion: "baki",
          district: "yasamal",
          propertyType: "yeni_tikili",
          areaSqm: 100,
          rooms: 3,
          floor: 5,
          totalFloors: 12,
          documentType: doc,
          repairLevel: "orta",
          isMortgageEligible: true,
          isFurnished: false,
        },
        BASE_BENCHMARK,
        null,
      ),
    );

    expect(results[0].propertyOnlyAzn).toBeGreaterThan(results[1].propertyOnlyAzn);
    expect(results[1].propertyOnlyAzn).toBeGreaterThan(results[2].propertyOnlyAzn);
    expect(results[2].propertyOnlyAzn).toBeGreaterThan(results[3].propertyOnlyAzn);

    expect(results[0].mortgageYield.isMortgageEligible).toBe(true);
    for (let i = 1; i < results.length; i++) {
      expect(results[i].mortgageYield.isMortgageEligible).toBe(false);
      expect(results[i].warnings.some((w) => w.includes("Çıxarış"))).toBe(true);
    }
  });

  it("reconciles declared repair level with photo CV analysis when photos diverge", () => {
    const baseInput: ValuationInput = {
      cityOrRegion: "baki",
      district: "yasamal",
      propertyType: "yeni_tikili",
      areaSqm: 100,
      rooms: 3,
      floor: 5,
      totalFloors: 12,
      documentType: "cixaris",
      repairLevel: "ela_dizayner",
      isFurnished: false,
    };

    const matchingPhoto: PhotoAnalysisSummary = {
      photoCount: 3,
      repairLevel: "ela_dizayner",
      repairScore: 86,
      detectedFurniturePresent: true,
      confidence: 0.85,
      source: "pixel_heuristic",
      notesAz: [],
    };
    const podmayakPhoto: PhotoAnalysisSummary = {
      photoCount: 3,
      repairLevel: "temirsiz",
      repairScore: 22,
      detectedFurniturePresent: false,
      confidence: 0.85,
      source: "pixel_heuristic",
      notesAz: [],
    };

    const matchedRes = calculateValuation(baseInput, BASE_BENCHMARK, matchingPhoto);
    const divergedRes = calculateValuation(baseInput, BASE_BENCHMARK, podmayakPhoto);

    expect(divergedRes.propertyOnlyAzn).toBeLessThan(matchedRes.propertyOnlyAzn);
    expect(divergedRes.confidenceScore).toBeLessThan(matchedRes.confidenceScore);
    expect(divergedRes.warnings.some((w) => w.includes("fərqlənir"))).toBe(true);
    assertWaterfallInvariants(divergedRes, false);
  });

  it("enforces positive minPriceAzn and ordering even under ultra-low synthetic benchmarks", () => {
    const ultraLowBenchmark: ResolvedBenchmark = {
      ...BASE_BENCHMARK,
      basePricePerSqmAzn: 30,
      landPricePerSotAzn: 500,
    };

    const res = calculateValuation(
      {
        cityOrRegion: "baki",
        district: "yasamal",
        propertyType: "kohne_tikili",
        buildingProject: "xrusov",
        areaSqm: 10,
        rooms: 1,
        floor: 1,
        totalFloors: 5,
        documentType: "senedsiz",
        repairLevel: "temirsiz",
        isFurnished: false,
      },
      ultraLowBenchmark,
      null,
    );

    expect(res.propertyOnlyAzn).toBeGreaterThanOrEqual(1000);
    expect(res.minPriceAzn).toBeGreaterThan(0);
    expect(res.minPriceAzn).toBeLessThan(res.estimatedPriceAzn);
    expect(res.maxPriceAzn).toBeGreaterThan(res.estimatedPriceAzn);
    assertWaterfallInvariants(res, false);
  });

  it("adjusts inflated 75 m² MTK/advertised area down to ~63.8 m² Çıxarış and discounts balconies", () => {
    const netDeedInput = {
      cityOrRegion: "baki",
      district: "yasamal",
      propertyType: "yeni_tikili" as const,
      areaSqm: 75,
      areaProfile: "cixaris_xalis" as const,
      rooms: 2,
      floor: 6,
      totalFloors: 16,
      documentType: "cixaris" as const,
      repairLevel: "orta" as const,
      isFurnished: false,
    };

    const mtkAdRes = calculateValuation(
      { ...netDeedInput, areaProfile: "mtk_muqavile" },
      BASE_BENCHMARK,
      null,
    );
    const explicitDeedBalconyRes = calculateValuation(
      {
        ...netDeedInput,
        areaProfile: "elan_umumi",
        deedAreaSqm: 64,
        balconyAreaSqm: 8,
      },
      BASE_BENCHMARK,
      null,
    );
    const pureDeedRes = calculateValuation(netDeedInput, BASE_BENCHMARK, null);

    expect(mtkAdRes.areaTransparency?.estimatedDeedAreaSqm).toBeCloseTo(63.8, 1);
    expect(mtkAdRes.areaTransparency?.effectiveAreaSqm).toBeLessThan(75);
    expect(mtkAdRes.propertyOnlyAzn).toBeLessThan(pureDeedRes.propertyOnlyAzn);
    expect(mtkAdRes.waterfall.some((s) => s.key === "area_transparency")).toBe(true);
    assertWaterfallInvariants(mtkAdRes, false);

    expect(explicitDeedBalconyRes.areaTransparency?.estimatedDeedAreaSqm).toBe(64);
    expect(explicitDeedBalconyRes.areaTransparency?.effectiveAreaSqm).toBeCloseTo(66.8, 1);
    expect(explicitDeedBalconyRes.propertyOnlyAzn).toBeLessThan(pureDeedRes.propertyOnlyAzn);
    assertWaterfallInvariants(explicitDeedBalconyRes, false);
  });

  it("blends live scraped comparables median into valuation while preserving exact waterfall invariants", () => {
    const baseInput: ValuationInput = {
      cityOrRegion: "baki",
      district: "yasamal",
      propertyType: "yeni_tikili",
      areaSqm: 80,
      rooms: 2,
      floor: 6,
      totalFloors: 16,
      documentType: "cixaris",
      repairLevel: "orta",
      isFurnished: false,
    };

    const withoutComp = calculateValuation(baseInput, BASE_BENCHMARK, null, null);
    const higherMarketComp = calculateValuation(baseInput, BASE_BENCHMARK, null, {
      count: 6,
      compCount: 6,
      minPricePerSqmAzn: 3100,
      minPricePerSqm: 3100,
      medianPricePerSqmAzn: 3500,
      medianPricePerSqm: 3500,
      avgPricePerSqmAzn: 3480,
      avgPricePerSqm: 3480,
      maxPricePerSqmAzn: 3900,
      maxPricePerSqm: 3900,
      askingDiffPct: null,
      percentileRank: null,
      percentilePosition: null,
      verdict: "bazar_qiymeti",
      verdictLabelAz: "Bazar qiyməti daxilində",
      askingVerdict: "Bazar qiyməti daxilində",
      widenedSearch: false,
      usedNeighborFallback: false,
      items: [],
      districtBenchmarks: [],
    });

    expect(higherMarketComp.propertyOnlyAzn).toBeGreaterThan(withoutComp.propertyOnlyAzn);
    expect(higherMarketComp.waterfall.some((s) => s.key === "market_comparables")).toBe(true);
    assertWaterfallInvariants(higherMarketComp, false);
  });

  it("normalizes comparable repairLevel & documentType before blending so pod-mayak ads do not double-discount", () => {
    const targetInput: ValuationInput = {
      cityOrRegion: "baki",
      district: "yasamal",
      propertyType: "yeni_tikili",
      areaSqm: 80,
      rooms: 2,
      floor: 6,
      totalFloors: 16,
      documentType: "cixaris",
      repairLevel: "orta",
      isFurnished: false,
    };

    const podmayakItems = [1, 2, 3, 4].map((i) => ({
      id: `pm-${i}`,
      titleAz: `Pod mayak ${i}`,
      cityNameAz: "Bakı",
      districtNameAz: "Yasamal",
      microDistrictNameAz: null,
      propertyType: "yeni_tikili" as const,
      areaSqm: 80,
      rooms: 2,
      repairLevel: "temirsiz" as const,
      documentType: "cixaris" as const,
      priceAzn: 198_400, // 2,480 AZN/m² pod-mayak -> 2480 / 0.84 = ~2,952 AZN/m² orta equivalent!
      pricePerSqmAzn: 2480,
      sourcePortal: "kub.az",
      sourceUrl: null,
      similarityScore: 88,
    }));

    const summary = {
      count: 4,
      compCount: 4,
      minPricePerSqmAzn: 2480,
      minPricePerSqm: 2480,
      medianPricePerSqmAzn: 2480,
      medianPricePerSqm: 2480,
      avgPricePerSqmAzn: 2480,
      avgPricePerSqm: 2480,
      maxPricePerSqmAzn: 2480,
      maxPricePerSqm: 2480,
      askingDiffPct: null,
      percentileRank: null,
      percentilePosition: null,
      verdict: "bazar_qiymeti" as const,
      verdictLabelAz: "Bazar qiyməti daxilində",
      askingVerdict: "Bazar qiyməti daxilində",
      items: podmayakItems,
      districtBenchmarks: [],
    };

    const baseline = calculateValuation(targetInput, BASE_BENCHMARK, null, null);
    const blended = calculateValuation(targetInput, BASE_BENCHMARK, null, summary);

    // Since 2480 / 0.84 = 2952 (with 0.95 neg = ~2805 vs 2950 base), normalized blending avoids dragging orta value down sharply
    expect(Math.abs(blended.propertyOnlyAzn - baseline.propertyOnlyAzn)).toBeLessThan(6_000);
    assertWaterfallInvariants(blended, false);
  });
});
