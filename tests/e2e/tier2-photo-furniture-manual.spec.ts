import { expect, test } from "@playwright/test";
import {
  createBrightInteriorPng,
  createCorruptPng,
  createDarkPodmayakPng,
  createDisguisedPolyglotJpg,
  createHeaderSpoofedCorruptJpg,
  createHtmlPayload,
  createOversizedPng,
  createSvgPayload,
  createTraversalFilenamePng,
} from "./fixtures/media";
import { buildStandardManualInput } from "./fixtures/test-data";
import { loginViaUi, registerFreshUserApi } from "./helpers/auth";
import {
  assertAzerbaijaniUiClean,
  extractUploadedPhotoId,
  unwrapValuationResult,
} from "./helpers/assertions";
import { wizardLocators } from "./helpers/locators";
import {
  fillManualValuationForm,
  submitManualValuationApi,
  uploadPhotoApi,
} from "./helpers/manual-wizard";

test.describe("F5: Interior Photo Upload & Condition Analyzer Boundary Cases @tier2 @F5", () => {
  test("T2-F5-01: Magic-byte rejection of .svg, .html, and disguised .jpg", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const badFile of [
        createSvgPayload(),
        createHtmlPayload(),
        createDisguisedPolyglotJpg(),
      ]) {
        const up = await uploadPhotoApi(user.context, badFile);
        expect(up.response.status()).toBe(400);
        expect(JSON.stringify(up.body)).toMatch(/[əöüğşçı]|format|şəkil|fayl/i);
      }

      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");
      await wizardLocators.photoInput(page).setInputFiles(createSvgPayload());
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: /format|dəstəklənmir|jpeg|png|webp|şəkil|xəta/i })
          .first(),
      ).toBeVisible({ timeout: 10_000 });
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F5-02: File size > 5 MB rejection", async ({ request, baseURL }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const oversized = createOversizedPng();
      const up = await uploadPhotoApi(user.context, oversized);
      expect([400, 413]).toContain(up.response.status());
      expect(JSON.stringify(up.body)).toMatch(/5\s*mb|ölçü|böyük/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F5-03: Max 20 files per valuation boundary", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const twentyOneIds: string[] = [];
      for (let i = 0; i < 21; i++) {
        const up = await uploadPhotoApi(
          user.context,
          createBrightInteriorPng(`room-${i}.png`),
        );
        expect(up.response.status()).toBeLessThan(300);
        twentyOneIds.push(extractUploadedPhotoId(up.body));
      }

      const twentyRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({ photoIds: twentyOneIds.slice(0, 20) }),
      );
      expect(twentyRes.response.status()).toBeLessThan(300);

      const twentyOneRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({ photoIds: twentyOneIds }),
      );
      expect(twentyOneRes.response.status()).toBe(400);
      expect(JSON.stringify(twentyOneRes.body)).toMatch(/20|maksimum|foto|say/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F5-04: Path traversal filename & header-spoofed corrupt bytes", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const corrupt of [
        createHeaderSpoofedCorruptJpg(),
        createCorruptPng(),
      ]) {
        const res = await uploadPhotoApi(user.context, corrupt);
        expect(res.response.status()).toBe(400);
      }

      const traversalRes = await uploadPhotoApi(
        user.context,
        createTraversalFilenamePng(),
      );
      if (traversalRes.response.status() === 400) {
        expect(traversalRes.response.status()).toBe(400);
      } else {
        expect(traversalRes.response.status()).toBeLessThan(300);
        expect(JSON.stringify(traversalRes.body)).not.toContain("..");
        const photoId = extractUploadedPhotoId(traversalRes.body);
        const proxyRes = await user.context.get(`/api/uploads/${photoId}`);
        expect(proxyRes.status()).toBe(200);
        expect(proxyRes.headers()["content-type"]).toContain("image/webp");
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F5-05: Duplicate/unowned photoIds injection into valuation", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const userA = await registerFreshUserApi(request, resolvedBase);
    const userB = await registerFreshUserApi(request, resolvedBase);
    try {
      const upA = await uploadPhotoApi(
        userA.context,
        createBrightInteriorPng("userA-private.png"),
      );
      expect(upA.response.status()).toBeLessThan(300);
      const photoAId = extractUploadedPhotoId(upA.body);

      const stealRes = await submitManualValuationApi(
        userB.context,
        buildStandardManualInput({ photoIds: [photoAId] }),
      );
      expect([400, 403, 404]).toContain(stealRes.response.status());
    } finally {
      await userA.context.dispose();
      await userB.context.dispose();
    }
  });
});

