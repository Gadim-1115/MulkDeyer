import { expect, test, type Page } from "@playwright/test";
import {
  createBrightInteriorPng,
  createDisguisedPolyglotJpg,
  createHeaderSpoofedCorruptJpg,
  createHtmlPayload,
  createOversizedPng,
  createSvgPayload,
  createTraversalFilenamePng,
  createValidWebp,
} from "./fixtures/media";
import {
  MASS_ASSIGNMENT_FIELDS,
  PRICE_TAMPER_FIELDS,
  SQLI_PAYLOADS,
  SSRF_URLS,
  UNSAFE_URL_SCHEMES,
  XSS_PAYLOADS,
  buildStandardManualInput,
} from "./fixtures/test-data";
import {
  createAnonApiContext,
  getAdminApiSession,
  getAdminCredentials,
  loginViaUi,
  registerFreshUserApi,
  signBillingWebhook,
  uniqueEmail,
} from "./helpers/auth";
import {
  assertAznFormatted,
  assertAzerbaijaniUiClean,
  assertNoSecretsInPage,
  assertNoSecretsInText,
  assertWaterfallInvariants,
  attachErrorCollectors,
  extractUploadedPhotoId,
  unwrapValuationResult,
} from "./helpers/assertions";
import {
  selectOptionResilient,
  urlAnalyzerLocators,
  wizardLocators,
} from "./helpers/locators";
import {
  addFurnitureItemsInWizard,
  fillManualValuationForm,
  submitManualValuationApi,
  submitManualValuationInWizard,
  uploadPhotoApi,
  uploadPhotosInWizard,
} from "./helpers/manual-wizard";

const BINA_NERIMANOV_OVERPRICED_420K_HTML = `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 3 otaqlı yeni tikili, 95 m², Nərimanov — bina.az</title>
  <meta property="og:title" content="Satılır 3 otaqlı yeni tikili, 95 m², Nərimanov" />
  <meta property="og:description" content="Bakı, Nərimanov rayonu, 3 otaqlı, 95 m², 7/16 mərtəbə, Çıxarış: var, Yaxşı təmir." />
</head>
<body>
  <h1>Satılır 3 otaqlı yeni tikili, 95 m², Nərimanov</h1>
  <div class="price">420 000 AZN</div>
  <ul class="parameters">
    <li>Kateqoriya: Yeni tikili</li>
    <li>Ünvan: Bakı, Nərimanov rayonu</li>
    <li>Sahə: 95 m²</li>
    <li>Otaq sayı: 3</li>
    <li>Mərtəbə: 7 / 16</li>
    <li>Çıxarış: var</li>
    <li>Təmir: yaxşı təmir</li>
  </ul>
</body>
</html>`;

const LALAFO_EHMEDLI_UNDERPRICED_165K_HTML = `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 3 otaqlı yeni tikili, 90 m², Xətai, Əhmədli</title>
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": "Satılır 3 otaqlı yeni tikili, 90 m², Xətai, Əhmədli",
      "offers": { "@type": "Offer", "price": 132000, "priceCurrency": "AZN" }
    }
  </script>
  <script id="__NEXT_DATA__" type="application/json">
    {
      "props": {
        "pageProps": {
          "ad": {
            "title": "Satılır 3 otaqlı yeni tikili, 90 m², Xətai, Əhmədli",
            "price": 132000,
            "currency": "AZN",
            "city": "Bakı",
            "district": "Xətai",
            "microDistrict": "Əhmədli m.",
            "propertyType": "yeni_tikili",
            "rooms": 3,
            "area": 90,
            "floor": 6,
            "totalFloors": 16,
            "document": "cixaris",
            "repair": "orta"
          }
        }
      }
    }
  </script>
</head>
<body>
  <p>Bakı, Xətai rayonu, Əhmədli m., Yeni tikili, 3 otaqlı, 90 m², 132 000 AZN, Çıxarış var</p>
</body>
</html>`;

async function analyzePastedListingInUi(
  page: Page,
  htmlOrText: string,
): Promise<void> {
  await page.goto("/qiymetlendirme/elan-url");
  const pasteArea = urlAnalyzerLocators.pasteToggleOrArea(page);
  if (!(await pasteArea.isVisible())) {
    const toggleBtn = page
      .getByRole("button", { name: /mətn|html|yapışdır/i })
      .first();
    if ((await toggleBtn.count()) > 0) {
      await toggleBtn.click();
    }
  }
  await expect(pasteArea).toBeVisible({ timeout: 10_000 });
  await pasteArea.fill(htmlOrText);
  await urlAnalyzerLocators.analyzeBtn(page).click();
  await expect(
    page
      .getByText(/təxmini bazar dəyəri|qiymətləndirmə hesabatı/i)
      .first(),
  ).toBeVisible({ timeout: 15_000 });
}

