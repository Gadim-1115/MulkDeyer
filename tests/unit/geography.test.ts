import { describe, expect, it } from "vitest";
import {
  BAKU_DISTRICTS,
  BAKU_MICRO_DISTRICTS,
  NEIGHBORING_DISTRICTS,
  REGION_CITIES,
  ValuationValidationError,
  getCityOrRegionOptions,
  getDistrictOptions,
  getMicroDistrictOptions,
  normalizeAzText,
  normalizeLocationPlaceholder,
  resolveBaselineFromGeography,
  resolveLocationFromText,
  validateAndNormalizeLocation,
} from "@/lib/valuation/geography";

describe("Azerbaijan geography & baseline resolution", () => {
  it("contains exact counts: 12 Baku districts, 32 micro-districts, 15 regional cities", () => {
    expect(BAKU_DISTRICTS).toHaveLength(12);
    expect(BAKU_MICRO_DISTRICTS).toHaveLength(32);
    expect(REGION_CITIES).toHaveLength(15);
    expect(Object.keys(NEIGHBORING_DISTRICTS)).toHaveLength(12);
    expect(getCityOrRegionOptions()).toHaveLength(16);
    expect(getDistrictOptions("baki")).toHaveLength(12);
    expect(getDistrictOptions("gence")).toHaveLength(0);
  });

  it("matches calibrated Azerbaijan AZN/m² and AZN/sot rates and handles Ağ Şəhər + Masazır", () => {
    const sebail = BAKU_DISTRICTS.find((d) => d.slug === "sebail");
    expect(sebail?.yeniTikiliSqm).toBe(3450);
    expect(sebail?.kohneTikiliSqm).toBe(3150);
    expect(sebail?.landPerSotAzn).toBe(105000);
    expect(sebail?.tier).toBe("Prime Center");

    const nerimanov = BAKU_DISTRICTS.find((d) => d.slug === "nerimanov");
    expect(nerimanov?.tier).toBe("Prime Center");
    expect(nerimanov?.yeniTikiliSqm).toBe(3100);

    const nesimi = BAKU_DISTRICTS.find((d) => d.slug === "nesimi");
    expect(nesimi?.tier).toBe("Prime Center");
    expect(nesimi?.yeniTikiliSqm).toBe(3080);

    const yasamal = BAKU_DISTRICTS.find((d) => d.slug === "yasamal");
    expect(yasamal?.tier).toBe("Inner Urban");
    expect(yasamal?.yeniTikiliSqm).toBe(2750);

    const agSeher = BAKU_MICRO_DISTRICTS.find((m) => m.slug === "ag-seher");
    expect(agSeher?.yeniTikiliSqm).toBe(4000);
    expect(agSeher?.kohneTikiliSqm).toBeNull();

    const masazir = BAKU_MICRO_DISTRICTS.find((m) => m.slug === "masazir");
    expect(masazir?.yeniTikiliSqm).toBe(1380);
    expect(masazir?.parentCitySlug).toBe("xirdalan-abseron");
    expect(masazir?.parentDistrictSlug).toBeNull();

    const berde = REGION_CITIES.find((r) => r.slug === "berde");
    expect(berde?.yeniTikiliSqm).toBe(830);

    // Masazır appears in both Xırdalan/Abşeron and Bakı alias list
    expect(
      getMicroDistrictOptions("xirdalan-abseron").some((m) => m.slug === "masazir"),
    ).toBe(true);
    expect(getMicroDistrictOptions("baki").some((m) => m.slug === "masazir")).toBe(true);
  });

  it("resolves baselines with Ağ Şəhər kohne_tikili fallback and rejects unknown locations", () => {
    const agNew = resolveBaselineFromGeography({
      cityOrRegion: "baki",
      district: "xetai",
      microDistrict: "ag-seher",
      propertyType: "yeni_tikili",
    });
    expect(agNew.basePricePerSqmAzn).toBe(4000);
    expect(agNew.warningAz).toBeUndefined();

    const agOldFallback = resolveBaselineFromGeography({
      cityOrRegion: "baki",
      district: "xetai",
      microDistrict: "ag-seher",
      propertyType: "kohne_tikili",
    });
    expect(agOldFallback.basePricePerSqmAzn).toBe(2450);
    expect(agOldFallback.resolvedLevel).toBe("district");
    expect(agOldFallback.warningAz).toContain("Xətai");

    const masazirRes = resolveBaselineFromGeography({
      cityOrRegion: "xirdalan-abseron",
      microDistrict: "masazir",
      propertyType: "yeni_tikili",
    });
    expect(masazirRes.basePricePerSqmAzn).toBe(1380);

    expect(() =>
      resolveBaselineFromGeography({
        cityOrRegion: "bilinmeyen-seher",
        propertyType: "yeni_tikili",
      }),
    ).toThrow("Seçilmiş şəhər və ya rayon bazada tapılmadı");
  });

  it("handles Azerbaijani diacritics (İ/ı/ə/ö/ü/ğ/ş/ç) and transliterations accurately", () => {
    expect(normalizeAzText("İsmayıllı")).toBe("ismayilli");
    expect(normalizeAzText("Əhmədli")).toBe("ehmedli");
    expect(normalizeAzText("Ağ Şəhər")).toBe("ag seher");

    expect(resolveLocationFromText("İsmayıllı rayonu").citySlug).toBe("ismayilli");
    expect(resolveLocationFromText("Ismayilli").citySlug).toBe("ismayilli");
    expect(resolveLocationFromText("Xətai, Ağ Şəhər").microDistrictSlug).toBe("ag-seher");
    expect(resolveLocationFromText("Baku White City").microDistrictSlug).toBe("ag-seher");
    expect(resolveLocationFromText("Yeni Yasamal mənzil").microDistrictSlug).toBe("yeni-yasamal");
    expect(resolveLocationFromText("Masazir Qurtulus 93").microDistrictSlug).toBe("masazir");
    expect(resolveLocationFromText("Nakhchivan").citySlug).toBe("naxcivan");
    expect(resolveLocationFromText("28 may metro").microDistrictSlug).toBe("28-may");
    expect(resolveLocationFromText("28 May").microDistrictSlug).toBe("28-may");
    expect(resolveLocationFromText("20 Yanvar").microDistrictSlug).toBe("20-yanvar");
    expect(resolveLocationFromText("Bakıxanov (Razin)").microDistrictSlug).toBe("bakixanov");
  });

  it("disambiguates Baku districts vs metro/street micro-districts without filler-stripping collisions", () => {
    const nerimanovBare = resolveLocationFromText("Nərimanov");
    expect(nerimanovBare).toMatchObject({
      citySlug: "baki",
      districtSlug: "nerimanov",
      microDistrictSlug: null,
      matchedBy: "district",
    });

    const nerimanovRayon = resolveLocationFromText("Nərimanov rayonu");
    expect(nerimanovRayon).toMatchObject({
      citySlug: "baki",
      districtSlug: "nerimanov",
      microDistrictSlug: null,
      matchedBy: "district",
    });

    expect(resolveLocationFromText("Nəriman Nərimanov m.")).toMatchObject({
      districtSlug: "nerimanov",
      microDistrictSlug: "neriman-nerimanov",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Nərimanov metrosu")).toMatchObject({
      districtSlug: "nerimanov",
      microDistrictSlug: "neriman-nerimanov",
      matchedBy: "micro_district",
    });

    const nizamiBare = resolveLocationFromText("Nizami");
    expect(nizamiBare).toMatchObject({
      citySlug: "baki",
      districtSlug: "nizami",
      microDistrictSlug: null,
      matchedBy: "district",
    });

    const nizamiRayon = resolveLocationFromText("Nizami rayonu");
    expect(nizamiRayon).toMatchObject({
      citySlug: "baki",
      districtSlug: "nizami",
      microDistrictSlug: null,
      matchedBy: "district",
    });

    expect(resolveLocationFromText("Nizami metrosu")).toMatchObject({
      districtSlug: "nesimi",
      microDistrictSlug: "nizami-m",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Nizami m.")).toMatchObject({
      districtSlug: "nesimi",
      microDistrictSlug: "nizami-m",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Nizami küçəsi")).toMatchObject({
      districtSlug: "sebail",
      microDistrictSlug: "sahil-torqovi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Nizami küç.")).toMatchObject({
      districtSlug: "sebail",
      microDistrictSlug: "sahil-torqovi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Torqovı")).toMatchObject({
      districtSlug: "sebail",
      microDistrictSlug: "sahil-torqovi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Xətai")).toMatchObject({
      districtSlug: "xetai",
      microDistrictSlug: null,
      matchedBy: "district",
    });

    expect(resolveLocationFromText("Xətai metrosu")).toMatchObject({
      districtSlug: "xetai",
      microDistrictSlug: "xetai-m",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Sahil qəsəbəsi")).toMatchObject({
      districtSlug: "qaradag",
      microDistrictSlug: "lokbatan",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Sahil metrosu")).toMatchObject({
      districtSlug: "sebail",
      microDistrictSlug: "sahil-torqovi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Yeni Yasamal")).toMatchObject({
      districtSlug: "yasamal",
      microDistrictSlug: "yeni-yasamal",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("Yasamal")).toMatchObject({
      districtSlug: "yasamal",
      microDistrictSlug: null,
      matchedBy: "district",
    });
  });

  it("resolves hyphenated Azerbaijani ordinal micro-districts and rejects empty/unknown text", () => {
    expect(resolveLocationFromText("7-ci mkr")).toMatchObject({
      districtSlug: "bineqedi",
      microDistrictSlug: "azadliq-7-8-mkr",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("8-ci mkr")).toMatchObject({
      districtSlug: "bineqedi",
      microDistrictSlug: "azadliq-7-8-mkr",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("3-cü mkr")).toMatchObject({
      districtSlug: "nesimi",
      microDistrictSlug: "memar-ecemi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("4-cü mkr")).toMatchObject({
      districtSlug: "nesimi",
      microDistrictSlug: "memar-ecemi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("5-ci mkr")).toMatchObject({
      districtSlug: "nesimi",
      microDistrictSlug: "memar-ecemi",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("20-ci sahə")).toMatchObject({
      districtSlug: "sebail",
      microDistrictSlug: "bayil",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("8-ci km")).toMatchObject({
      districtSlug: "nizami",
      microDistrictSlug: "neftciler",
      matchedBy: "micro_district",
    });

    expect(resolveLocationFromText("")).toMatchObject({
      citySlug: null,
      districtSlug: null,
      microDistrictSlug: null,
      matchedBy: null,
      confidence: 0,
    });

    expect(resolveLocationFromText("unknown-place-xyz")).toMatchObject({
      citySlug: null,
      districtSlug: null,
      microDistrictSlug: null,
      matchedBy: null,
      confidence: 0,
    });
  });

  it("preserves ordinal normalization and handles pathological digit+space inputs in linear time (ReDoS guard)", () => {
    expect(normalizeAzText("7-ci mkr")).toBe("7 mkr");
    expect(normalizeAzText("7ci mkr")).toBe("7 mkr");
    expect(normalizeAzText("7 ci mkr")).toBe("7 mkr");
    expect(normalizeAzText("3-cü mkr")).toBe("3 mkr");
    expect(normalizeAzText("9-cu mkr")).toBe("9 mkr");
    expect(normalizeAzText("20-ci sahə")).toBe("20 sahe");
    expect(normalizeAzText("8-ci km")).toBe("8 km");
    expect(normalizeAzText("28 May")).toBe("28 may");
    expect(normalizeAzText("20 Yanvar")).toBe("20 yanvar");

    const normInput = "1".repeat(50_000) + " ".repeat(50_000) + "x";
    const normStart = performance.now();
    const normResult = normalizeAzText(normInput);
    const normElapsedMs = performance.now() - normStart;

    expect(normResult).toBe("1".repeat(50_000) + " x");
    expect(normElapsedMs).toBeLessThan(100);

    const resolveInput = "1".repeat(20_000) + " ".repeat(20_000) + "x";
    const resolveStart = performance.now();
    const resolveResult = resolveLocationFromText(resolveInput);
    const resolveElapsedMs = performance.now() - resolveStart;

    expect(resolveResult).toMatchObject({
      citySlug: null,
      districtSlug: null,
      microDistrictSlug: null,
      matchedBy: null,
      confidence: 0,
    });
    expect(resolveElapsedMs).toBeLessThan(100);
  });

  it("enforces full symmetry, no self-loops, and no duplicates in NEIGHBORING_DISTRICTS", () => {
    const districts = Object.keys(NEIGHBORING_DISTRICTS) as Array<
      keyof typeof NEIGHBORING_DISTRICTS
    >;
    expect(NEIGHBORING_DISTRICTS.sabuncu).toContain("xetai");
    expect(NEIGHBORING_DISTRICTS.xetai).toContain("sabuncu");

    for (const d of districts) {
      const neighbors = NEIGHBORING_DISTRICTS[d];
      expect(neighbors).not.toContain(d);
      expect(new Set(neighbors).size).toBe(neighbors.length);

      for (const n of neighbors) {
        expect(NEIGHBORING_DISTRICTS[n]).toContain(d);
      }
    }
  });

  it("validates location hierarchy and normalizes placeholder micro-districts", () => {
    expect(normalizeLocationPlaceholder("Digər / Qeyd olunmayıb")).toBeUndefined();
    expect(normalizeLocationPlaceholder("  ")).toBeUndefined();
    expect(normalizeLocationPlaceholder("Ağ Şəhər")).toBe("Ağ Şəhər");

    expect(
      validateAndNormalizeLocation({
        cityOrRegion: "Bakı",
        district: "Xətai",
        microDistrict: "Ağ Şəhər",
      }),
    ).toEqual({
      cityOrRegion: "baki",
      district: "xetai",
      microDistrict: "ag-seher",
    });

    expect(
      validateAndNormalizeLocation({
        cityOrRegion: "baki",
        microDistrict: "masazir",
      }),
    ).toEqual({
      cityOrRegion: "baki",
      district: undefined,
      microDistrict: "masazir",
    });

    expect(
      validateAndNormalizeLocation({
        cityOrRegion: "Bakı",
        district: "Abşeron ətrafı",
        microDistrict: "Masazır",
      }),
    ).toEqual({
      cityOrRegion: "baki",
      district: undefined,
      microDistrict: "masazir",
    });

    expect(
      validateAndNormalizeLocation({
        cityOrRegion: "Bakı",
        district: "abseron etrafi",
      }),
    ).toEqual({
      cityOrRegion: "baki",
      district: undefined,
      microDistrict: undefined,
    });

    expect(() =>
      validateAndNormalizeLocation({
        cityOrRegion: "Bakı",
        district: "Abşeron ətrafı",
        microDistrict: "ag-seher",
      }),
    ).toThrow(ValuationValidationError);

    expect(() =>
      validateAndNormalizeLocation({
        cityOrRegion: "baki",
        district: "sebail",
        microDistrict: "ag-seher",
      }),
    ).toThrow(ValuationValidationError);

    expect(() =>
      validateAndNormalizeLocation({
        cityOrRegion: "gence",
        district: "yasamal",
      }),
    ).toThrow(ValuationValidationError);
  });
});
