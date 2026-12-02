import { expect, test } from "@playwright/test";
import { buildStandardManualInput } from "./fixtures/test-data";
import { registerFreshUserApi } from "./helpers/auth";
import { unwrapValuationResult } from "./helpers/assertions";
import { selectOptionResilient, wizardLocators } from "./helpers/locators";
import { submitManualValuationApi } from "./helpers/manual-wizard";

test.describe("F3: Azerbaijan Geography Boundary Cases @tier2 @F3", () => {
  test("T2-F3-01: Masazır & Xırdalan suburban boundary pricing", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const xirdalanRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Xırdalan / Abşeron",
          district: undefined,
          microDistrict: undefined,
          areaSqm: 80,
          rooms: 2,
          propertyType: "yeni_tikili",
          repairLevel: "orta",
          documentType: "cixaris",
        }),
      );
      expect(xirdalanRes.response.status()).toBeLessThan(300);
      const xirdalan = unwrapValuationResult(xirdalanRes.body);
      expect(xirdalan.pricePerSqmAzn).toBeLessThan(1800);
      expect(xirdalan.pricePerSqmAzn).toBeGreaterThanOrEqual(850);

      const masazirRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Xırdalan / Abşeron",
          district: undefined,
          microDistrict: "Masazır",
          areaSqm: 80,
          rooms: 2,
          propertyType: "yeni_tikili",
          repairLevel: "orta",
          documentType: "cixaris",
        }),
      );
      if (masazirRes.response.status() < 300) {
        const masazir = unwrapValuationResult(masazirRes.body);
        expect(masazir.pricePerSqmAzn).toBeLessThan(1800);
        expect(masazir.pricePerSqmAzn).toBeGreaterThanOrEqual(850);
      } else {
        expect(masazirRes.response.status()).toBe(400);
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F3-02: Optional microDistrict omitted / Digər fallback", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Nizami",
          microDistrict: undefined,
          areaSqm: 85,
          rooms: 3,
          propertyType: "yeni_tikili",
          repairLevel: "orta",
          documentType: "cixaris",
        }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);
      expect(dto.districtAvgPerSqmAzn).toBeGreaterThanOrEqual(2000);
      expect(dto.districtAvgPerSqmAzn).toBeLessThanOrEqual(3500);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F3-03: Unknown city or mismatched Baku district rejection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const badCity = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Baku_Invalid",
          district: "Yasamal",
        }),
      );
      expect(badCity.response.status()).toBe(400);
      expect(JSON.stringify(badCity.body)).toMatch(/[əöüğşçı]|xəta|tapılmadı/i);

      const mismatchDistrict = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Gəncə",
        }),
      );
      expect(mismatchDistrict.response.status()).toBe(400);
      expect(JSON.stringify(mismatchDistrict.body)).toMatch(
        /[əöüğşçı]|rayon|tapılmadı/i,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F3-04: Cross-district micro-district mismatch (Səbail + Ağ Şəhər)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const cleanSebail = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Səbail",
              microDistrict: undefined,
              areaSqm: 100,
            }),
          )
        ).body,
      );

      const xetaiAgSeher = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Xətai",
              microDistrict: "Ağ Şəhər (White City)",
              areaSqm: 100,
            }),
          )
        ).body,
      );

      const mismatched = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          microDistrict: "Ağ Şəhər (White City)",
          areaSqm: 100,
        }),
      );

      if (mismatched.response.status() === 400) {
        expect(mismatched.response.status()).toBe(400);
      } else {
        expect(mismatched.response.status()).toBeLessThan(300);
        const dto = unwrapValuationResult(mismatched.body);
        expect(dto.districtAvgPerSqmAzn).toBe(cleanSebail.districtAvgPerSqmAzn);
        expect(dto.districtAvgPerSqmAzn).not.toBe(
          xetaiAgSeher.districtAvgPerSqmAzn,
        );
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F3-05: Azerbaijani diacritics rendering & selection resilience", async ({
    page,
    request,
    baseURL,
  }) => {
    await page.goto("/qiymetlendirme/manual");
    const cityControl = wizardLocators.cityOrRegion(page);
    const cityOptions = (
      await cityControl.locator("option").allTextContents()
    ).join(" | ");
    expect(cityOptions).toContain("Bakı");
    expect(cityOptions).toContain("Qəbələ");
    expect(cityOptions).toContain("Şəki");
    expect(cityOptions).not.toContain("?");
    expect(cityOptions).not.toContain("\uFFFD");

    await selectOptionResilient(cityControl, "Bakı");
    const districtControl = wizardLocators.district(page);
    await selectOptionResilient(districtControl, /Nərimanov/i);
    const selectedDistrictText = await districtControl
      .locator("option:checked")
      .textContent();
    expect(selectedDistrictText).toContain("Nərimanov");

    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const qebeleRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Qəbələ",
          district: undefined,
          areaSqm: 90,
          rooms: 3,
        }),
      );
      expect(qebeleRes.response.status()).toBeLessThan(300);
      const raw = JSON.stringify(qebeleRes.body);
      expect(raw).not.toContain("\uFFFD");
      expect(raw).toMatch(/[əöüğşçı]/i);
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F4: Core AZN Valuation Engine Boundary Cases @tier2 @F4", () => {
  test("T2-F4-01: Land sot diminishing returns (4, 6, 15, 30 sot)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const vals: Record<number, number> = {};
      for (const landSot of [4, 6, 15, 30]) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            cityOrRegion: "Bakı",
            district: "Sabunçu",
            propertyType: "heyet_evi",
            areaSqm: 200,
            landSot,
            rooms: 5,
            floor: undefined,
            totalFloors: undefined,
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        vals[landSot] = unwrapValuationResult(res.body).estimatedPriceAzn;
      }

      const slope4to6 = (vals[6] - vals[4]) / 2;
      const slope6to15 = (vals[15] - vals[6]) / 9;
      const slope15to30 = (vals[30] - vals[15]) / 15;

      expect(vals[6]).toBeGreaterThan(vals[4]);
      expect(vals[15]).toBeGreaterThan(vals[6]);
      expect(vals[30]).toBeGreaterThan(vals[15]);
      expect(slope4to6).toBeGreaterThan(slope6to15);
      expect(slope6to15).toBeGreaterThan(slope15to30);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F4-02: floor / totalFloors bounds, zirzəmi (-1) & 1st/last floor penalty", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const gtTotal = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({ floor: 12, totalFloors: 9 }),
      );
      expect(gtTotal.response.status()).toBe(400);
      expect(JSON.stringify(gtTotal.body)).toMatch(/mərtəbə/i);

      const zeroFloor = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({ floor: 0, totalFloors: 9 }),
      );
      expect(zeroFloor.response.status()).toBe(400);

      const basementYeni = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          propertyType: "yeni_tikili",
          floor: -1,
          totalFloors: 12,
        }),
      );
      expect(basementYeni.response.status()).toBe(400);

      const basementOffice = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          propertyType: "ofis_kommersiya",
          floor: -1,
          totalFloors: 12,
        }),
      );
      expect(basementOffice.response.status()).toBeLessThan(300);

      const midKohne = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              propertyType: "kohne_tikili",
              buildingProject: "leninqrad",
              floor: 3,
              totalFloors: 5,
              hasElevator: false,
            }),
          )
        ).body,
      );
      const firstKohne = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              propertyType: "kohne_tikili",
              buildingProject: "leninqrad",
              floor: 1,
              totalFloors: 5,
              hasElevator: false,
            }),
          )
        ).body,
      );
      const topKohne = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              propertyType: "kohne_tikili",
              buildingProject: "leninqrad",
              floor: 5,
              totalFloors: 5,
              hasElevator: false,
            }),
          )
        ).body,
      );

      expect(midKohne.estimatedPriceAzn).toBeGreaterThan(
        firstKohne.estimatedPriceAzn,
      );
      expect(midKohne.estimatedPriceAzn).toBeGreaterThan(
        topKohne.estimatedPriceAzn,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F4-03: Conditional fields: missing landSot / missing buildingProject", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const noLand = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          propertyType: "heyet_evi",
          landSot: undefined,
          floor: undefined,
          totalFloors: undefined,
        }),
      );
      expect(noLand.response.status()).toBe(400);

      const zeroLand = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          propertyType: "heyet_evi",
          landSot: 0,
          floor: undefined,
          totalFloors: undefined,
        }),
      );
      expect(zeroLand.response.status()).toBe(400);

      const noProject = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          propertyType: "kohne_tikili",
          buildingProject: undefined,
          floor: 3,
          totalFloors: 5,
        }),
      );
      expect(noProject.response.status()).toBe(400);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F4-04: Extreme areaSqm (10, 35, 180, 5000, 9, 5001) & rooms (0, 21)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user1 = await registerFreshUserApi(request, resolvedBase);
    const user2 = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const bad of [
        { areaSqm: 9, rooms: 1 },
        { areaSqm: 5001, rooms: 5 },
        { areaSqm: 60, rooms: 0 },
        { areaSqm: 60, rooms: 21 },
      ]) {
        const res = await submitManualValuationApi(
          user1.context,
          buildStandardManualInput(bad),
        );
        expect(res.response.status()).toBe(400);
      }

      const minArea = await submitManualValuationApi(
        user1.context,
        buildStandardManualInput({ areaSqm: 10, rooms: 1 }),
      );
      expect(minArea.response.status()).toBeLessThan(300);

      const maxArea = await submitManualValuationApi(
        user1.context,
        buildStandardManualInput({
          propertyType: "ofis_kommersiya",
          areaSqm: 5000,
          rooms: 20,
        }),
      );
      expect(maxArea.response.status()).toBeLessThan(300);

      const studio35 = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user2.context,
            buildStandardManualInput({ areaSqm: 35, rooms: 1 }),
          )
        ).body,
      );
      const std100 = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user2.context,
            buildStandardManualInput({ areaSqm: 100, rooms: 3 }),
          )
        ).body,
      );
      const large180 = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user2.context,
            buildStandardManualInput({ areaSqm: 180, rooms: 4 }),
          )
        ).body,
      );

      expect(studio35.pricePerSqmAzn).toBeGreaterThan(std100.pricePerSqmAzn);
      expect(std100.pricePerSqmAzn).toBeGreaterThan(large180.pricePerSqmAzn);
    } finally {
      await user1.context.dispose();
      await user2.context.dispose();
    }
  });

  test("T2-F4-05: Extreme positive vs negative physical delta stacking", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const maxPos = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Yasamal",
              areaSqm: 90,
              rooms: 3,
              heatingType: "kombi",
              metroMinutes: 3,
              viewType: "deniz",
              parkingType: "yeralti_qaraj",
              ceilingHeightM: 3.2,
              buildingAgeYears: 3,
            }),
          )
        ).body,
      );

      const maxNeg = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Yasamal",
              areaSqm: 90,
              rooms: 3,
              heatingType: "yoxdur",
              metroMinutes: 25,
              viewType: "seher_heyet",
              parkingType: "yoxdur",
              ceilingHeightM: 2.5,
              buildingAgeYears: 40,
            }),
          )
        ).body,
      );

      expect(Number.isFinite(maxPos.propertyOnlyAzn)).toBe(true);
      expect(Number.isFinite(maxNeg.propertyOnlyAzn)).toBe(true);
      expect(maxNeg.propertyOnlyAzn).toBeGreaterThan(0);
      expect(maxPos.propertyOnlyAzn).toBeGreaterThan(
        maxNeg.propertyOnlyAzn * 1.15,
      );
    } finally {
      await user.context.dispose();
    }
  });
});