test.describe("F6: Furnished Items (Əşya və Mebel) Boundary Cases @tier2 @F6", () => {
  test("T2-F6-01: 35% safety cap enforcement on furniture value", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bərdə",
          district: undefined,
          propertyType: "kohne_tikili",
          buildingProject: "xrusov",
          areaSqm: 45,
          rooms: 2,
          floor: 1,
          totalFloors: 5,
          repairLevel: "orta",
          documentType: "cixaris",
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
              quantity: 3,
            },
            {
              category: "meiset_texnikasi",
              brandTier: "premium",
              condition: "yeni_ela",
              ageYears: 0,
              quantity: 5,
            },
          ],
        }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);

      const maxAllowed =
        Math.ceil((dto.propertyOnlyAzn * 0.35) / 500) * 500 + 500;
      expect(dto.furnitureValueAzn).toBeLessThanOrEqual(maxAllowed);
      expect(dto.estimatedPriceAzn).toBeLessThanOrEqual(
        dto.propertyOnlyAzn + maxAllowed,
      );
      expect(dto.warnings.join(" ")).toMatch(/35%|tavan|məhdud/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F6-02: Quantity (0, -1, >maxQty) & >30 line items rejection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const badQty of [0, -1, 50]) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            isFurnished: true,
            furnitureItems: [
              {
                category: "metbex",
                brandTier: "standart",
                condition: "yaxsi",
                ageYears: 1,
                quantity: badQty,
              },
            ],
          }),
        );
        expect(res.response.status()).toBe(400);
      }

      const tooManyItems = Array.from({ length: 31 }, () => ({
        category: "ofis_diger" as const,
        brandTier: "ekonom" as const,
        condition: "orta" as const,
        ageYears: 2,
        quantity: 1,
      }));
      const res31 = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          isFurnished: true,
          furnitureItems: tooManyItems,
        }),
      );
      expect(res31.response.status()).toBe(400);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F6-03: Photo furniture cross-check mismatch (isFurnished=true + bare room)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const darkIds: string[] = [];
      for (const name of ["bare1.png", "bare2.png"]) {
        const up = await uploadPhotoApi(
          user.context,
          createDarkPodmayakPng(name),
        );
        expect(up.response.status()).toBeLessThan(300);
        darkIds.push(extractUploadedPhotoId(up.body));
      }

      const quickNoPhoto = unwrapValuationResult(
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

      const quickBarePhoto = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              rooms: 3,
              isFurnished: true,
              quickFurnishedMode: true,
              furnitureItems: [],
              photoIds: darkIds,
            }),
          )
        ).body,
      );

      expect(quickBarePhoto.warnings.join(" ")).toMatch(
        /mebel|əşya|müşahidə olunmadı|təsdiq/i,
      );
      expect(quickBarePhoto.furnitureValueAzn).toBeLessThan(
        quickNoPhoto.furnitureValueAzn,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F6-04: Client-tampered furniture item price injection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await user.context.post("/api/valuations/manual", {
        data: {
          ...buildStandardManualInput({ isFurnished: true }),
          furnitureItems: [
            {
              category: "ofis_diger",
              brandTier: "ekonom",
              condition: "kohne_temire_ehtiyacli",
              ageYears: 15,
              quantity: 1,
              itemValueAzn: 85000,
            },
          ],
        },
      });

      if (res.status() === 400) {
        expect(res.status()).toBe(400);
      } else {
        expect(res.status()).toBeLessThan(300);
        const dto = unwrapValuationResult(
          (await res.json()) as Record<string, unknown>,
        );
        expect(dto.furnitureValueAzn).toBeLessThanOrEqual(500);
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F6-05: Inconsistent isFurnished=false with furnitureItems array", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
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
        }),
      );

      if (res.response.status() === 400) {
        expect(res.response.status()).toBe(400);
      } else {
        expect(res.response.status()).toBeLessThan(300);
        const dto = unwrapValuationResult(res.body);
        expect(dto.furnitureValueAzn).toBe(0);
        expect(dto.furnitureBreakdown).toEqual([]);
        expect(dto.estimatedPriceAzn).toBe(dto.propertyOnlyAzn);
      }
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F7: Manual Workflow & Mortgage/Yield Boundary Cases @tier2 @F7", () => {
  test("T2-F7-01: Sənəd != Çıxarış blocks mortgage eligibility", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const docType of ["muqavile", "belediyye", "senedsiz"] as const) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput({
            documentType: docType,
            isMortgageEligible: true,
          }),
        );
        if (res.response.status() === 400) {
          expect(JSON.stringify(res.body)).toMatch(/çıxarış|ipoteka/i);
        } else {
          expect(res.response.status()).toBeLessThan(300);
          const dto = unwrapValuationResult(res.body);
          const warningsAndMortgage = JSON.stringify({
            warnings: dto.warnings,
            mortgageYield: dto.mortgageYield,
          });
          expect(warningsAndMortgage).toMatch(/çıxarış|yararlı deyil|false/i);
        }
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F7-02: Zero credits (402) handling in manual workflow", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (let i = 0; i < 5; i++) {
        const res = await submitManualValuationApi(
          user.context,
          buildStandardManualInput(),
        );
        expect(res.response.status()).toBeLessThan(300);
      }

      const sixth = await submitManualValuationApi(
        user.context,
        buildStandardManualInput(),
      );
      expect(sixth.response.status()).toBe(402);

      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");
      await fillManualValuationForm(page, buildStandardManualInput());
      const [manualRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/valuations/manual") &&
            res.request().method() === "POST",
        ),
        wizardLocators.submitValuationBtn(page).click(),
      ]);
      expect(manualRes.status()).toBe(402);
      await expect(
        page
          .locator("main")
          .getByText(
            /kredit.*bitib|kifayət.*kredit|kredit.*çatışmır|balans.*artır|paketlər/i,
          )
          .first(),
      ).toBeVisible({ timeout: 10_000 });
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F7-03: Concurrent double-submit race condition with 1 remaining credit", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (let i = 0; i < 4; i++) {
        const r = await submitManualValuationApi(
          user.context,
          buildStandardManualInput(),
        );
        expect(r.response.status()).toBeLessThan(300);
      }

      const [r1, r2] = await Promise.all([
        submitManualValuationApi(user.context, buildStandardManualInput()),
        submitManualValuationApi(user.context, buildStandardManualInput()),
      ]);

      const statuses = [r1.response.status(), r2.response.status()].sort();
      expect(statuses.filter((s) => s < 300)).toHaveLength(1);
      expect(statuses.filter((s) => s === 402)).toHaveLength(1);

      const meRes = await user.context.get("/api/auth/me");
      const meJson = (await meRes.json()) as Record<string, unknown>;
      const u = (meJson.user ?? meJson) as Record<string, unknown>;
      expect(u.credits).toBe(0);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F7-04: Client-side multi-step form guard on empty/invalid inputs", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");

      await wizardLocators.areaSqm(page).fill("");
      await wizardLocators.floor(page).fill("10");
      await wizardLocators.totalFloors(page).fill("5");

      await wizardLocators.submitValuationBtn(page).click();

      expect(page.url()).toContain("/qiymetlendirme/manual");
      const bodyText = await page.locator("body").innerText();
      assertAzerbaijaniUiClean(bodyText);
      expect(bodyText).not.toMatch(/expected number, received nan/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F7-05: Extreme property value mortgage & yield numeric safety", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const lowRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bərdə",
          district: undefined,
          propertyType: "kohne_tikili",
          buildingProject: "xrusov",
          areaSqm: 18,
          rooms: 1,
          floor: 5,
          totalFloors: 5,
          hasElevator: false,
          documentType: "senedsiz",
          repairLevel: "temirsiz",
        }),
      );
      expect(lowRes.response.status()).toBeLessThan(300);
      const low = unwrapValuationResult(lowRes.body);

      const highRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          microDistrict: "İçərişəhər / Bulvar / Fəvvarələr",
          propertyType: "yeni_tikili",
          areaSqm: 450,
          rooms: 6,
          floor: 8,
          totalFloors: 12,
          documentType: "cixaris",
          repairLevel: "ela_dizayner",
          isMortgageEligible: true,
        }),
      );
      expect(highRes.response.status()).toBeLessThan(300);
      const high = unwrapValuationResult(highRes.body);

      for (const dto of [low, high]) {
        expect(Number.isFinite(dto.estimatedPriceAzn)).toBe(true);
        expect(dto.estimatedPriceAzn).toBeGreaterThan(0);
        expect(Number.isFinite(dto.mortgageYield.monthlyRentAzn)).toBe(true);
        expect(dto.mortgageYield.monthlyRentAzn).toBeGreaterThan(0);
        expect(Number.isFinite(dto.mortgageYield.annualYieldPct)).toBe(true);
        expect(dto.mortgageYield.annualYieldPct).toBeGreaterThan(0);
        expect(dto.mortgageYield.annualYieldPct).toBeLessThan(30);
        expect(Number.isFinite(dto.mortgageYield.paybackYears)).toBe(true);
        expect(dto.mortgageYield.paybackYears).toBeGreaterThan(0);
      }

      expect(Number.isFinite(high.mortgageYield.standart?.monthlyPaymentAzn)).toBe(
        true,
      );
      expect(high.mortgageYield.standart?.monthlyPaymentAzn).toBeGreaterThan(0);

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${high.id}`);
      assertAzerbaijaniUiClean(await page.locator("main").innerText());
    } finally {
      await user.context.dispose();
    }
  });
});
