import { expect, test, type Page } from "@playwright/test";
import {
  BINA_AZ_OVERPRICED_HTML,
  BINA_AZ_SALE_HTML,
  LALAFO_AZ_FAIR_HTML,
  LALAFO_AZ_JSONLD_HTML,
  LALAFO_AZ_UNDERPRICED_HTML,
  RENTAL_AY_HTML,
  TAP_AZ_HTML,
  YASAMAL_COMPARABLES_HTML,
} from "./fixtures/listings";
import { startMockPortalServer } from "./fixtures/mock-portal-server";
import { buildStandardManualInput } from "./fixtures/test-data";
import {
  createAnonApiContext,
  extractUserDto,
  getAdminApiSession,
  getAdminCredentials,
  loginViaUi,
  logoutViaUi,
  readResetTokenFromTestSink,
  registerFreshUserApi,
  signBillingWebhook,
  uniqueEmail,
} from "./helpers/auth";
import {
  assertAznFormatted,
  assertAzerbaijaniUiClean,
  assertNoSecretsInPage,
  assertNoSecretsInText,
  attachErrorCollectors,
  unwrapValuationResult,
} from "./helpers/assertions";
import { navLocators, urlAnalyzerLocators } from "./helpers/locators";
import { submitManualValuationApi } from "./helpers/manual-wizard";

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
      .getByText(/təxmini bazar dəyəri|qiymətləndirmə hesabatı|kirayə elanıdır/i)
      .first(),
  ).toBeVisible({ timeout: 15_000 });
}

test.describe("F8: SSRF-Safe Listing URL Fetcher & Multi-Portal Parser @tier1 @F8", () => {
  test("T1-F8-01: bina.az OpenGraph + DOM HTML Parsing & Valuation", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, BINA_AZ_SALE_HTML);

      const text = await page.locator("main").innerText();
      expect(text).toContain("Nərimanov");
      expect(text).toMatch(/110\s*m²/);
      expect(text).toMatch(/185[\s\u00A0]?000/);
      expect(text).toMatch(/təxmini bazar dəyəri/i);
      assertAznFormatted(text);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F8-02: lalafo.az __NEXT_DATA__ + JSON-LD Priority Extraction", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, LALAFO_AZ_JSONLD_HTML);

      const text = await page.locator("main").innerText();
      expect(text).toContain("Yasamal");
      expect(text).toMatch(/75\s*m²/);
      expect(text).toMatch(/148[\s\u00A0]?000/);
      expect(text).not.toMatch(/999[\s\u00A0]?000/);
      expect(text).not.toContain("Sumqayıt");
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F8-03: tap.az-Style HTML Attribute Table Parsing", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, TAP_AZ_HTML);

      const text = await page.locator("main").innerText();
      expect(text).toContain("Xətai");
      expect(text).toMatch(/Əhmədli/i);
      expect(text).toMatch(/88\s*m²/);
      expect(text).toMatch(/142[\s\u00A0]?000/);
      assertAznFormatted(text);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F8-04: Curated Demo Portal Snapshot (Nümunə elan) Flow", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/elan-url");

      const demoBtn = page
        .getByRole("button", { name: /nümunə elan/i })
        .first();
      await expect(demoBtn).toBeVisible();
      await demoBtn.click();

      await expect(
        page.getByText(/nümunə elan\s*\(demo\)|nümunə elan/i).first(),
      ).toBeVisible();

      if (
        (await page.getByText(/təxmini bazar dəyəri/i).count()) === 0 &&
        (await urlAnalyzerLocators.analyzeBtn(page).isVisible())
      ) {
        await urlAnalyzerLocators.analyzeBtn(page).click();
      }

      await expect(
        page.getByText(/təxmini bazar dəyəri/i).first(),
      ).toBeVisible({ timeout: 15_000 });
      const text = await page.locator("main").innerText();
      expect(text).toMatch(/qiymət diapazonu|minimum|maksimum/i);
      assertAznFormatted(text);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F8-05: Rental Listing (/ay / Kirayə) Detection & Warning", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, RENTAL_AY_HTML);

      const text = await page.locator("main").innerText();
      expect(text).toMatch(/bu elan satış deyil,\s*kirayə elanıdır|kirayə elanıdır/i);
      expect(text).not.toMatch(/bazar ortalamasından sərfəli.*-99%/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F8-06: Graceful 403 Bot-Protection Fallback UI", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const mockServer = await startMockPortalServer();
    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/elan-url");

      // If E2E_FIXTURE_PORT isn't enabled on server, intercept browser API response cleanly to verify 403 fallback UX
      if (!process.env.E2E_FIXTURE_PORT) {
        await page.route("**/api/valuations/url", async (route) => {
          const postData = route.request().postDataJSON() as {
            url?: string;
            pastedHtml?: string;
            html?: string;
            rawText?: string;
          };
          if (postData?.url && !postData.pastedHtml && !postData.html && !postData.rawText) {
            await route.fulfill({
              status: 422,
              contentType: "application/json",
              body: JSON.stringify({
                fetchStatus: "BLOCKED",
                errorAz:
                  "Elan portalı avtomatik oxuma sorğusunu məhdudlaşdırdı (bot qorunması). Elan səhifəsinin mətnini/HTML-ni aşağıdakı sahəyə yapışdırın.",
              }),
            });
            return;
          }
          await route.continue();
        });
      }

      await urlAnalyzerLocators
        .urlInput(page)
        .fill(`${mockServer.url}/status-403`);
      await urlAnalyzerLocators.analyzeBtn(page).click();

      await expect(
        page.getByText(/məhdudlaşdırdı|bot qorunması|yapışdırın/i).first(),
      ).toBeVisible({ timeout: 15_000 });

      await page.unroute("**/api/valuations/url");
      await analyzePastedListingInUi(page, BINA_AZ_SALE_HTML);
      await expect(
        page.getByText(/təxmini bazar dəyəri/i).first(),
      ).toBeVisible();
    } finally {
      await mockServer.close();
      await user.context.dispose();
    }
  });
});

