import { expect, test } from "@playwright/test";
import {
  AZERBAIJAN_REGIONS,
  BAKU_DISTRICTS,
  KOHNE_TIKILI_SUBTYPES,
  buildStandardManualInput,
} from "./fixtures/test-data";
import { loginViaUi, registerFreshUserApi } from "./helpers/auth";
import {
  assertWaterfallInvariants,
  unwrapValuationResult,
} from "./helpers/assertions";
import { selectOptionResilient, wizardLocators } from "./helpers/locators";
import {
  fillManualValuationForm,
  submitManualValuationApi,
  submitManualValuationInWizard,
} from "./helpers/manual-wizard";

test.describe("F3: Azerbaijan Geography, Benchmarks & Seed Data @tier1 @F3", () => {
  test("T1-F3-01: All 12 Baku districts cascade in UI", async ({ page }) => {
    await page.goto("/qiymetlendirme/manual");
    await selectOptionResilient(wizardLocators.cityOrRegion(page), "Bakı");

    const districtSelect = wizardLocators.district(page);
    await expect(districtSelect).toBeVisible();
    const districtTexts = await districtSelect
      .locator("option")
      .allTextContents();
    const joinedDistricts = districtTexts.join(" | ");

    for (const d of BAKU_DISTRICTS) {
      expect(joinedDistricts).toContain(d);
    }

    await selectOptionResilient(districtSelect, "Xətai");
    const microSelect = wizardLocators.microDistrict(page);
    const xetaiOptions = (await microSelect.locator("option").allTextContents()).join(" | ");
    expect(xetaiOptions).toMatch(/Ağ Şəhər/i);
    expect(xetaiOptions).toMatch(/Əhmədli/i);

    await selectOptionResilient(districtSelect, "Səbail");
    const sebailOptions = (await microSelect.locator("option").allTextContents()).join(" | ");
    expect(sebailOptions).toMatch(/İçərişəhər|Badamdar|Bayıl/i);
  });

  test("T1-F3-02: Ağ Şəhər micro-district override within Xətai", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const ahmedliRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Xətai",
          microDistrict: "Əhmədli m.",
          areaSqm: 100,
          rooms: 3,
          propertyType: "yeni_tikili",
          repairLevel: "orta",
          documentType: "cixaris",
        }),
      );
      expect(ahmedliRes.response.status()).toBeLessThan(300);
      const ahmedli = unwrapValuationResult(ahmedliRes.body);

      const agSeherRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Xətai",
          microDistrict: "Ağ Şəhər (White City)",
          areaSqm: 100,
          rooms: 3,
          propertyType: "yeni_tikili",
          repairLevel: "orta",
          documentType: "cixaris",
        }),
      );
      expect(agSeherRes.response.status()).toBeLessThan(300);
      const agSeher = unwrapValuationResult(agSeherRes.body);

      expect(agSeher.estimatedPriceAzn).toBeGreaterThanOrEqual(
        ahmedli.estimatedPriceAzn * 1.45,
      );
      expect(agSeher.districtAvgPerSqmAzn).toBeGreaterThan(
        ahmedli.districtAvgPerSqmAzn * 1.45,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F3-03: 15 regional cities selectable & priced accurately", async ({
    page,
    request,
    baseURL,
  }) => {
    await page.goto("/qiymetlendirme/manual");
    const cityOptions = (
      await wizardLocators.cityOrRegion(page).locator("option").allTextContents()
    ).join(" | ");
    for (const region of AZERBAIJAN_REGIONS) {
      expect(cityOptions).toContain(region);
    }

    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const results: Record<string, number> = {};
      for (const city of ["Sumqayıt", "Gəncə", "Qəbələ", "Lənkəran", "Bərdə"]) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            cityOrRegion: city,
            district: undefined,
            areaSqm: 80,
            rooms: 2,
            propertyType: "yeni_tikili",
            repairLevel: "orta",
            documentType: "cixaris",
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        results[city] = unwrapValuationResult(res.body).estimatedPriceAzn;
      }

      expect(results["Sumqayıt"]).toBeGreaterThan(results["Gəncə"]);
      expect(results["Gəncə"]).toBeGreaterThan(results["Bərdə"]);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F3-04: Seeded comparables (120+ DB inventory) matched on valuation", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const yasamalRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Yasamal",
          areaSqm: 90,
          rooms: 3,
          propertyType: "yeni_tikili",
        }),
      );
      expect(yasamalRes.response.status()).toBeLessThan(300);
      const yasamal = unwrapValuationResult(yasamalRes.body);
      expect(yasamal.comparablesSummary).not.toBeNull();
      expect(yasamal.comparablesSummary!.compCount).toBeGreaterThanOrEqual(3);
      expect(yasamal.comparablesSummary!.medianPricePerSqm).toBeGreaterThan(0);

      const sumqayitRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Sumqayıt",
          district: undefined,
          areaSqm: 65,
          rooms: 2,
          propertyType: "yeni_tikili",
        }),
      );
      expect(sumqayitRes.response.status()).toBeLessThan(300);
      const sumqayit = unwrapValuationResult(sumqayitRes.body);
      expect(sumqayit.comparablesSummary).not.toBeNull();
      expect(sumqayit.comparablesSummary!.compCount).toBeGreaterThanOrEqual(3);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F3-05: Baku district tier price gradient invariant", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const tiers = ["Səbail", "Nərimanov", "Binəqədi", "Qaradağ", "Pirallahı"];
      const prices: number[] = [];

      for (const district of tiers) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            cityOrRegion: "Bakı",
            district,
            areaSqm: 85,
            rooms: 2,
            propertyType: "yeni_tikili",
            repairLevel: "orta",
            documentType: "cixaris",
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        prices.push(unwrapValuationResult(res.body).estimatedPriceAzn);
      }

      for (let i = 0; i < prices.length - 1; i++) {
        expect(
          prices[i],
          `Expected ${tiers[i]} (${prices[i]}) > ${tiers[i + 1]} (${prices[i + 1]})`,
        ).toBeGreaterThan(prices[i + 1]);
      }
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F4: Core AZN Valuation Engine @tier1 @F4", () => {
  test("T1-F4-01: Yeni tikili vs Köhnə tikili project subtypes", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user1 = await registerFreshUserApi(request, resolvedBase);
    const user2 = await registerFreshUserApi(request, resolvedBase);
    try {
      const prices: Record<string, number> = {};
      for (let idx = 0; idx < KOHNE_TIKILI_SUBTYPES.length; idx++) {
        const subtype = KOHNE_TIKILI_SUBTYPES[idx];
        const ctx = idx < 4 ? user1.context : user2.context;
        const res = await submitManualValuationApi(
          ctx,
          buildStandardManualInput({
            cityOrRegion: "Bakı",
            district: "Yasamal",
            propertyType: "kohne_tikili",
            buildingProject: subtype.value,
            areaSqm: 75,
            rooms: 3,
            floor: 3,
            totalFloors: 5,
            hasElevator: false,
            repairLevel: "orta",
            documentType: "cixaris",
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        prices[subtype.value] = unwrapValuationResult(res.body).estimatedPriceAzn;
      }

      expect(prices.stalinka).toBeGreaterThan(prices.minsk);
      expect(prices.minsk).toBeGreaterThan(prices.leninqrad);
      expect(prices.leninqrad).toBeGreaterThanOrEqual(prices.kiyev);
      expect(prices.kiyev).toBeGreaterThan(prices.eksperimental);
      expect(prices.eksperimental).toBeGreaterThan(prices.xrusov);
      expect(prices.stalinka / prices.xrusov).toBeGreaterThan(1.25);
    } finally {
      await user1.context.dispose();
      await user2.context.dispose();
    }
  });

  test("T1-F4-02: Həyət evi & Bağ evi structure + land (sot) formula", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const heyetRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Xəzər",
          microDistrict: "Mərdəkan",
          propertyType: "heyet_evi",
          areaSqm: 180,
          landSot: 6,
          rooms: 4,
          floor: undefined,
          totalFloors: undefined,
        }),
      );
      expect(heyetRes.response.status()).toBeLessThan(300);
      const heyet = unwrapValuationResult(heyetRes.body);

      const bagRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Xəzər",
          microDistrict: "Mərdəkan",
          propertyType: "bag_evi",
          areaSqm: 180,
          landSot: 6,
          rooms: 4,
          floor: undefined,
          totalFloors: undefined,
        }),
      );
      expect(bagRes.response.status()).toBeLessThan(300);
      const bag = unwrapValuationResult(bagRes.body);

      expect(bag.estimatedPriceAzn).toBeGreaterThanOrEqual(heyet.estimatedPriceAzn);
      assertWaterfallInvariants(heyet);
      assertWaterfallInvariants(bag);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F4-03: Ofis / Kommersiya street frontage vs zirzəmi", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const firstFloor = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Nəsimi",
              propertyType: "ofis_kommersiya",
              areaSqm: 100,
              rooms: 3,
              floor: 1,
              totalFloors: 12,
            }),
          )
        ).body,
      );

      const midFloor = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Nəsimi",
              propertyType: "ofis_kommersiya",
              areaSqm: 100,
              rooms: 3,
              floor: 4,
              totalFloors: 12,
            }),
          )
        ).body,
      );

      const basement = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Nəsimi",
              propertyType: "ofis_kommersiya",
              areaSqm: 100,
              rooms: 3,
              floor: -1,
              totalFloors: 12,
            }),
          )
        ).body,
      );

      expect(firstFloor.estimatedPriceAzn).toBeGreaterThanOrEqual(
        midFloor.estimatedPriceAzn * 1.12,
      );
      expect(midFloor.estimatedPriceAzn).toBeGreaterThan(
        basement.estimatedPriceAzn * 1.18,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F4-04: Legal document (Sənəd) multipliers", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const docs = ["cixaris", "muqavile", "belediyye", "senedsiz"] as const;
      const results = [];

      for (const doc of docs) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            cityOrRegion: "Bakı",
            district: "Nərimanov",
            propertyType: "yeni_tikili",
            areaSqm: 90,
            rooms: 3,
            documentType: doc,
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        results.push(unwrapValuationResult(res.body));
      }

      expect(results[0].estimatedPriceAzn).toBeGreaterThan(
        results[1].estimatedPriceAzn,
      );
      expect(results[1].estimatedPriceAzn).toBeGreaterThan(
        results[2].estimatedPriceAzn,
      );
      expect(results[2].estimatedPriceAzn).toBeGreaterThan(
        results[3].estimatedPriceAzn,
      );

      const docStep = results[3].waterfall.find((s) =>
        /sənəd/i.test(s.label ?? s.labelAz ?? s.name ?? ""),
      );
      expect(docStep).toBeDefined();
      expect(
        docStep!.deltaAzn ?? docStep!.amountAzn ?? docStep!.valueAzn ?? 0,
      ).toBeLessThan(0);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F4-05: Waterfall sum, range & confidence invariants", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const apiRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Nərimanov",
          areaSqm: 100,
          rooms: 3,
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
        }),
      );
      expect(apiRes.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(apiRes.body);
      assertWaterfallInvariants(dto);

      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");
      await fillManualValuationForm(
        page,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Nərimanov",
          areaSqm: 100,
          rooms: 3,
        }),
      );
      await submitManualValuationInWizard(page);

      await expect(
        page.getByText(/qiymət formalaşması/i).first(),
      ).toBeVisible();
      await expect(
        page.getByText(/etibarlılıq|qiymətləndirmə dəqiqliyi/i).first(),
      ).toBeVisible();
    } finally {
      await user.context.dispose();
    }
  });
});
