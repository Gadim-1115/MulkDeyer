import { expect, test } from "@playwright/test";
import {
  createBrightInteriorPng,
  createDarkPodmayakPng,
  createValidJpeg,
  createValidWebp,
} from "./fixtures/media";
import {
  BRAND_TIERS,
  CONDITION_TIERS,
  FURNITURE_CATEGORIES,
  buildStandardManualInput,
} from "./fixtures/test-data";
import {
  createAnonApiContext,
  loginViaUi,
  registerFreshUserApi,
} from "./helpers/auth";
import {
  assertWaterfallInvariants,
  extractUploadedPhotoId,
  unwrapValuationResult,
} from "./helpers/assertions";
import { parseAzn } from "./helpers/locators";
import {
  addFurnitureItemsInWizard,
  fillManualValuationForm,
  submitManualValuationApi,
  submitManualValuationInWizard,
  uploadPhotoApi,
  uploadPhotosInWizard,
} from "./helpers/manual-wizard";

test.describe("F5: Interior Photo Upload & Condition Analyzer @tier1 @F5", () => {
  test("T1-F5-01: Valid PNG, JPEG & WebP uploads in manual wizard", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");
      await fillManualValuationForm(
        page,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Nərimanov",
          areaSqm: 95,
          rooms: 3,
        }),
      );

      await uploadPhotosInWizard(page, [
        createBrightInteriorPng(),
        createValidJpeg(),
        createValidWebp(),
      ]);

      await expect(
        page.locator('img[src*="/api/uploads/"], img[src^="blob:"], img[src^="data:"]'),
      ).toHaveCount(3, { timeout: 15_000 });

      await submitManualValuationInWizard(page);
      await expect(page.getByText(/foto analizi/i).first()).toBeVisible();
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F5-02: Owner-gated /api/uploads/[id] & nosniff header", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const userA = await registerFreshUserApi(request, resolvedBase);
    const userB = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await createAnonApiContext(resolvedBase);
    try {
      const upRes = await uploadPhotoApi(userA.context, createBrightInteriorPng());
      expect(upRes.response.status()).toBeLessThan(300);
      const photoId = extractUploadedPhotoId(upRes.body);

      const ownerFetch = await userA.context.get(`/api/uploads/${photoId}`);
      expect(ownerFetch.status()).toBe(200);
      expect(ownerFetch.headers()["content-type"]).toContain("image/webp");
      expect(
        ownerFetch.headers()["x-content-type-options"]?.toLowerCase(),
      ).toBe("nosniff");
      expect(
        ownerFetch.headers()["cache-control"]?.toLowerCase() ?? "",
      ).toMatch(/private|no-store/);

      const anonFetch = await anonCtx.get(`/api/uploads/${photoId}`);
      expect(anonFetch.status()).toBe(401);

      const userBFetch = await userB.context.get(`/api/uploads/${photoId}`);
      expect([403, 404]).toContain(userBFetch.status());
    } finally {
      await userA.context.dispose();
      await userB.context.dispose();
      await anonCtx.dispose();
    }
  });

  test("T1-F5-03: Pixel-signal differentiation: bright interior vs dark pod mayak", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const brightIds: string[] = [];
      for (const name of ["bright1.png", "bright2.png"]) {
        const up = await uploadPhotoApi(
          user.context,
          createBrightInteriorPng(name),
        );
        expect(up.response.status()).toBeLessThan(300);
        brightIds.push(extractUploadedPhotoId(up.body));
      }

      const darkIds: string[] = [];
      for (const name of ["dark1.png", "dark2.png"]) {
        const up = await uploadPhotoApi(
          user.context,
          createDarkPodmayakPng(name),
        );
        expect(up.response.status()).toBeLessThan(300);
        darkIds.push(extractUploadedPhotoId(up.body));
      }

      const brightVal = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              repairLevel: "orta",
              photoIds: brightIds,
            }),
          )
        ).body,
      );

      const darkVal = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              repairLevel: "orta",
              photoIds: darkIds,
            }),
          )
        ).body,
      );

      expect(brightVal.photoAnalysis).not.toBeNull();
      expect(darkVal.photoAnalysis).not.toBeNull();
      expect(brightVal.photoAnalysis!.repairScore).toBeGreaterThan(
        darkVal.photoAnalysis!.repairScore,
      );
      expect(brightVal.photoAnalysis!.source).toBe("pixel_heuristic");
      expect(brightVal.photoAnalysis!.notesAz.length).toBeGreaterThan(0);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F5-04: Declared vs photo repair discrepancy warning", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const darkIds: string[] = [];
      for (const name of ["pod1.png", "pod2.png"]) {
        const up = await uploadPhotoApi(
          user.context,
          createDarkPodmayakPng(name),
        );
        expect(up.response.status()).toBeLessThan(300);
        darkIds.push(extractUploadedPhotoId(up.body));
      }

      const baselineNoPhoto = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({ repairLevel: "ela_dizayner" }),
          )
        ).body,
      );

      const mismatched = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              repairLevel: "ela_dizayner",
              photoIds: darkIds,
            }),
          )
        ).body,
      );

      const warningBlob = [
        ...(mismatched.warnings ?? []),
        ...(mismatched.photoAnalysis?.notesAz ?? []),
      ].join(" ");
      expect(warningBlob).toMatch(/fərqlənir|uyğun gəlmir|uyğunsuzluq/i);
      expect(mismatched.propertyOnlyAzn).toBeLessThan(
        baselineNoPhoto.propertyOnlyAzn,
      );
      expect(mismatched.confidenceScore).toBeLessThan(
        baselineNoPhoto.confidenceScore,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F5-05: Clean fallback when 0 photos uploaded", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const up = await uploadPhotoApi(user.context, createBrightInteriorPng());
      const photoId = extractUploadedPhotoId(up.body);

      const withPhoto = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              repairLevel: "yaxsi",
              photoIds: [photoId],
            }),
          )
        ).body,
      );

      const withoutPhoto = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              repairLevel: "yaxsi",
              photoIds: [],
            }),
          )
        ).body,
      );

      expect(withoutPhoto.photoAnalysis).toBeNull();
      expect(withoutPhoto.estimatedPriceAzn).toBeGreaterThan(0);
      expect(withoutPhoto.confidenceScore).toBeLessThan(
        withPhoto.confidenceScore,
      );
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F6: Furnished Items (Əşya və Mebel) Estimator @tier1 @F6", () => {
  test("T1-F6-01: Unfurnished vs Furnished split breakdown", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const unfurnished = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Yasamal",
              areaSqm: 90,
              isFurnished: false,
            }),
          )
        ).body,
      );

      const furnished = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Yasamal",
              areaSqm: 90,
              isFurnished: true,
              furnitureItems: [
                {
                  category: "metbex",
                  brandTier: "standart",
                  condition: "yaxsi",
                  ageYears: 2,
                  quantity: 1,
                },
                {
                  category: "qonaq_otagi",
                  brandTier: "standart",
                  condition: "yaxsi",
                  ageYears: 2,
                  quantity: 1,
                },
                {
                  category: "yataq_otagi",
                  brandTier: "standart",
                  condition: "yaxsi",
                  ageYears: 2,
                  quantity: 1,
                },
              ],
            }),
          )
        ).body,
      );

      expect(unfurnished.furnitureValueAzn).toBe(0);
      expect(unfurnished.estimatedPriceAzn).toBe(unfurnished.propertyOnlyAzn);

      expect(furnished.propertyOnlyAzn).toBe(unfurnished.propertyOnlyAzn);
      expect(furnished.furnitureValueAzn).toBeGreaterThan(0);
      assertWaterfallInvariants(furnished);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F6-02: 6 categories x 3 brand tiers ordering", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const totals: Record<string, number> = {};
      for (const brandTier of BRAND_TIERS) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            areaSqm: 140,
            rooms: 4,
            isFurnished: true,
            furnitureItems: FURNITURE_CATEGORIES.map((category) => ({
              category,
              brandTier,
              condition: "yaxsi",
              ageYears: 2,
              quantity: 1,
            })),
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        const dto = unwrapValuationResult(res.body);
        totals[brandTier] = dto.furnitureValueAzn;

        const presentCats = new Set(
          dto.furnitureBreakdown.map((b) => b.category),
        );
        for (const c of FURNITURE_CATEGORIES) {
          expect(presentCats.has(c)).toBe(true);
        }
      }

      expect(totals.premium).toBeGreaterThan(totals.standart);
      expect(totals.standart).toBeGreaterThan(totals.ekonom);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F6-03: 4 condition tiers x age depreciation ordering", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const userCond = await registerFreshUserApi(request, resolvedBase);
    const userAge = await registerFreshUserApi(request, resolvedBase);
    try {
      const condValues: number[] = [];
      for (const condition of CONDITION_TIERS) {
        const res = await submitManualValuationApi(
          userCond.context,
          buildStandardManualInput({
            isFurnished: true,
            furnitureItems: [
              {
                category: "qonaq_otagi",
                brandTier: "standart",
                condition,
                ageYears: 1,
                quantity: 1,
              },
            ],
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        condValues.push(unwrapValuationResult(res.body).furnitureValueAzn);
      }
      for (let i = 0; i < condValues.length - 1; i++) {
        expect(condValues[i]).toBeGreaterThan(condValues[i + 1]);
      }

      const ageValues: number[] = [];
      for (const ageYears of [0, 3, 5, 8, 12]) {
        const res = await submitManualValuationApi(
          userAge.context,
          buildStandardManualInput({
            isFurnished: true,
            furnitureItems: [
              {
                category: "qonaq_otagi",
                brandTier: "standart",
                condition: "yaxsi",
                ageYears,
                quantity: 1,
              },
            ],
          }),
        );
        expect(res.response.status()).toBeLessThan(300);
        ageValues.push(unwrapValuationResult(res.body).furnitureValueAzn);
      }
      for (let i = 0; i < ageValues.length - 1; i++) {
        expect(ageValues[i]).toBeGreaterThan(ageValues[i + 1]);
      }
    } finally {
      await userCond.context.dispose();
      await userAge.context.dispose();
    }
  });

  test("T1-F6-04: Quick furnished package mode (Ümumi əşyalı qiymətləndirmə)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const itemized = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              rooms: 3,
              isFurnished: true,
              quickFurnishedMode: false,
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
          )
        ).body,
      );

      const quick = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              rooms: 3,
              isFurnished: true,
              quickFurnishedMode: true,
              furnitureItems: [],
            }),
          )
        ).body,
      );

      expect(quick.furnitureValueAzn).toBeGreaterThan(0);
      expect(JSON.stringify(quick.furnitureBreakdown)).toMatch(
        /təxmini əşya paketi|ümumi/i,
      );
      expect(quick.confidenceScore).toBeLessThanOrEqual(
        itemized.confidenceScore,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F6-05: Azerbaijani furniture breakdown table in report UI", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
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
      await addFurnitureItemsInWizard(page, [
        {
          category: "metbex",
          brandTier: "standart",
          condition: "yaxsi",
          ageYears: 2,
          quantity: 1,
        },
        {
          category: "qonaq_otagi",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 1,
          quantity: 1,
        },
      ]);
      await submitManualValuationInWizard(page);

      const bodyText = await page.locator("body").innerText();
      expect(bodyText).toMatch(/əşya dəyərləndirilməsi/i);
      expect(bodyText).toMatch(/kateqoriya/i);
      expect(bodyText).toMatch(/brend/i);
      expect(bodyText).toMatch(/vəziyyət/i);
      expect(bodyText).toMatch(/cəmi əşya dəyəri/i);
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F7: Manual Workflow & Mortgage/Yield Estimator @tier1 @F7", () => {
  test("T1-F7-01: End-to-end 5-step manual wizard in Chromium", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");

      await fillManualValuationForm(
        page,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Nərimanov",
          microDistrict: "Gənclik m.",
          areaSqm: 105,
          rooms: 3,
          floor: 7,
          totalFloors: 16,
          documentType: "cixaris",
          repairLevel: "yaxsi",
          heatingType: "kombi",
        }),
      );
      await uploadPhotosInWizard(page, [createBrightInteriorPng()]);
      await addFurnitureItemsInWizard(page, [
        {
          category: "metbex",
          brandTier: "standart",
          condition: "yaxsi",
          ageYears: 2,
          quantity: 1,
        },
        {
          category: "yataq_otagi",
          brandTier: "standart",
          condition: "yaxsi",
          ageYears: 2,
          quantity: 1,
        },
      ]);

      await submitManualValuationInWizard(page);

      const text = await page.locator("main").innerText();
      expect(text).toMatch(/təxmini bazar dəyəri/i);
      expect(text).toMatch(/qiymət diapazonu/i);
      expect(text).toMatch(/1 m²|\/m²/i);
      expect(text).toMatch(/etibarlılıq/i);
      expect(text).toMatch(/qiymət formalaşması/i);
      expect(text).toMatch(/foto analizi/i);
      expect(text).toMatch(/əşya dəyərləndirilməsi/i);
      expect(text).toMatch(/ipoteka|kirayə/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F7-02: Standart Bank Mortgage preset (8% / 20% / 25 il)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          documentType: "cixaris",
          isMortgageEligible: true,
        }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);
      const standart = dto.mortgageYield.standart;
      expect(standart).toBeDefined();

      const expectedDown = dto.estimatedPriceAzn * 0.2;
      const expectedPrincipal = dto.estimatedPriceAzn * 0.8;
      const r = 0.08 / 12;
      const n = 300;
      const expectedMonthly =
        (expectedPrincipal * r * Math.pow(1 + r, n)) /
        (Math.pow(1 + r, n) - 1);

      expect(Math.abs(standart!.downPaymentAzn - expectedDown)).toBeLessThanOrEqual(
        500,
      );
      expect(
        Math.abs(standart!.monthlyPaymentAzn - expectedMonthly) / expectedMonthly,
      ).toBeLessThanOrEqual(0.02);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F7-03: MİDA / Sosial Güzəştli İpoteka preset (4% / 10% / 30 il)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          documentType: "cixaris",
          isMortgageEligible: true,
        }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);
      const mida = dto.mortgageYield.mida;
      expect(mida).toBeDefined();

      const expectedDown = dto.estimatedPriceAzn * 0.1;
      const expectedPrincipal = dto.estimatedPriceAzn * 0.9;
      const r = 0.04 / 12;
      const n = 360;
      const expectedMonthly =
        (expectedPrincipal * r * Math.pow(1 + r, n)) /
        (Math.pow(1 + r, n) - 1);

      expect(Math.abs(mida!.downPaymentAzn - expectedDown)).toBeLessThanOrEqual(
        500,
      );
      expect(
        Math.abs(mida!.monthlyPaymentAzn - expectedMonthly) / expectedMonthly,
      ).toBeLessThanOrEqual(0.02);

      // Verify interactive UI preset toggle
      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${dto.id}`);
      const midaTab = page
        .getByRole("button", { name: /mida|güzəştli/i })
        .first();
      if ((await midaTab.count()) > 0) {
        await midaTab.click();
        const cardText = await page.locator("main").innerText();
        expect(cardText).toMatch(/4%|10%|30 il/i);
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F7-04: Rental yield & payback years (Kirayə gəliri)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({ areaSqm: 90, district: "Yasamal" }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);
      const my = dto.mortgageYield;

      expect(my.monthlyRentAzn).toBeGreaterThan(0);
      expect(my.annualYieldPct).toBeGreaterThan(0);
      expect(my.paybackYears).toBeGreaterThan(0);

      const computedYield =
        ((my.monthlyRentAzn! * 12) / dto.estimatedPriceAzn) * 100;
      expect(Math.abs(my.annualYieldPct! - computedYield)).toBeLessThanOrEqual(
        0.5,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F7-05: Legal disclaimer (Məlumatlandırma) & print-ready report", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput(),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${dto.id}`);

      const bodyText = await page.locator("main").innerText();
      expect(bodyText).toMatch(/məlumatlandırma|rəsmi bank|məhkəmə ekspertizası/i);
      expect(parseAzn(bodyText)).toBeGreaterThan(0);

      await expect(
        page.getByRole("button", { name: /çap et|yazdır/i }).first(),
      ).toBeVisible();
    } finally {
      await user.context.dispose();
    }
  });
});