test.describe("F9: Comparable Listings (Oxşar elanlar) & District Chart @tier1 @F9", () => {
  test("T1-F9-01: Standard Baku Comparable Listings Matching (Oxşar elanlar)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, YASAMAL_COMPARABLES_HTML);

      const text = await page.locator("main").innerText();
      expect(text).toMatch(/oxşar elanlar/i);
      const table = page.getByRole("table").first();
      await expect(table).toBeVisible();
      const rowCount = await table.locator("tbody tr").count();
      expect(rowCount).toBeGreaterThanOrEqual(3);
      expect(rowCount).toBeLessThanOrEqual(12);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F9-02: Market Summary Strip (Min / Median / Max & Percentile)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const apiRes = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: YASAMAL_COMPARABLES_HTML },
      });
      expect(apiRes.status()).toBeLessThan(300);
      const dto = unwrapValuationResult((await apiRes.json()) as Record<string, unknown>);
      expect(dto.comparablesSummary).not.toBeNull();
      const cs = dto.comparablesSummary!;
      expect(cs.compCount).toBeGreaterThanOrEqual(3);
      expect(cs.minPricePerSqm).toBeLessThanOrEqual(cs.medianPricePerSqm);
      expect(cs.medianPricePerSqm).toBeLessThanOrEqual(cs.maxPricePerSqm);

      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, YASAMAL_COMPARABLES_HTML);
      const text = await page.locator("main").innerText();
      expect(text).toMatch(/minimum/i);
      expect(text).toMatch(/median/i);
      expect(text).toMatch(/maksimum/i);
      expect(text).toMatch(/mövqeyiniz|faiz/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F9-03: Overpriced Verdict (Bazar ortalamasından baha)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, BINA_AZ_OVERPRICED_HTML);

      const text = await page.locator("main").innerText();
      expect(text).toMatch(/bazar ortalamasından baha/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F9-04: Underpriced (sərfəli) & Fair (uyğun) Verdicts", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);

      await analyzePastedListingInUi(page, LALAFO_AZ_UNDERPRICED_HTML);
      expect(await page.locator("main").innerText()).toMatch(
        /bazar ortalamasından sərfəli/i,
      );

      await analyzePastedListingInUi(page, LALAFO_AZ_FAIR_HTML);
      expect(await page.locator("main").innerText()).toMatch(
        /bazar qiymətinə uyğun/i,
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F9-05: DistrictComparisonChart Rendering & Visibility", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const errors = attachErrorCollectors(page);
    try {
      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, YASAMAL_COMPARABLES_HTML);

      const chart = page
        .locator("main svg:not(.lucide), main canvas")
        .first();
      await expect(chart).toBeVisible();
      const box = await chart.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(200);
      expect(box!.height).toBeGreaterThan(120);

      errors.assertClean();
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F10: User Auth Flows @tier1 @F10", () => {
  test("T1-F10-01: User Registration & 5 Welcome Credits (/qeydiyyat)", async ({
    page,
  }) => {
    const email = uniqueEmail("reg");
    await page.goto("/qeydiyyat");
    await page.getByLabel(/ad soyad/i).fill("Kamran Əliyev");
    await page.getByLabel(/e-poçt|email/i).fill(email);
    await page.getByLabel(/şifrə|parol/i).first().fill("StrongPass!234");
    await page.getByRole("button", { name: /qeydiyyat/i }).click();

    await page.waitForURL((url) => !url.pathname.startsWith("/qeydiyyat"), {
      timeout: 15_000,
    });

    const meRes = await page.request.get("/api/auth/me");
    expect(meRes.status()).toBe(200);
    const meRaw = await meRes.text();
    expect(meRaw).not.toContain("passwordHash");
    const meJson = JSON.parse(meRaw) as Record<string, unknown>;
    const u = (meJson.user ?? meJson) as Record<string, unknown>;
    expect(u.role).toBe("USER");
    expect(u.planTier).toBe("FREE");
    expect(u.credits).toBe(5);

    await page.goto("/hesabim/balans");
    expect(await page.locator("main").innerText()).toMatch(/5/);
  });

  test("T1-F10-02: Login & Session Persistence Across Reload (/giris)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await expect(navLocators.account(page)).toBeVisible();

      await page.reload();
      await page.goto("/hesabim");
      expect(page.url()).toContain("/hesabim");
      await expect(
        page.getByRole("button", { name: /çıxış/i }).or(page.getByRole("link", { name: /çıxış/i })).first(),
      ).toBeVisible();
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F10-03: Logout & Server-Side Session Invalidation", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const ctx = await browser.newContext({ baseURL: resolvedBase });
    const page = await ctx.newPage();
    try {
      await loginViaUi(page, user.email, user.password);
      const cookies = await ctx.cookies();
      const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
      expect(cookieHeader.length).toBeGreaterThan(0);

      await logoutViaUi(page);

      const replayReq = await createAnonApiContext(resolvedBase, {
        Cookie: cookieHeader,
      });
      try {
        const meAfter = await replayReq.get("/api/auth/me");
        expect(meAfter.status()).toBe(401);
        const histAfter = await replayReq.get("/api/account/history");
        expect(histAfter.status()).toBe(401);
      } finally {
        await replayReq.dispose();
      }
    } finally {
      await ctx.close();
      await user.context.dispose();
    }
  });

  test("T1-F10-04: Forgot & Reset Password Flow (/sifre-sifirla)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const oldPassword = "OldStrongPass!234";
    const newPassword = "NewStrongPass!567";
    const user = await registerFreshUserApi(request, resolvedBase, {
      password: oldPassword,
    });

    try {
      await page.goto("/sifre-sifirla");
      await page.getByLabel(/e-poçt|email/i).fill(user.email);
      await page.getByRole("button", { name: /göndər|sıfırla/i }).first().click();
      await expect(
        page.getByText(/göndərildi|e-poçt|təlimat/i).first(),
      ).toBeVisible({ timeout: 10_000 });

      const token = readResetTokenFromTestSink(user.email);
      if (token) {
        const resetRes = await request.post("/api/auth/reset-password", {
          data: { token, password: newPassword },
        });
        expect(resetRes.status()).toBe(200);

        const oldLogin = await request.post("/api/auth/login", {
          data: { email: user.email, password: oldPassword },
        });
        expect(oldLogin.status()).toBe(401);

        const newLogin = await request.post("/api/auth/login", {
          data: { email: user.email, password: newPassword },
        });
        expect(newLogin.status()).toBe(200);
      } else {
        // Verify invalid token is strictly rejected cleanly when dev log sink is absent
        const badReset = await request.post("/api/auth/reset-password", {
          data: { token: "nonexistent-e2e-token-12345", password: newPassword },
        });
        expect([400, 401]).toContain(badReset.status());
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F10-05: Unauthenticated Protected Route & API Guard", async ({
    browser,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anonReq = await createAnonApiContext(resolvedBase);
    try {
      expect((await anonReq.get("/api/account/history")).status()).toBe(401);
      expect((await anonReq.get("/api/auth/me")).status()).toBe(401);
    } finally {
      await anonReq.dispose();
    }

    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    const page = await anonCtx.newPage();
    try {
      for (const route of [
        "/hesabim",
        "/hesabim/profil",
        "/hesabim/secilmisler",
        "/hesabim/balans",
      ]) {
        await page.goto(route);
        expect(page.url()).toContain("/giris");
      }
    } finally {
      await anonCtx.close();
    }
  });
});

