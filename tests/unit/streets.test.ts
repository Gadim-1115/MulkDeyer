import { describe, expect, it } from "vitest";
import { calculateValuation, type ResolvedBenchmark } from "@/lib/valuation/engine";
import { extractStreetTokens, resolveStreetProfile } from "@/lib/valuation/streets";
import type { ValuationInput } from "@/types/valuation";

const YASAMAL_BENCHMARK: ResolvedBenchmark = {
  citySlug: "baki",
  cityNameAz: "Bakı",
  districtSlug: "yasamal",
  districtNameAz: "Yasamal",
  microDistrictSlug: null,
  microDistrictNameAz: null,
  basePricePerSqmAzn: 2750,
  landPricePerSotAzn: 70000,
  rentalYieldAnnualPct: 5.6,
  annualTrendPct: 7.8,
  minSpreadPct: 7,
  maxSpreadPct: 12,
  resolvedLevel: "district",
  resolvedLabelAz: "Bakı, Yasamal rayonu",
};

describe("Baku street & residential complex corridor precision", () => {
  it("resolves same-district streets & complexes cleanly and extracts URL match tokens", () => {
    const cavid = resolveStreetProfile("Hüseyn Cavid prospekti 15", "yasamal");
    expect(cavid).not.toBeNull();
    expect(cavid?.slug).toBe("huseyn-cavid-elmler");
    expect(cavid?.microDistrictSlug).toBe("elmler-akademiyasi");
    expect(cavid?.priceMultiplier).toBeGreaterThan(1.0);

    const esed = resolveStreetProfile("Əsəd Əhmədov küçəsi, Yeni Yasamal", "yasamal");
    expect(esed).not.toBeNull();
    expect(esed?.slug).toBe("esed-ehmedov-yeni-yasamal");
    expect(esed?.microDistrictSlug).toBe("yeni-yasamal");
    expect(esed?.priceMultiplier).toBeLessThan(1.0);

    const agSeher = resolveStreetProfile("Ağ Şəhər, Mərkəzi Bulvar küç.", "xetai");
    expect(agSeher?.microDistrictSlug).toBe("ag-seher");
    expect(agSeher?.priceMultiplier).toBeGreaterThan(1.0);

    const gencePr = resolveStreetProfile("Gəncə prospekti", "xetai");
    expect(gencePr?.microDistrictSlug).toBe("hezi-aslanov");
    expect(gencePr?.priceMultiplier).toBeLessThan(1.0);

    const tokens = extractStreetTokens("Hüseyn Cavid prospekti", cavid);
    expect(tokens).toContain("cavid");
    expect(tokens).toContain("huseyn");
  });

  it("prices prestigious street corridor significantly higher than peripheral street in the same district", () => {
    const baseInput: ValuationInput = {
      cityOrRegion: "baki",
      district: "yasamal",
      propertyType: "yeni_tikili",
      areaSqm: 75,
      rooms: 2,
      floor: 6,
      totalFloors: 16,
      documentType: "cixaris",
      repairLevel: "yaxsi",
      isFurnished: false,
    };

    const onCavid = calculateValuation(
      { ...baseInput, streetAddress: "Hüseyn Cavid prospekti" },
      YASAMAL_BENCHMARK,
      null,
    );
    const onEsed = calculateValuation(
      { ...baseInput, streetAddress: "Əsəd Əhmədov küçəsi" },
      YASAMAL_BENCHMARK,
      null,
    );

    expect(onCavid.waterfall.some((s) => s.key === "street_corridor")).toBe(true);
    expect(onEsed.waterfall.some((s) => s.key === "street_corridor")).toBe(true);
    expect(onCavid.propertyOnlyAzn).toBeGreaterThan(onEsed.propertyOnlyAzn + 15_000);
  });
});