test.describe("Tier 4 — Real-World Azerbaijan Property & Security Scenarios @tier4", () => {
  test("T4-01: Baku Yeni Tikili Luxury Apartment (Xətai / Ağ Şəhər) Full Journey", async ({
    browser,
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    const errors = attachErrorCollectors(page);

    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");

      await fillManualValuationForm(
        page,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Xətai",
          microDistrict: "Ağ Şəhər (White City)",
          propertyType: "yeni_tikili",
          areaSqm: 125,
          rooms: 3,
          floor: 8,
          totalFloors: 16,
          documentType: "cixaris",
          repairLevel: "ela_dizayner",
          heatingType: "kombi",
        }),
      );

      // Optional physical fields if rendered in wizard
      const metroEl = page.getByLabel(/metro.*dəq|məsafə/i).first();
      if ((await metroEl.count()) > 0 && (await metroEl.isVisible())) {
        await metroEl.fill("8");
      }
      const ceilEl = page.getByLabel(/tavan/i).first();
      if ((await ceilEl.count()) > 0 && (await ceilEl.isVisible())) {
        await ceilEl.fill("3.2");
      }
      const ageEl = page.getByLabel(/binanın yaşı|bina yaşı/i).first();
      if ((await ageEl.count()) > 0 && (await ageEl.isVisible())) {
        await ageEl.fill("3");
      }
      const viewEl = page.getByLabel(/mənzərə/i).first();
      if ((await viewEl.count()) > 0 && (await viewEl.isVisible())) {
        await selectOptionResilient(viewEl, /dəniz|deniz/i);
      }
      const parkEl = page.getByLabel(/parkinq|qaraj/i).first();
      if ((await parkEl.count()) > 0 && (await parkEl.isVisible())) {
        await selectOptionResilient(parkEl, /yeraltı|yeralti/i);
      }
      const mortEl = wizardLocators.isMortgageEligible(page);
      if ((await mortEl.count()) > 0 && (await mortEl.isVisible())) {
        if ((await mortEl.evaluate((e) => e.tagName.toLowerCase())) === "input") {
          await mortEl.check();
        }
      }

      await uploadPhotosInWizard(page, [
        createBrightInteriorPng("ag-seher-living.png"),
        createValidWebp("ag-seher-kitchen.webp"),
      ]);

      await addFurnitureItemsInWizard(page, [
        {
          category: "metbex",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 1,
          quantity: 1,
        },
        {
          category: "qonaq_otagi",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 1,
          quantity: 1,
        },
        {
          category: "yataq_otagi",
          brandTier: "premium",
          condition: "yaxsi",
          ageYears: 2,
          quantity: 2,
        },
        {
          category: "meiset_texnikasi",
          brandTier: "premium",
          condition: "yeni_ela",
          ageYears: 1,
          quantity: 4,
        },
      ]);

      const valPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/valuations/manual") &&
          res.request().method() === "POST",
      );
      await submitManualValuationInWizard(page);
      const valRes = await valPromise;
      expect(valRes.status()).toBeLessThan(300);

      const dto = unwrapValuationResult(
        (await valRes.json()) as Record<string, unknown>,
      );
      assertWaterfallInvariants(dto);
      expect(dto.propertyOnlyAzn).toBeGreaterThanOrEqual(480_000);
      expect(dto.propertyOnlyAzn).toBeLessThanOrEqual(950_000);
      expect(dto.furnitureValueAzn).toBeGreaterThan(10_000);
      expect(dto.mortgageYield.standart?.monthlyPaymentAzn).toBeGreaterThan(0);
      expect(dto.mortgageYield.mida?.monthlyPaymentAzn).toBeGreaterThan(0);

      const reportText = await page.locator("main").innerText();
      assertAzerbaijaniUiClean(reportText);
      assertAznFormatted(reportText);
      expect(reportText).toMatch(/ağ şəhər/i);
      expect(reportText).toMatch(/qiymət formalaşması/i);
      expect(reportText).toMatch(/əşya dəyərləndirilməsi/i);
      expect(reportText).toMatch(/ipoteka|kirayə/i);

      // Share certificate & verify anonymously
      const shareRes = await user.context.post(
        `/api/valuations/${dto.id}/share`,
      );
      expect(shareRes.status()).toBeLessThan(300);
      const shareJson = (await shareRes.json()) as {
        shareToken?: string;
        shareUrl?: string;
      };
      const shareToken =
        shareJson.shareToken ?? shareJson.shareUrl?.split("/hesabat/").pop() ?? "";
      expect(shareToken.length).toBeGreaterThan(6);

      const anonPage = await anonCtx.newPage();
      const pubRes = await anonPage.goto(`/hesabat/${shareToken}`);
      expect(pubRes?.status()).toBe(200);
      const pubText = await anonPage.locator("main").innerText();
      expect(pubText).toMatch(/məlumatlandırma|ekspertiza/i);
      assertAznFormatted(pubText);
      await assertNoSecretsInPage(anonPage);
      errors.assertClean();
    } finally {
      await anonCtx.close();
      await user.context.dispose();
    }
  });

  test("T4-02: Baku Köhnə Tikili Stalinka (Nəsimi / 28 May m.) + Subtype Advantage", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const errors = attachErrorCollectors(page);

    try {
      const stalinkaPayload = buildStandardManualInput({
        cityOrRegion: "Bakı",
        district: "Nəsimi",
        microDistrict: "28 May m.",
        metroMinutes: 4,
        propertyType: "kohne_tikili",
        buildingProject: "stalinka",
        areaSqm: 82,
        rooms: 3,
        floor: 3,
        totalFloors: 5,
        hasElevator: false,
        ceilingHeightM: 3.3,
        buildingAgeYears: 60,
        documentType: "cixaris",
        repairLevel: "yaxsi",
        heatingType: "merkezi",
        viewType: "park",
        parkingType: "heyet_parkinq",
        isMortgageEligible: true,
        isFurnished: false,
      });

      const stalinkaRes = await submitManualValuationApi(
        user.context,
        stalinkaPayload,
      );
      expect(stalinkaRes.response.status()).toBeLessThan(300);
      const stalinka = unwrapValuationResult(stalinkaRes.body);
      assertWaterfallInvariants(stalinka);
      expect(stalinka.furnitureValueAzn).toBe(0);
      expect(stalinka.propertyOnlyAzn).toBeGreaterThanOrEqual(290_000);
      expect(stalinka.propertyOnlyAzn).toBeLessThanOrEqual(520_000);

      // Compare against identical Xruşşov to prove Stalinka premium
      const xrusov = unwrapValuationResult(
        (
          await submitManualValuationApi(user.context, {
            ...stalinkaPayload,
            buildingProject: "xrusov",
            ceilingHeightM: 2.5,
          })
        ).body,
      );
      expect(stalinka.propertyOnlyAzn).toBeGreaterThan(
        xrusov.propertyOnlyAzn * 1.25,
      );

      // Verify rendered report in UI
      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${stalinka.id}`);
      const uiText = await page.locator("main").innerText();
      assertAzerbaijaniUiClean(uiText);
      assertAznFormatted(uiText);
      expect(uiText).toContain("Nəsimi");
      expect(uiText).toMatch(/stalinka/i);
      errors.assertClean();
    } finally {
      await user.context.dispose();
    }
  });

  test("T4-03: Abşeron Coastal Villa / Bağ evi (Xəzər / Mərdəkan) + Diminishing Sot & 35% Furniture Cap", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const errors = attachErrorCollectors(page);

    try {
      // 1. Verify landSot = 0 validation error for Bağ evi
      const invalidLand = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Xəzər",
          microDistrict: "Mərdəkan",
          propertyType: "bag_evi",
          areaSqm: 240,
          landSot: 0,
          rooms: 5,
          floor: undefined,
          totalFloors: undefined,
        }),
      );
      expect(invalidLand.response.status()).toBe(400);
      expect(JSON.stringify(invalidLand.body)).toMatch(/torpaq|sot/i);

      // 2. Compare 6 sot vs 14 sot diminishing marginal land curve
      const villa6 = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Xəzər",
              microDistrict: "Mərdəkan",
              propertyType: "bag_evi",
              areaSqm: 240,
              landSot: 6,
              rooms: 5,
              floor: undefined,
              totalFloors: undefined,
              documentType: "cixaris",
              repairLevel: "yaxsi",
              heatingType: "kombi",
              viewType: "deniz",
              parkingType: "heyet_parkinq",
              isFurnished: false,
            }),
          )
        ).body,
      );

      const villa14 = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Xəzər",
              microDistrict: "Mərdəkan",
              propertyType: "bag_evi",
              areaSqm: 240,
              landSot: 14,
              rooms: 5,
              floor: undefined,
              totalFloors: undefined,
              documentType: "cixaris",
              repairLevel: "yaxsi",
              heatingType: "kombi",
              viewType: "deniz",
              parkingType: "heyet_parkinq",
              isFurnished: false,
            }),
          )
        ).body,
      );
      assertWaterfallInvariants(villa14);
      expect(villa14.propertyOnlyAzn).toBeGreaterThan(villa6.propertyOnlyAzn);
      expect(villa14.propertyOnlyAzn).toBeGreaterThanOrEqual(550_000);
      expect(villa14.propertyOnlyAzn).toBeLessThanOrEqual(1_250_000);

      // 3. Deterministic 35% furniture cap test on 45 m² Sabunçu house
      const heavyFurniture = [
        {
          category: "metbex" as const,
          brandTier: "premium" as const,
          condition: "yeni_ela" as const,
          ageYears: 0,
          quantity: 2,
        },
        {
          category: "qonaq_otagi" as const,
          brandTier: "premium" as const,
          condition: "yeni_ela" as const,
          ageYears: 0,
          quantity: 2,
        },
        {
          category: "yataq_otagi" as const,
          brandTier: "premium" as const,
          condition: "yeni_ela" as const,
          ageYears: 0,
          quantity: 4,
        },
        {
          category: "meiset_texnikasi" as const,
          brandTier: "premium" as const,
          condition: "yeni_ela" as const,
          ageYears: 0,
          quantity: 10,
        },
        {
          category: "ofis_diger" as const,
          brandTier: "premium" as const,
          condition: "yeni_ela" as const,
          ageYears: 0,
          quantity: 8,
        },
      ];

      const cappedRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Sabunçu",
          propertyType: "heyet_evi",
          areaSqm: 45,
          landSot: 1,
          rooms: 2,
          floor: undefined,
          totalFloors: undefined,
          repairLevel: "orta",
          documentType: "cixaris",
          isFurnished: true,
          furnitureItems: heavyFurniture,
        }),
      );
      expect(cappedRes.response.status()).toBeLessThan(300);
      const capped = unwrapValuationResult(cappedRes.body);
      assertWaterfallInvariants(capped);
      const maxAllowed = Math.ceil((capped.propertyOnlyAzn * 0.35) / 500) * 500 + 500;
      expect(capped.furnitureValueAzn).toBeLessThanOrEqual(maxAllowed);
      expect((capped.warnings ?? []).join(" ")).toMatch(/35%|limit|məhdud/i);

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${capped.id}`);
      const uiText = await page.locator("main").innerText();
      expect(uiText).toMatch(/35%|limit|məhdud/i);
      errors.assertClean();
    } finally {
      await user.context.dispose();
    }
  });

  test("T4-04: Regional Cities Comparative Valuation (Sumqayıt & Gəncə vs Bakı Səbail)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const errors = attachErrorCollectors(page);

    try {
      // Verify regional UI cleanly hides/optionalizes Baku district dropdown
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/manual");
      await selectOptionResilient(wizardLocators.cityOrRegion(page), "Sumqayıt");

      const sumqayitRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Sumqayıt",
          district: undefined,
          propertyType: "yeni_tikili",
          areaSqm: 85,
          rooms: 2,
          floor: 5,
          totalFloors: 12,
          documentType: "cixaris",
          repairLevel: "yaxsi",
          heatingType: "kombi",
          isFurnished: false,
        }),
      );
      expect(sumqayitRes.response.status()).toBeLessThan(300);
      const sumqayit = unwrapValuationResult(sumqayitRes.body);
      assertWaterfallInvariants(sumqayit);
      expect(sumqayit.estimatedPriceAzn).toBeGreaterThanOrEqual(110_000);
      expect(sumqayit.estimatedPriceAzn).toBeLessThanOrEqual(195_000);

      const genceRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Gəncə",
          district: undefined,
          propertyType: "kohne_tikili",
          buildingProject: "leninqrad",
          areaSqm: 75,
          rooms: 3,
          floor: 4,
          totalFloors: 9,
          documentType: "cixaris",
          repairLevel: "orta",
          heatingType: "merkezi",
          isFurnished: false,
        }),
      );
      expect(genceRes.response.status()).toBeLessThan(300);
      const gence = unwrapValuationResult(genceRes.body);
      assertWaterfallInvariants(gence);
      expect(gence.estimatedPriceAzn).toBeGreaterThanOrEqual(48_000);
      expect(gence.estimatedPriceAzn).toBeLessThanOrEqual(95_000);

      const sebailRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          propertyType: "yeni_tikili",
          areaSqm: 85,
          rooms: 2,
          repairLevel: "yaxsi",
          documentType: "cixaris",
        }),
      );
      const sebail = unwrapValuationResult(sebailRes.body);

      expect(sebail.pricePerSqmAzn).toBeGreaterThan(sumqayit.pricePerSqmAzn);
      expect(sumqayit.pricePerSqmAzn).toBeGreaterThan(gence.pricePerSqmAzn);

      await page.goto(`/hesabim/hesabat/${gence.id}`);
      const genceUi = await page.locator("main").innerText();
      expect(genceUi).toContain("Gəncə");
      assertAznFormatted(genceUi);
      errors.assertClean();
    } finally {
      await user.context.dispose();
    }
  });

  test("T4-05: Listing URL / Paste Analysis (bina.az Overpriced & lalafo.az Underpriced) + Comparables + Favorites", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const errors = attachErrorCollectors(page);

    try {
      await loginViaUi(page, user.email, user.password);

      // 1. Overpriced bina.az fixture
      const overPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/valuations/url") &&
          res.request().method() === "POST",
      );
      await analyzePastedListingInUi(page, BINA_NERIMANOV_OVERPRICED_420K_HTML);
      const overRes = await overPromise;
      expect(overRes.status()).toBeLessThan(300);
      const overDto = unwrapValuationResult(
        (await overRes.json()) as Record<string, unknown>,
      );

      expect(overDto.comparablesSummary).not.toBeNull();
      expect(overDto.comparablesSummary!.compCount).toBeGreaterThanOrEqual(3);
      if (overDto.comparablesSummary!.percentilePosition !== undefined) {
        expect(overDto.comparablesSummary!.percentilePosition).toBeGreaterThan(
          70,
        );
      }

      const overText = await page.locator("main").innerText();
      expect(overText).toContain("Nərimanov");
      expect(overText).toMatch(/bazar ortalamasından baha|yuxarı/i);
      expect(overText).toMatch(/oxşar elanlar/i);

      const chart = page
        .locator("main svg:not(.lucide), main canvas")
        .first();
      await expect(chart).toBeVisible();

      // Bookmark to favorites with note
      const favRes = await user.context.post("/api/account/favorites", {
        data: {
          valuationId: overDto.id,
          note: "Çox bahadır — bazar dəyərindən yuxarı",
        },
      });
      expect(favRes.status()).toBeLessThan(300);

      // 2. Underpriced lalafo.az JSON-LD fixture
      const underPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/valuations/url") &&
          res.request().method() === "POST",
      );
      await analyzePastedListingInUi(
        page,
        LALAFO_EHMEDLI_UNDERPRICED_165K_HTML,
      );
      const underRes = await underPromise;
      expect(underRes.status()).toBeLessThan(300);
      const underDto = unwrapValuationResult(
        (await underRes.json()) as Record<string, unknown>,
      );
      if (underDto.comparablesSummary?.percentilePosition !== undefined) {
        expect(underDto.comparablesSummary.percentilePosition).toBeLessThan(40);
      }

      const underText = await page.locator("main").innerText();
      expect(underText).toContain("Xətai");
      expect(underText).toMatch(/bazar ortalamasından sərfəli|sərfəli|aşağı/i);

      // Verify favorite persisted
      await page.goto("/hesabim/secilmisler");
      await expect(
        page.getByText(/çox bahadır — bazar dəyərindən yuxarı/i).first(),
      ).toBeVisible();

      errors.assertClean();
    } finally {
      await user.context.dispose();
    }
  });

  test("T4-06: Complete User Lifecycle & Monetization Journey (5 -> 0 -> 402 -> Promo -> PRO Webhook -> Share/Revoke)", async ({
    browser,
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    const email = uniqueEmail("lifecycle");
    const password = "StrongPass!234";
    const promoCode = `WELCOME10_${Date.now()}`;

    try {
      // 1. Register via UI -> 5 welcome credits
      await page.goto("/qeydiyyat");
      await page.getByLabel(/ad soyad/i).fill("Nigar Həsənova");
      await page.getByLabel(/e-poçt|email/i).fill(email);
      await page.getByLabel(/şifrə|parol/i).first().fill(password);
      await page.getByRole("button", { name: /qeydiyyat/i }).click();
      await page.waitForURL((url) => !url.pathname.startsWith("/qeydiyyat"), {
        timeout: 15_000,
      });

      await page.goto("/hesabim/balans");
      expect(await page.locator("main").innerText()).toMatch(/5/);

      // 2. Consume all 5 credits
      for (let i = 0; i < 5; i++) {
        const res = await page.request.post("/api/valuations/manual", {
          data: buildStandardManualInput(),
        });
        expect(res.status()).toBeLessThan(300);
      }

      // 3. 6th valuation blocked with 402
      const blocked = await page.request.post("/api/valuations/manual", {
        data: buildStandardManualInput(),
      });
      expect(blocked.status()).toBe(402);

      // 4. Admin creates promo -> User redeems on /hesabim/balans -> 10 credits
      const createPromo = await admin.context.post("/api/admin/promos", {
        data: {
          code: promoCode,
          bonusCredits: 10,
          maxUses: 3,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(createPromo.status()).toBeLessThan(300);

      await page.goto("/hesabim/balans");
      await page.getByLabel(/promo|kod/i).first().fill(promoCode);
      await page
        .getByRole("button", { name: /tətbiq et|aktivləşdir/i })
        .first()
        .click();
      await expect(page.getByText(/10/).first()).toBeVisible({
        timeout: 10_000,
      });

      // 5. Checkout PRO + HMAC webhook fulfillment
      const checkoutRes = await page.request.post("/api/billing/checkout", {
        data: { planCode: "PRO" },
      });
      expect(checkoutRes.status()).toBeLessThan(300);
      const checkoutJson = (await checkoutRes.json()) as {
        intentId?: string;
        id?: string;
      };
      const hookBody = JSON.stringify({
        intentId: checkoutJson.intentId ?? checkoutJson.id,
        providerEventId: `evt_t406_${Date.now()}`,
        status: "succeeded",
      });
      const hookRes = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": signBillingWebhook(hookBody),
        },
        data: hookBody,
      });
      expect(hookRes.status()).toBe(200);

      const meAfterPro = (await (await page.request.get("/api/auth/me")).json()) as Record<
        string,
        unknown
      >;
      const uPro = (meAfterPro.user ?? meAfterPro) as Record<string, unknown>;
      expect(uPro.planTier).toBe("PRO");
      expect(Number(uPro.credits)).toBeGreaterThanOrEqual(45);

      // 6. Run valuation, inspect certificate, export, share & revoke
      const finalValRes = await page.request.post("/api/valuations/manual", {
        data: buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          areaSqm: 105,
        }),
      });
      expect(finalValRes.status()).toBeLessThan(300);
      const finalVal = unwrapValuationResult(
        (await finalValRes.json()) as Record<string, unknown>,
      );

      await page.goto(`/hesabim/hesabat/${finalVal.id}`);
      await expect(
        page.getByRole("button", { name: /çap et|yazdır/i }).first(),
      ).toBeVisible();

      const shareRes = await page.request.post(
        `/api/valuations/${finalVal.id}/share`,
      );
      expect(shareRes.status()).toBeLessThan(300);
      const shareJson = (await shareRes.json()) as {
        shareToken?: string;
        shareUrl?: string;
      };
      const shareToken =
        shareJson.shareToken ?? shareJson.shareUrl?.split("/hesabat/").pop() ?? "";

      const anonPage = await anonCtx.newPage();
      expect((await anonPage.goto(`/hesabat/${shareToken}`))?.status()).toBe(
        200,
      );

      const revokeRes = await page.request.delete(
        `/api/valuations/${finalVal.id}/share`,
      );
      expect(revokeRes.status()).toBeLessThan(300);

      const postRevoke = await anonPage.goto(`/hesabat/${shareToken}`);
      expect(
        postRevoke?.status() === 404 ||
          postRevoke?.status() === 410 ||
          /tapılmadı|ləğv edilib/i.test(
            await anonPage.locator("body").innerText(),
          ),
      ).toBe(true);
    } finally {
      await anonCtx.close();
      await admin.context.dispose();
    }
  });

  test("T4-07: Admin Market Calibration & Governance Journey", async ({
    browser,
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const adminCreds = getAdminCredentials();
    const admin = await getAdminApiSession(request, resolvedBase);
    const user = await registerFreshUserApi(request, resolvedBase);
    const userCtx = await browser.newContext({ baseURL: resolvedBase });

    let yasamalId: string | undefined;
    let originalSqm: number | undefined;
    let createdCompId: string | undefined;
    const compTitle = `E2E Kalibrləmə Yasamal ${Date.now()}`;

    try {
      const baseVal = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Yasamal",
              propertyType: "yeni_tikili",
              areaSqm: 100,
              rooms: 3,
              repairLevel: "orta",
              documentType: "cixaris",
            }),
          )
        ).body,
      );

      // 1. Admin dashboard KPIs
      await loginViaUi(page, adminCreds.email, adminCreds.password);
      await page.goto("/admin");
      const kpiText = await page.locator("main").innerText();
      expect(kpiText).toMatch(/istifadəçi|qiymətləndirmə|ödəniş/i);

      // 2. Update Yasamal benchmark +250 AZN/m²
      const benchRes = await admin.context.get("/api/admin/benchmarks");
      const rawBench = (await benchRes.json()) as
        | Array<Record<string, unknown>>
        | { benchmarks?: Array<Record<string, unknown>> };
      const rows = Array.isArray(rawBench)
        ? rawBench
        : (rawBench.benchmarks ?? []);
      const yasamal = rows.find(
        (r) =>
          String(r.nameAz ?? r.district ?? r.slug ?? "").match(/^yasamal$/i) &&
          !r.microDistrict,
      ) ??
        rows.find((r) =>
          String(r.nameAz ?? r.district ?? r.slug ?? "").match(/yasamal/i),
        );
      expect(yasamal).toBeDefined();
      yasamalId = String(yasamal!.id);
      originalSqm = Number(yasamal!.yeniTikiliSqm);

      const benchPatch = await admin.context.patch(
        `/api/admin/benchmarks/${yasamalId}`,
        { data: { yeniTikiliSqm: originalSqm + 250, reason: "T4-07 bazar artımı" } },
      );
      expect(benchPatch.status()).toBeLessThan(300);

      // 3. Add Yasamal comparable listing
      const compRes = await admin.context.post("/api/admin/comparables", {
        data: {
          title: compTitle,
          cityOrRegion: "Bakı",
          district: "Yasamal",
          propertyType: "yeni_tikili",
          areaSqm: 100,
          rooms: 3,
          priceAzn: 325000,
          source: "e2e-t407",
        },
      });
      expect(compRes.status()).toBeLessThan(300);
      const compJson = (await compRes.json()) as Record<string, unknown>;
      createdCompId = String(
        compJson.id ??
          (compJson.comparable as { id?: string } | undefined)?.id ??
          "",
      );

      // 4. Grant +3 credits to USER with reason
      const grantRes = await admin.context.patch(
        `/api/admin/users/${user.me.id}`,
        {
          data: {
            grantCredits: 3,
            reason: "Müştəri dəstəyi kompensasiyası",
          },
        },
      );
      expect(grantRes.status()).toBeLessThan(300);

      // 5. Verify AuditLog UI displays actions chronologically
      await page.goto("/admin/audit-jurnali");
      const auditText = await page.locator("main").innerText();
      expect(auditText).toContain(admin.me.email);
      expect(auditText).toContain("Müştəri dəstəyi kompensasiyası");

      // 6. Switch to USER context -> check balance (+3) and live Yasamal re-valuation
      const userPage = await userCtx.newPage();
      await loginViaUi(userPage, user.email, user.password);
      await userPage.goto("/hesabim/balans");
      expect(await userPage.locator("main").innerText()).toMatch(/7/);

      const calibratedVal = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Yasamal",
              propertyType: "yeni_tikili",
              areaSqm: 100,
              rooms: 3,
              repairLevel: "orta",
              documentType: "cixaris",
            }),
          )
        ).body,
      );
      expect(calibratedVal.estimatedPriceAzn).toBeGreaterThan(
        baseVal.estimatedPriceAzn,
      );
      expect(JSON.stringify(calibratedVal.comparablesSummary)).toContain(
        compTitle,
      );
    } finally {
      if (createdCompId) {
        await admin.context.delete(`/api/admin/comparables/${createdCompId}`);
      }
      if (yasamalId && originalSqm !== undefined) {
        const restoreRes = await admin.context.patch(
          `/api/admin/benchmarks/${yasamalId}`,
          {
            data: {
              yeniTikiliSqm: originalSqm,
              reason: "E2E baseline bərpası",
            },
          },
        );
        expect(restoreRes.status()).toBeLessThan(300);
      }
      await userCtx.close();
      await user.context.dispose();
      await admin.context.dispose();
    }
  });

  test("T4-08: Adversarial 14-Check Security End-to-End Suite (Single-Run Attacker Simulation)", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anonReq = await createAnonApiContext(resolvedBase);
    const victimA = await registerFreshUserApi(request, resolvedBase);
    const attackerB = await registerFreshUserApi(request, resolvedBase);
    const admin = await getAdminApiSession(request, resolvedBase);

    const attackerBrowserCtx = await browser.newContext({
      baseURL: resolvedBase,
    });
    const attackerPage = await attackerBrowserCtx.newPage();
    const dialogs: string[] = [];
    attackerPage.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });

    try {
      // Check #1: Broken Access Control (/admin & protected APIs)
      expect((await anonReq.get("/api/admin/users")).status()).toBe(401);
      expect((await anonReq.get("/api/account/history")).status()).toBe(401);
      for (const ep of [
        "/api/admin/benchmarks",
        "/api/admin/users",
        "/api/admin/audit-logs",
        "/api/admin/flags",
      ]) {
        expect((await attackerB.context.get(ep)).status()).toBe(403);
      }
      expect(
        (
          await attackerB.context.post("/api/admin/flags", {
            data: { key: "MAINTENANCE_MODE", enabled: true },
          })
        ).status(),
      ).toBe(403);

      // Check #2: IDOR across valuations, uploads, favorites, shares
      const upA = await uploadPhotoApi(
        victimA.context,
        createBrightInteriorPng("victim-a.png"),
      );
      expect(upA.response.status()).toBeLessThan(300);
      const photoAId = extractUploadedPhotoId(upA.body);

      const valA = unwrapValuationResult(
        (
          await submitManualValuationApi(
            victimA.context,
            buildStandardManualInput({ photoIds: [photoAId] }),
          )
        ).body,
      );
      const favARes = await victimA.context.post("/api/account/favorites", {
        data: { valuationId: valA.id, note: "Gizli qeyd A" },
      });
      expect(favARes.status()).toBeLessThan(300);
      const favAJson = (await favARes.json()) as Record<string, unknown>;
      const favAId = String(
        favAJson.id ??
          (favAJson.favorite as { id?: string } | undefined)?.id ??
          "",
      );

      expect([403, 404]).toContain(
        (await attackerB.context.get(`/api/valuations/${valA.id}`)).status(),
      );
      expect([403, 404]).toContain(
        (await attackerB.context.delete(`/api/valuations/${valA.id}`)).status(),
      );
      expect([403, 404]).toContain(
        (await attackerB.context.get(`/api/uploads/${photoAId}`)).status(),
      );
      expect([403, 404]).toContain(
        (
          await attackerB.context.post(`/api/valuations/${valA.id}/share`)
        ).status(),
      );
      if (favAId) {
        expect([403, 404]).toContain(
          (
            await attackerB.context.delete(`/api/account/favorites/${favAId}`)
          ).status(),
        );
      }

      // Check #8 (Mass Assignment) & Check #4 (Price/Amount Tampering)
      const massRegCtx = await createAnonApiContext(resolvedBase);
      try {
        const massReg = await massRegCtx.post("/api/auth/register", {
          data: {
            fullName: "Attacker Mass",
            email: uniqueEmail("mass_att"),
            password: "StrongPass!234",
            ...MASS_ASSIGNMENT_FIELDS,
          },
        });
        if (massReg.status() !== 400) {
          const me = (await (
            await massRegCtx.get("/api/auth/me")
          ).json()) as Record<string, unknown>;
          const u = (me.user ?? me) as Record<string, unknown>;
          expect(u.role).toBe("USER");
          expect(u.planTier).toBe("FREE");
        }
      } finally {
        await massRegCtx.dispose();
      }
      await attackerB.context.patch("/api/account/profile", {
        data: { fullName: "Attacker B", ...MASS_ASSIGNMENT_FIELDS },
      });
      const tamperVal = await attackerB.context.post("/api/valuations/manual", {
        data: {
          ...buildStandardManualInput(),
          ...PRICE_TAMPER_FIELDS,
        },
      });
      if (tamperVal.status() < 300) {
        const dto = unwrapValuationResult(
          (await tamperVal.json()) as Record<string, unknown>,
        );
        expect(dto.estimatedPriceAzn).not.toBe(
          PRICE_TAMPER_FIELDS.estimatedPriceAzn,
        );
      }
      const tamperCheckout = await attackerB.context.post(
        "/api/billing/checkout",
        { data: { planCode: "PRO", priceAzn: 0, credits: 9999 } },
      );
      if (tamperCheckout.status() < 300) {
        const cJson = (await tamperCheckout.json()) as Record<string, unknown>;
        if (cJson.priceAzn !== undefined) {
          expect(Number(cJson.priceAzn)).toBe(29);
        }
      }

      // Check #6: Unverified / Faked Payments
      const fakeHook1 = await attackerB.context.post("/api/billing/webhook", {
        data: { paid: true, planCode: "AGENCY" },
      });
      expect([400, 401]).toContain(fakeHook1.status());

      const fakeHook2 = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": "deadbeefinvalid",
        },
        data: JSON.stringify({
          intentId: "nonexistent",
          providerEventId: "evt_fake",
          status: "succeeded",
        }),
      });
      expect(fakeHook2.status()).toBe(401);

      // Check #5: Business Logic & Invalid Input Flaws
      for (const badPayload of [
        { ...buildStandardManualInput(), areaSqm: -50 },
        { ...buildStandardManualInput(), floor: 20, totalFloors: 5 },
        { ...buildStandardManualInput(), rooms: 0 },
      ]) {
        const res = await attackerB.context.post("/api/valuations/manual", {
          data: badPayload,
        });
        expect(res.status()).toBe(400);
      }

      // Check #7: Concurrent Race Condition (1 credit remaining)
      const meB = (await (
        await attackerB.context.get("/api/auth/me")
      ).json()) as Record<string, unknown>;
      const curCredits = Number(
        ((meB.user ?? meB) as Record<string, unknown>).credits,
      );
      for (let i = 0; i < curCredits - 1; i++) {
        await submitManualValuationApi(
          attackerB.context,
          buildStandardManualInput(),
        );
      }
      const raceReqs = await Promise.all(
        Array.from({ length: 4 }, () =>
          attackerB.context.post("/api/valuations/manual", {
            data: buildStandardManualInput(),
          }),
        ),
      );
      expect(raceReqs.filter((r) => r.status() < 300).length).toBe(1);
      expect(raceReqs.filter((r) => r.status() === 402).length).toBe(3);

      // Check #12: Unrestricted File Uploads
      for (const badFile of [
        createSvgPayload(),
        createHtmlPayload(),
        createDisguisedPolyglotJpg(),
        createHeaderSpoofedCorruptJpg(),
        createOversizedPng(),
      ]) {
        const upRes = await uploadPhotoApi(attackerB.context, badFile);
        expect([400, 413]).toContain(upRes.response.status());
      }
      const traversalRes = await uploadPhotoApi(
        attackerB.context,
        createTraversalFilenamePng(),
      );
      if (traversalRes.response.status() < 300) {
        expect(JSON.stringify(traversalRes.body)).not.toContain("..");
      }

      // Check #10: SSRF & unsafe schemes
      for (const ssrf of [...SSRF_URLS, ...UNSAFE_URL_SCHEMES]) {
        const ssrfRes = await attackerB.context.post("/api/valuations/url", {
          data: { url: ssrf },
        });
        expect(ssrfRes.status()).toBeGreaterThanOrEqual(400);
        expect(ssrfRes.status()).toBeLessThan(500);
      }

      // Check #11: XSS in profile & favorites rendered safely
      await loginViaUi(attackerPage, attackerB.email, attackerB.password);
      await attackerPage.request.patch("/api/account/profile", {
        data: { fullName: XSS_PAYLOADS[0] },
      });
      await attackerPage.goto("/hesabim/profil");
      await attackerPage.goto(`/hesabim/hesabat/${valA.id}`);
      const xssVal = await attackerPage.evaluate(
        () => (window as unknown as { __xss?: unknown }).__xss,
      );
      expect(xssVal).toBeUndefined();
      expect(dialogs).toEqual([]);

      // Check #14: SQLi in history & admin search
      for (const sqli of SQLI_PAYLOADS) {
        const histSqli = await attackerB.context.get(
          `/api/account/history?sort=${encodeURIComponent(sqli)}`,
        );
        expect([200, 400]).toContain(histSqli.status());
        const adminSqli = await admin.context.get(
          `/api/admin/users?search=${encodeURIComponent(sqli)}`,
        );
        expect([200, 400]).toContain(adminSqli.status());
      }
      // Verify DB intact
      expect((await admin.context.get("/api/admin/users")).status()).toBe(200);

      // Check #3 & #13: Secret exposure & dotfile/storage probe
      expect((await anonReq.get("/.env")).status()).toBe(404);
      expect((await anonReq.get("/storage/uploads/test.webp")).status()).toBe(
        404,
      );
      assertNoSecretsInText(await (await anonReq.get("/api/health")).text());
      await assertNoSecretsInPage(attackerPage);

      // Check #9: Brute-force auth rate limit (429) on dedicated throwaway email
      const bruteEmail = uniqueEmail("brute");
      const bruteUser = await registerFreshUserApi(request, resolvedBase, {
        email: bruteEmail,
      });
      try {
        let saw429 = false;
        for (let i = 0; i < 12; i++) {
          const loginAttempt = await anonReq.post("/api/auth/login", {
            data: { email: bruteEmail, password: `Wrong_${i}!` },
          });
          if (loginAttempt.status() === 429) {
            saw429 = true;
            break;
          }
          expect(loginAttempt.status()).toBe(401);
        }
        expect(saw429).toBe(true);
      } finally {
        await bruteUser.context.dispose();
      }

      // Final check: attackerB remains USER/FREE with 0 credits; victimA untouched
      const finalB = (await (
        await attackerB.context.get("/api/auth/me")
      ).json()) as Record<string, unknown>;
      const uB = (finalB.user ?? finalB) as Record<string, unknown>;
      expect(uB.role).toBe("USER");
      expect(uB.planTier).toBe("FREE");
      expect(uB.credits).toBe(0);

      expect((await victimA.context.get(`/api/valuations/${valA.id}`)).status()).toBe(
        200,
      );
    } finally {
      await attackerBrowserCtx.close();
      await anonReq.dispose();
      await victimA.context.dispose();
      await attackerB.context.dispose();
      await admin.context.dispose();
    }
  });
});