test.describe("F11: Account Portal, History, Favorites & Certificates @tier1 @F11", () => {
  test("T1-F11-01: Valuation History Filtering & Allowlisted Sorting (/hesabim)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          areaSqm: 110,
        }),
      );
      await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Gəncə",
          district: undefined,
          propertyType: "heyet_evi",
          areaSqm: 140,
          landSot: 4,
          floor: undefined,
          totalFloors: undefined,
        }),
      );

      await loginViaUi(page, user.email, user.password);
      await page.goto("/hesabim");
      const initialText = await page.locator("main").innerText();
      expect(initialText).toContain("Səbail");
      expect(initialText).toContain("Gəncə");

      const sortedRes = await user.context.get(
        "/api/account/history?sort=estimatedPriceAzn&dir=asc&city=Gəncə",
      );
      expect(sortedRes.status()).toBe(200);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F11-02: Profile Update Persistence (/hesabim/profil)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      await page.goto("/hesabim/profil");

      const nameInput = page.getByLabel(/ad soyad/i).first();
      await nameInput.fill("Aysel Məmmədova");
      await page.getByRole("button", { name: /yadda saxla|yenilə/i }).first().click();
      await expect(
        page.getByText(/yeniləndi|yadda saxlanıldı|uğurla/i).first(),
      ).toBeVisible({ timeout: 10_000 });

      await page.reload();
      await expect(page.getByLabel(/ad soyad/i).first()).toHaveValue(
        "Aysel Məmmədova",
      );

      const profileRes = await user.context.get("/api/account/profile");
      expect(profileRes.status()).toBe(200);
      expect(await profileRes.text()).toContain("Aysel Məmmədova");
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F11-03: Favorites (Seçilmişlər) Bookmark, Notes & Delete (/hesabim/secilmisler)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );

      const favRes = await user.context.post("/api/account/favorites", {
        data: {
          valuationId: val.id,
          note: "Bank ipotekası üçün uyğundur",
        },
      });
      expect(favRes.status()).toBeLessThan(300);

      await loginViaUi(page, user.email, user.password);
      await page.goto("/hesabim/secilmisler");
      await expect(
        page.getByText(/bank ipotekası üçün uyğundur/i).first(),
      ).toBeVisible();

      const delBtn = page
        .getByRole("button", { name: /sil|çıxar/i })
        .first();
      await delBtn.click();
      await page.reload();
      expect(await page.locator("main").innerText()).not.toContain(
        "Bank ipotekası üçün uyğundur",
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F11-04: Printable Valuation Certificate (/hesabim/hesabat/[id])", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const val = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({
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
          )
        ).body,
      );

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${val.id}`);
      const text = await page.locator("main").innerText();
      expect(text).toMatch(/qiymətləndirmə hesabatı/i);
      expect(text).toMatch(/məlumatlandırma|ekspertiza/i);
      assertAznFormatted(text);
      await expect(
        page.getByRole("button", { name: /çap et|yazdır/i }).first(),
      ).toBeVisible();
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F11-05: Shareable Certificate Creation & Public View (/hesabat/[shareToken])", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    try {
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      const shareRes = await user.context.post(
        `/api/valuations/${val.id}/share`,
      );
      expect(shareRes.status()).toBeLessThan(300);
      const shareBody = (await shareRes.json()) as {
        shareToken?: string;
        shareUrl?: string;
      };
      const token =
        shareBody.shareToken ??
        shareBody.shareUrl?.split("/hesabat/").pop() ??
        "";
      expect(token.length).toBeGreaterThan(6);

      const page = await anonCtx.newPage();
      await page.goto(`/hesabat/${token}`);
      const text = await page.locator("main").innerText();
      assertAznFormatted(text);
      expect(text).toMatch(/məlumatlandırma/i);
      expect(await page.content()).not.toContain(user.email);
      await assertNoSecretsInPage(page);
    } finally {
      await anonCtx.close();
      await user.context.dispose();
    }
  });

  test("T1-F11-06: Share Token Revocation & Valuation Deletion", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    try {
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      const shareRes = await user.context.post(
        `/api/valuations/${val.id}/share`,
      );
      const shareBody = (await shareRes.json()) as { shareToken?: string };
      const token = shareBody.shareToken ?? "";

      const revokeRes = await user.context.delete(
        `/api/valuations/${val.id}/share`,
      );
      expect(revokeRes.status()).toBeLessThan(300);

      const page = await anonCtx.newPage();
      const visited = await page.goto(`/hesabat/${token}`);
      expect(
        visited?.status() === 404 ||
          /tapılmadı|ləğv edilib/i.test(await page.locator("body").innerText()),
      ).toBe(true);

      const delRes = await user.context.delete(`/api/valuations/${val.id}`);
      expect(delRes.status()).toBeLessThan(300);

      const getAfter = await user.context.get(`/api/valuations/${val.id}`);
      expect(getAfter.status()).toBe(404);
    } finally {
      await anonCtx.close();
      await user.context.dispose();
    }
  });
});

test.describe("F12: Role-Restricted Admin Panel @tier1 @F12", () => {
  test("T1-F12-01: Admin Dashboard KPIs (/admin)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const adminCreds = getAdminCredentials();
    const adminApi = await getAdminApiSession(request, resolvedBase);
    try {
      await loginViaUi(page, adminCreds.email, adminCreds.password);
      await page.goto("/admin");
      const text = await page.locator("body").innerText();
      expect(text).toMatch(/bazar qiymətləri/i);
      expect(text).toMatch(/müqayisəli elanlar/i);
      expect(text).toMatch(/istifadəçilər/i);
      expect(text).toMatch(/monetizasiya/i);
      expect(text).toMatch(/audit jurnalı/i);
      expect(text).toMatch(/sistem/i);
    } finally {
      await adminApi.context.dispose();
    }
  });

  test("T1-F12-02: District Benchmark CRUD (/admin/bazar-qiymetleri)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    let targetId: string | undefined;
    let originalSqm: number | undefined;
    try {
      const listRes = await admin.context.get("/api/admin/benchmarks");
      expect(listRes.status()).toBe(200);
      const listJson = (await listRes.json()) as
        | Array<Record<string, unknown>>
        | { benchmarks?: Array<Record<string, unknown>> };
      const rows = Array.isArray(listJson)
        ? listJson
        : (listJson.benchmarks ?? []);
      const pirallahi = rows.find((r) =>
        String(r.nameAz ?? r.district ?? r.slug ?? "").match(/pirallahı|pirallahi/i),
      );
      expect(pirallahi).toBeDefined();
      targetId = String(pirallahi!.id);
      originalSqm = Number(pirallahi!.yeniTikiliSqm);

      const patchRes = await admin.context.patch(
        `/api/admin/benchmarks/${targetId}`,
        { data: { yeniTikiliSqm: originalSqm + 50 } },
      );
      expect(patchRes.status()).toBeLessThan(300);

      const afterList = await admin.context.get("/api/admin/benchmarks");
      expect(await afterList.text()).toContain(String(originalSqm + 50));
    } finally {
      if (targetId && originalSqm !== undefined) {
        await admin.context.patch(`/api/admin/benchmarks/${targetId}`, {
          data: { yeniTikiliSqm: originalSqm },
        });
      }
      await admin.context.dispose();
    }
  });

  test("T1-F12-03: Comparable Listings CRUD (/admin/muqayiseli-elanlar)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    let createdId: string | undefined;
    try {
      const createRes = await admin.context.post("/api/admin/comparables", {
        data: {
          title: `E2E Xəzər Elan ${Date.now()}`,
          cityOrRegion: "Bakı",
          district: "Xəzər",
          propertyType: "yeni_tikili",
          areaSqm: 95,
          rooms: 3,
          priceAzn: 175000,
          source: "e2e",
        },
      });
      expect(createRes.status()).toBeLessThan(300);
      const createdJson = (await createRes.json()) as Record<string, unknown>;
      createdId = String(
        createdJson.id ??
          (createdJson.comparable as { id?: string } | undefined)?.id ??
          "",
      );
      expect(createdId.length).toBeGreaterThan(0);

      const patchRes = await admin.context.patch(
        `/api/admin/comparables/${createdId}`,
        { data: { priceAzn: 180000 } },
      );
      expect(patchRes.status()).toBeLessThan(300);

      const delRes = await admin.context.delete(
        `/api/admin/comparables/${createdId}`,
      );
      expect(delRes.status()).toBeLessThan(300);
      createdId = undefined;
    } finally {
      if (createdId) {
        await admin.context.delete(`/api/admin/comparables/${createdId}`);
      }
      await admin.context.dispose();
    }
  });

  test("T1-F12-04: User Management & Credit Grant (/admin/istifadeciler)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const userA = await registerFreshUserApi(request, resolvedBase);
    try {
      const grantRes = await admin.context.patch(
        `/api/admin/users/${userA.me.id}`,
        {
          data: {
            grantCredits: 10,
            reason: "E2E admin bonus",
          },
        },
      );
      expect(grantRes.status()).toBeLessThan(300);

      await loginViaUi(page, userA.email, userA.password);
      await page.goto("/hesabim/balans");
      const text = await page.locator("main").innerText();
      expect(text).toMatch(/\b15\b/);

      const meRes = await userA.context.get("/api/auth/me");
      expect(meRes.status()).toBe(200);
      expect(extractUserDto(await meRes.json()).credits).toBe(15);
    } finally {
      await userA.context.dispose();
      await admin.context.dispose();
    }
  });

  test("T1-F12-05: Promo Creation & Payment Intents View (/admin/monetizasiya)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const adminCreds = getAdminCredentials();
    const admin = await getAdminApiSession(request, resolvedBase);
    const code = `E2ETEST_${Date.now()}`;
    try {
      const createPromo = await admin.context.post("/api/admin/promos", {
        data: {
          code,
          bonusCredits: 3,
          maxUses: 5,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(createPromo.status()).toBeLessThan(300);

      await loginViaUi(page, adminCreds.email, adminCreds.password);
      await page.goto("/admin/monetizasiya");
      expect(await page.locator("main").innerText()).toContain(code);
    } finally {
      await admin.context.dispose();
    }
  });

  test("T1-F12-06: Audit Log Viewer & Feature Flags (/admin/audit-jurnali, /admin/sistem)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const adminCreds = getAdminCredentials();
    const admin = await getAdminApiSession(request, resolvedBase);
    try {
      await loginViaUi(page, adminCreds.email, adminCreds.password);

      await page.goto("/admin/audit-jurnali");
      const auditText = await page.locator("main").innerText();
      expect(auditText.length).toBeGreaterThan(20);
      expect(
        await page
          .locator("main")
          .getByRole("button", { name: /sil|redaktə/i })
          .count(),
      ).toBe(0);

      await page.goto("/admin/sistem");
      const sysText = await page.locator("main").innerText();
      expect(sysText).toMatch(/sağlam|aktiv|db|verilənlər bazası/i);

      const flagsRes = await admin.context.get("/api/admin/flags");
      expect(flagsRes.status()).toBe(200);
    } finally {
      await admin.context.dispose();
    }
  });
});

test.describe("F13: Monetization Groundwork @tier1 @F13", () => {
  test("T1-F13-01: Plans Matrix Page (/paketler)", async ({
    page,
    request,
  }) => {
    const plansRes = await request.get("/api/billing/plans");
    expect(plansRes.status()).toBe(200);

    await page.goto("/paketler");
    const text = await page.locator("main").innerText();
    expect(text).toMatch(/pulsuz/i);
    expect(text).toMatch(/pro/i);
    expect(text).toMatch(/agentlik/i);
    assertAznFormatted(text);
  });

  test("T1-F13-02: Balance & Credit Ledger Accuracy (/hesabim/balans)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const valRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput(),
      );
      expect(valRes.response.status()).toBeLessThan(300);

      const meRes = await user.context.get("/api/auth/me");
      expect(meRes.status()).toBe(200);
      expect(extractUserDto(await meRes.json()).credits).toBe(4);

      await loginViaUi(page, user.email, user.password);
      await page.goto("/hesabim/balans");
      const text = await page.locator("main").innerText();
      expect(text).toMatch(/\b4\b/);
      expect(text).toMatch(/pulsuz/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F13-03: Active Promo Code Redemption", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const user = await registerFreshUserApi(request, resolvedBase);
    const code = `PROMO5_${Date.now()}`;
    try {
      const pRes = await admin.context.post("/api/admin/promos", {
        data: {
          code,
          bonusCredits: 5,
          maxUses: 3,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(pRes.status()).toBeLessThan(300);

      await loginViaUi(page, user.email, user.password);
      await page.goto("/hesabim/balans");
      await page.getByLabel(/promo|kod/i).first().fill(code);
      await page
        .getByRole("button", { name: /tətbiq et|aktivləşdir/i })
        .first()
        .click();

      await expect(page.getByText(/10/).first()).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await user.context.dispose();
      await admin.context.dispose();
    }
  });

  test("T1-F13-04: Server-Authoritative Checkout + Signed HMAC Webhook Fulfillment", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const checkoutRes = await user.context.post("/api/billing/checkout", {
        data: { planCode: "PRO" },
      });
      expect(checkoutRes.status()).toBeLessThan(300);
      const checkoutBody = (await checkoutRes.json()) as {
        intentId?: string;
        id?: string;
      };
      const intentId = checkoutBody.intentId ?? checkoutBody.id;
      expect(intentId).toBeTruthy();

      const payload = JSON.stringify({
        intentId,
        providerEventId: `evt_e2e_${Date.now()}`,
        status: "succeeded",
      });
      const sig = signBillingWebhook(payload);

      const hookRes = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": sig,
        },
        data: payload,
      });
      expect(hookRes.status()).toBe(200);

      const meRes = await user.context.get("/api/auth/me");
      const meJson = (await meRes.json()) as Record<string, unknown>;
      const u = (meJson.user ?? meJson) as Record<string, unknown>;
      expect(u.planTier).toBe("PRO");
      expect(Number(u.credits)).toBeGreaterThan(5);
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F13-05: Agency API Key Creation, One-Time Secret Display & Revocation", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      // Upgrade user to AGENCY via signed webhook
      const checkoutRes = await user.context.post("/api/billing/checkout", {
        data: { planCode: "AGENCY" },
      });
      expect(checkoutRes.status()).toBeLessThan(300);
      const checkoutBody = (await checkoutRes.json()) as {
        intentId?: string;
        id?: string;
      };
      const payload = JSON.stringify({
        intentId: checkoutBody.intentId ?? checkoutBody.id,
        providerEventId: `evt_agency_${Date.now()}`,
        status: "succeeded",
      });
      const hookRes = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": signBillingWebhook(payload),
        },
        data: payload,
      });
      expect(hookRes.status()).toBe(200);

      const createKeyRes = await user.context.post("/api/billing/api-keys", {
        data: { name: "E2E Agency Key" },
      });
      expect(createKeyRes.status()).toBeLessThan(300);
      const keyBody = (await createKeyRes.json()) as {
        id?: string;
        apiKey?: string;
        key?: string;
        secretKey?: string;
      };
      const plaintextKey = keyBody.apiKey ?? keyBody.key ?? keyBody.secretKey;
      expect(plaintextKey).toBeTruthy();

      const listRes = await user.context.get("/api/billing/api-keys");
      expect(listRes.status()).toBe(200);
      const listRaw = await listRes.text();
      expect(listRaw).not.toContain(plaintextKey!);

      if (keyBody.id) {
        const delKey = await user.context.delete(
          `/api/billing/api-keys/${keyBody.id}`,
        );
        expect(delKey.status()).toBeLessThan(300);
      }
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F14: Deploy-Readiness & System Health @tier1 @F14", () => {
  test("T1-F14-01: Live /api/health DB & Storage Verification", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const text = await res.text();
    assertNoSecretsInText(text);
    const json = JSON.parse(text) as Record<string, unknown>;
    expect(json.status).toBe("ok");
    expect(json.db).toBeTruthy();
    expect(json.storage).toBeTruthy();
  });

  test("T1-F14-02: Security Response Headers Audit", async ({ request }) => {
    for (const path of ["/", "/giris", "/api/health"]) {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const headers = res.headers();
      expect(headers["x-content-type-options"]?.toLowerCase()).toBe("nosniff");
      const hasFrameGuard =
        Boolean(headers["x-frame-options"]) ||
        Boolean(headers["content-security-policy"]?.includes("frame-ancestors"));
      expect(hasFrameGuard).toBe(true);
      expect(headers["referrer-policy"]).toBeTruthy();
    }
  });

  test("T1-F14-03: Branded Azerbaijani 404 Page", async ({ page }) => {
    const res = await page.goto("/nonexistent-route-e2e-404");
    expect(res?.status()).toBe(404);
    const text = await page.locator("body").innerText();
    expect(text).toMatch(/tapılmadı|404/i);
    assertNoSecretsInText(text);
    await expect(page.getByRole("link", { name: /ana səhifə/i }).first()).toBeVisible();
  });

  test("T1-F14-04: Malformed API Input Error Hygiene", async ({ request }) => {
    for (const ep of ["/api/auth/login", "/api/valuations/manual"]) {
      const res = await request.post(ep, {
        headers: { "content-type": "application/json" },
        data: "{bad json",
      });
      expect([400, 401]).toContain(res.status());
      const body = await res.text();
      assertNoSecretsInText(body);
      expect(body).not.toMatch(/SELECT |INSERT |sqlite|SyntaxError/i);
    }
  });

  test("T1-F14-05: Zero Secrets in Client JS, DOM, Storage & Network", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      for (const route of [
        "/",
        "/qiymetlendirme/manual",
        "/qiymetlendirme/elan-url",
        "/paketler",
        "/hesabim",
      ]) {
        await page.goto(route);
        await assertNoSecretsInPage(page);
      }
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F15: Full Azerbaijani UI, AZN Currency & Navigation Compliance @tier1 @F15", () => {
  test("T1-F15-01: 100% Azerbaijani Navigation & UI Strings Audit", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, user.email, user.password);
      for (const route of [
        "/",
        "/qiymetlendirme/manual",
        "/qiymetlendirme/elan-url",
        "/paketler",
        "/hesabim",
      ]) {
        await page.goto(route);
        const bodyText = await page.locator("body").innerText();
        assertAzerbaijaniUiClean(bodyText);
        expect(bodyText).toMatch(/[əöüğşçı]/i);
        expect(bodyText).not.toMatch(
          /\b(Sign In|Dashboard|Something went wrong|Loading\.\.\.)\b/,
        );
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F15-02: AZN / ₼ Currency Formatting & Zero Kopecks", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      await loginViaUi(page, user.email, user.password);

      await page.goto("/paketler");
      assertAznFormatted(await page.locator("main").innerText());

      await page.goto(`/hesabim/hesabat/${val.id}`);
      assertAznFormatted(await page.locator("main").innerText());
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F15-03: Primary Navigation Flows & Zero Console/Page Errors", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    for (const route of [
      "/",
      "/qiymetlendirme/manual",
      "/qiymetlendirme/elan-url",
      "/paketler",
      "/giris",
    ]) {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expect(page.locator("main")).toBeVisible();
    }
    errors.assertClean();
  });

  test("T1-F15-04: Legal Disclaimer (Məlumatlandırma) Presence", async ({
    browser,
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    try {
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      const shareRes = await user.context.post(
        `/api/valuations/${val.id}/share`,
      );
      const shareBody = (await shareRes.json()) as { shareToken?: string };

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${val.id}`);
      expect(await page.locator("main").innerText()).toMatch(
        /məlumatlandırma|rəsmi bank|məhkəmə ekspertizası/i,
      );

      await analyzePastedListingInUi(page, BINA_AZ_SALE_HTML);
      expect(await page.locator("main").innerText()).toMatch(
        /məlumatlandırma|rəsmi bank|məhkəmə ekspertizası/i,
      );

      const anonPage = await anonCtx.newPage();
      await anonPage.goto(`/hesabat/${shareBody.shareToken}`);
      expect(await anonPage.locator("main").innerText()).toMatch(
        /məlumatlandırma|rəsmi bank|məhkəmə ekspertizası/i,
      );
    } finally {
      await anonCtx.close();
      await user.context.dispose();
    }
  });

  test("T1-F15-05: Responsive Desktop (1280x800) & Mobile (375x812) Layout", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of [
        "/",
        "/qiymetlendirme/manual",
        "/qiymetlendirme/elan-url",
        "/paketler",
      ]) {
        await page.goto(route);
        const fits = await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        );
        expect(
          fits,
          `Horizontal overflow on ${route} at ${vp.width}x${vp.height}`,
        ).toBe(true);
      }
    }
    errors.assertClean();
  });
});
