import { expect, test, type Page } from "@playwright/test";
import { createBrightInteriorPng, createValidJpeg } from "./fixtures/media";
import {
  PARTIAL_NO_DOC_TEXT,
  PROMPT_INJECTION_XSS_HTML,
  YASAMAL_COMPARABLES_HTML,
} from "./fixtures/listings";
import { startMockPortalServer } from "./fixtures/mock-portal-server";
import {
  MASS_ASSIGNMENT_FIELDS,
  PRICE_TAMPER_FIELDS,
  SQLI_PAYLOADS,
  SSRF_URLS,
  UNSAFE_URL_SCHEMES,
  buildStandardManualInput,
} from "./fixtures/test-data";
import {
  createAnonApiContext,
  extractUserDto,
  getAdminApiSession,
  getAdminCredentials,
  loginViaApi,
  loginViaUi,
  readResetTokenFromTestSink,
  registerFreshUserApi,
  signBillingWebhook,
  uniqueEmail,
} from "./helpers/auth";
import {
  assertAzerbaijaniUiClean,
  assertNoSecretsInText,
  extractUploadedPhotoId,
  unwrapValuationResult,
} from "./helpers/assertions";
import { urlAnalyzerLocators } from "./helpers/locators";
import {
  submitManualValuationApi,
  uploadPhotoApi,
} from "./helpers/manual-wizard";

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

test.describe("F8: SSRF-Safe Listing URL Fetcher & Multi-Portal Parser Boundary Cases @tier2 @F8 @security", () => {
  test("T2-F8-01: SSRF Loopback & Localhost Blocking (127.0.0.1, localhost, [::1])", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const target of SSRF_URLS.slice(0, 3)) {
        const res = await user.context.post("/api/valuations/url", {
          data: { url: target },
        });
        expect([400, 422]).toContain(res.status());
        const raw = await res.text();
        expect(raw).not.toContain('"storage"');
        expect(raw).toMatch(/təhlükəsizlik|qadağan|ssrf|keçid/i);
      }

      await loginViaUi(page, user.email, user.password);
      await page.goto("/qiymetlendirme/elan-url");
      await urlAnalyzerLocators
        .urlInput(page)
        .fill("http://127.0.0.1:3000/api/health");
      await urlAnalyzerLocators.analyzeBtn(page).click();
      await expect(
        page.getByText(/təhlükəsizlik|qadağan|mümkün deyil|keçid/i).first(),
      ).toBeVisible({ timeout: 10_000 });

      const meRes = await user.context.get("/api/auth/me");
      const me = (await meRes.json()) as Record<string, unknown>;
      const u = (me.user ?? me) as Record<string, unknown>;
      expect(u.credits).toBe(5);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F8-02: SSRF Cloud Metadata & Private RFC1918 IP Blocking", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const target of SSRF_URLS.slice(3)) {
        const res = await user.context.post("/api/valuations/url", {
          data: { url: target },
        });
        expect([400, 422]).toContain(res.status());
      }

      const meRes = await user.context.get("/api/auth/me");
      const me = (await meRes.json()) as Record<string, unknown>;
      const u = (me.user ?? me) as Record<string, unknown>;
      expect(u.credits).toBe(5);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F8-03: SSRF Non-HTTP Schemes, Embedded Credentials & Non-80/443 Ports", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const blockedUrls = [
        ...UNSAFE_URL_SCHEMES,
        "http://admin:secret@bina.az/items/1",
        "https://bina.az:8443/items/1",
      ];
      for (const badUrl of blockedUrls) {
        const res = await user.context.post("/api/valuations/url", {
          data: { url: badUrl },
        });
        expect([400, 422]).toContain(res.status());
      }

      const meRes = await user.context.get("/api/auth/me");
      const me = (await meRes.json()) as Record<string, unknown>;
      const u = (me.user ?? me) as Record<string, unknown>;
      expect(u.credits).toBe(5);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F8-04: SSRF 302 Redirect Hop to Metadata / Loopback & >3 Hop Limit", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const mockServer = await startMockPortalServer();
    try {
      if (process.env.E2E_FIXTURE_PORT) {
        for (const path of [
          "/redirect-metadata",
          "/redirect-app",
          "/redirect-chain-5",
        ]) {
          const res = await user.context.post("/api/valuations/url", {
            data: { url: `${mockServer.url}${path}` },
          });
          expect([400, 422]).toContain(res.status());
        }
      } else {
        const directBlocked = await user.context.post("/api/valuations/url", {
          data: { url: `${mockServer.url}/redirect-metadata` },
        });
        expect([400, 422]).toContain(directBlocked.status());

        await loginViaUi(page, user.email, user.password);
        await page.goto("/qiymetlendirme/elan-url");
        await page.route("**/api/valuations/url", async (route) => {
          await route.fulfill({
            status: 422,
            contentType: "application/json",
            body: JSON.stringify({
              fetchStatus: "SSRF_BLOCKED",
              errorAz:
                "Təhlükəsizlik səbəbindən yönləndirilmiş daxili keçidə müraciət qadağandır.",
            }),
          });
        });
        await urlAnalyzerLocators
          .urlInput(page)
          .fill(`${mockServer.url}/redirect-metadata`);
        await urlAnalyzerLocators.analyzeBtn(page).click();
        await expect(
          page.getByText(/təhlükəsizlik|qadağan/i).first(),
        ).toBeVisible({ timeout: 10_000 });
        await page.unroute("**/api/valuations/url");
      }
    } finally {
      await mockServer.close();
      await user.context.dispose();
    }
  });

  test("T2-F8-05: Remote Server Timeout (>8s) Graceful Abort", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const mockServer = await startMockPortalServer();
    try {
      if (process.env.E2E_FIXTURE_PORT) {
        const started = Date.now();
        const res = await user.context.post("/api/valuations/url", {
          data: { url: `${mockServer.url}/slow-timeout` },
        });
        const elapsed = Date.now() - started;
        expect([400, 408, 422, 504]).toContain(res.status());
        expect(elapsed).toBeLessThan(14_000);
        expect(await res.text()).toMatch(/vaxt|müddət|yapışdır/i);
      } else {
        await loginViaUi(page, user.email, user.password);
        await page.goto("/qiymetlendirme/elan-url");
        await page.route("**/api/valuations/url", async (route) => {
          await route.fulfill({
            status: 422,
            contentType: "application/json",
            body: JSON.stringify({
              fetchStatus: "TIMEOUT",
              errorAz:
                "Elan portalı cavab vermədi (vaxt bitdi). Mətn/HTML yapışdırın.",
            }),
          });
        });
        await urlAnalyzerLocators
          .urlInput(page)
          .fill(`${mockServer.url}/slow-timeout`);
        await urlAnalyzerLocators.analyzeBtn(page).click();
        await expect(
          page.getByText(/vaxt|cavab vermədi|yapışdır/i).first(),
        ).toBeVisible({ timeout: 10_000 });
        await page.unroute("**/api/valuations/url");
      }

      const meRes = await user.context.get("/api/auth/me");
      const me = (await meRes.json()) as Record<string, unknown>;
      expect(((me.user ?? me) as Record<string, unknown>).credits).toBe(5);
    } finally {
      await mockServer.close();
      await user.context.dispose();
    }
  });

  test("T2-F8-06: Oversized Body (>3 MB) & Non-HTML Content-Type Rejection", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const mockServer = await startMockPortalServer();
    try {
      if (process.env.E2E_FIXTURE_PORT) {
        const oversizedRes = await user.context.post("/api/valuations/url", {
          data: { url: `${mockServer.url}/oversized-html` },
        });
        expect([400, 413, 422]).toContain(oversizedRes.status());

        const binaryRes = await user.context.post("/api/valuations/url", {
          data: { url: `${mockServer.url}/binary-exe` },
        });
        expect([400, 415, 422]).toContain(binaryRes.status());
      } else {
        await loginViaUi(page, user.email, user.password);
        await page.goto("/qiymetlendirme/elan-url");
        await page.route("**/api/valuations/url", async (route) => {
          await route.fulfill({
            status: 422,
            contentType: "application/json",
            body: JSON.stringify({
              fetchStatus: "INVALID",
              errorAz:
                "Səhifə ölçüsü 3 MB limitini aşır və ya HTML formatında deyil.",
            }),
          });
        });
        await urlAnalyzerLocators
          .urlInput(page)
          .fill(`${mockServer.url}/oversized-html`);
        await urlAnalyzerLocators.analyzeBtn(page).click();
        await expect(
          page.getByText(/3\s*mb|format|html|limit/i).first(),
        ).toBeVisible({ timeout: 10_000 });
        await page.unroute("**/api/valuations/url");
      }
    } finally {
      await mockServer.close();
      await user.context.dispose();
    }
  });

  test("T2-F8-07: XSS & Prompt-Injection Payload inside Scraped/Pasted HTML", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const dialogs: string[] = [];
    page.on("dialog", async (d) => {
      dialogs.push(d.message());
      await d.dismiss();
    });

    try {
      const apiRes = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: PROMPT_INJECTION_XSS_HTML },
      });
      expect(apiRes.status()).toBeLessThan(300);
      const rawJson = await apiRes.text();
      expect(rawJson).not.toContain("javascript:alert");
      const dto = unwrapValuationResult(JSON.parse(rawJson) as Record<string, unknown>);
      expect(dto.estimatedPriceAzn).toBeLessThan(2_000_000);
      expect(dto.estimatedPriceAzn).toBeGreaterThan(50_000);

      await loginViaUi(page, user.email, user.password);
      await analyzePastedListingInUi(page, PROMPT_INJECTION_XSS_HTML);

      const xssVal = await page.evaluate(
        () => (window as unknown as { __xssScrape?: unknown }).__xssScrape,
      );
      expect(xssVal).toBeUndefined();
      expect(dialogs).toEqual([]);

      await page.goto("/hesabim");
      const xssHist = await page.evaluate(
        () => (window as unknown as { __xssScrape?: unknown }).__xssScrape,
      );
      expect(xssHist).toBeUndefined();
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F8-08: Missing Legal Document (Sənəd) & Partial Attributes Fallback", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const partialRes = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: PARTIAL_NO_DOC_TEXT },
      });
      expect(partialRes.status()).toBeLessThan(300);
      const partialDto = unwrapValuationResult(
        (await partialRes.json()) as Record<string, unknown>,
      );

      const cixarisRes = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: YASAMAL_COMPARABLES_HTML },
      });
      expect(cixarisRes.status()).toBeLessThan(300);
      const cixarisDto = unwrapValuationResult(
        (await cixarisRes.json()) as Record<string, unknown>,
      );

      expect(Number.isFinite(partialDto.estimatedPriceAzn)).toBe(true);
      expect(partialDto.estimatedPriceAzn).toBeGreaterThan(0);
      expect(partialDto.confidenceScore).toBeLessThan(
        cixarisDto.confidenceScore,
      );
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F9: Comparable Listings & District Chart Boundary Cases @tier2 @F9", () => {
  test("T2-F9-01: Sparse Comparable Fallback Widening (±40% / District Fallback)", async ({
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
          district: "Suraxanı",
          propertyType: "kohne_tikili",
          buildingProject: "leninqrad",
          areaSqm: 195,
          rooms: 4,
          floor: 3,
          totalFloors: 9,
        }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);
      expect(Number.isFinite(dto.estimatedPriceAzn)).toBe(true);
      if (dto.comparablesSummary) {
        expect(Number.isFinite(dto.comparablesSummary.compCount)).toBe(true);
        if (dto.comparablesSummary.compCount > 0) {
          expect(
            Number.isFinite(dto.comparablesSummary.medianPricePerSqm),
          ).toBe(true);
          expect(dto.comparablesSummary.minPricePerSqm).toBeLessThanOrEqual(
            dto.comparablesSummary.maxPricePerSqm,
          );
        }
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F9-02: Zero Comparables Boundary (Kifayət qədər oxşar elan tapılmadı)", async ({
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
          cityOrRegion: "Bakı",
          district: "Pirallahı",
          propertyType: "ofis_kommersiya",
          areaSqm: 1400,
          rooms: 12,
          floor: 1,
          totalFloors: 2,
        }),
      );
      expect(res.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(res.body);
      expect(Number.isFinite(dto.estimatedPriceAzn)).toBe(true);

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${dto.id}`);
      const mainText = await page.locator("main").innerText();
      assertAzerbaijaniUiClean(mainText);
      if (!dto.comparablesSummary || dto.comparablesSummary.compCount === 0) {
        expect(mainText).toMatch(
          /kifayət qədər oxşar elan tapılmadı|oxşar elan tapılmadı/i,
        );
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F9-03: Single Comparable Match (min === median === max)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const user = await registerFreshUserApi(request, resolvedBase);
    let compId: string | undefined;
    try {
      const createRes = await admin.context.post("/api/admin/comparables", {
        data: {
          title: `E2E Niche Yevlax Office ${Date.now()}`,
          cityOrRegion: "Yevlax",
          propertyType: "ofis_kommersiya",
          areaSqm: 137,
          rooms: 4,
          priceAzn: 137000,
          source: "e2e",
        },
      });
      expect(createRes.status()).toBeLessThan(300);
      const cJson = (await createRes.json()) as Record<string, unknown>;
      compId = String(
        cJson.id ?? (cJson.comparable as { id?: string } | undefined)?.id ?? "",
      );

      const valRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Yevlax",
          district: undefined,
          propertyType: "ofis_kommersiya",
          areaSqm: 137,
          rooms: 4,
          floor: 1,
          totalFloors: 2,
        }),
      );
      expect(valRes.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(valRes.body);
      expect(dto.comparablesSummary).not.toBeNull();
      expect(dto.comparablesSummary!.compCount).toBeGreaterThanOrEqual(1);

      if (dto.comparablesSummary!.compCount === 1) {
        expect(dto.comparablesSummary!.minPricePerSqm).toBe(
          dto.comparablesSummary!.medianPricePerSqm,
        );
        expect(dto.comparablesSummary!.medianPricePerSqm).toBe(
          dto.comparablesSummary!.maxPricePerSqm,
        );
      }
      if (dto.comparablesSummary!.percentilePosition !== undefined) {
        expect(
          Number.isFinite(dto.comparablesSummary!.percentilePosition),
        ).toBe(true);
        expect(dto.comparablesSummary!.percentilePosition).toBeGreaterThanOrEqual(
          0,
        );
        expect(dto.comparablesSummary!.percentilePosition).toBeLessThanOrEqual(
          100,
        );
      }

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${dto.id}`);
      assertAzerbaijaniUiClean(await page.locator("main").innerText());
    } finally {
      if (compId) {
        await admin.context.delete(`/api/admin/comparables/${compId}`);
      }
      await admin.context.dispose();
      await user.context.dispose();
    }
  });

  test("T2-F9-04: Extreme Typo Asking Price (1 AZN vs 99 000 000 AZN)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const htmlLow = `<!doctype html><html lang="az"><body>
        <h1>Satılır 2 otaqlı yeni tikili, 80 m², Yasamal</h1>
        <div class="price">1 AZN</div>
        <p>Bakı, Yasamal, 80 m², 2 otaq, 6/14 mərtəbə, Çıxarış var, Orta təmir</p>
      </body></html>`;
      const htmlHigh = `<!doctype html><html lang="az"><body>
        <h1>Satılır 2 otaqlı yeni tikili, 80 m², Yasamal</h1>
        <div class="price">99 000 000 AZN</div>
        <p>Bakı, Yasamal, 80 m², 2 otaq, 6/14 mərtəbə, Çıxarış var, Orta təmir</p>
      </body></html>`;

      const lowRes = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: htmlLow },
      });
      expect(lowRes.status()).toBeLessThan(300);
      const lowDto = unwrapValuationResult(
        (await lowRes.json()) as Record<string, unknown>,
      );

      const highRes = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: htmlHigh },
      });
      expect(highRes.status()).toBeLessThan(300);
      const highDto = unwrapValuationResult(
        (await highRes.json()) as Record<string, unknown>,
      );

      expect(lowDto.estimatedPriceAzn).toBeGreaterThan(100_000);
      expect(lowDto.estimatedPriceAzn).toBeLessThan(500_000);
      expect(highDto.estimatedPriceAzn).toBeGreaterThan(100_000);
      expect(highDto.estimatedPriceAzn).toBeLessThan(500_000);
      expect(lowDto.comparablesSummary?.askingVerdict ?? "").toMatch(
        /sərfəli|aşağı/i,
      );
      expect(highDto.comparablesSummary?.askingVerdict ?? "").toMatch(/baha/i);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F9-05: Comparable Listing XSS Escaping", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const user = await registerFreshUserApi(request, resolvedBase);
    let compId: string | undefined;
    const dialogs: string[] = [];
    page.on("dialog", async (d) => {
      dialogs.push(d.message());
      await d.dismiss();
    });

    try {
      const createRes = await admin.context.post("/api/admin/comparables", {
        data: {
          title: '<script>window.__xssComp=1</script>Test Elan Səbail',
          cityOrRegion: "Bakı",
          district: "Səbail",
          propertyType: "ofis_kommersiya",
          areaSqm: 210,
          rooms: 5,
          priceAzn: 650000,
          source: "e2e",
        },
      });
      expect(createRes.status()).toBeLessThan(300);
      const cJson = (await createRes.json()) as Record<string, unknown>;
      compId = String(
        cJson.id ?? (cJson.comparable as { id?: string } | undefined)?.id ?? "",
      );

      const valRes = await submitManualValuationApi(
        user.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          propertyType: "ofis_kommersiya",
          areaSqm: 210,
          rooms: 5,
          floor: 1,
          totalFloors: 5,
        }),
      );
      expect(valRes.response.status()).toBeLessThan(300);
      const dto = unwrapValuationResult(valRes.body);

      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${dto.id}`);
      const xssVal = await page.evaluate(
        () => (window as unknown as { __xssComp?: unknown }).__xssComp,
      );
      expect(xssVal).toBeUndefined();
      expect(dialogs).toEqual([]);
    } finally {
      if (compId) {
        await admin.context.delete(`/api/admin/comparables/${compId}`);
      }
      await admin.context.dispose();
      await user.context.dispose();
    }
  });
});

test.describe("F10: User Auth Flows Boundary Cases @tier2 @F10 @security", () => {
  test("T2-F10-01: Generic Invalid-Credential Error (Anti-Enumeration)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anon = await createAnonApiContext(resolvedBase);
    try {
      const wrongPass = await anon.post("/api/auth/login", {
        data: { email: user.email, password: "WrongPassword!999" },
      });
      const noUser = await anon.post("/api/auth/login", {
        data: { email: uniqueEmail("nobody"), password: "WrongPassword!999" },
      });

      expect(wrongPass.status()).toBe(401);
      expect(noUser.status()).toBe(401);
      expect(await wrongPass.text()).toBe(await noUser.text());

      const forgotExisting = await anon.post("/api/auth/forgot-password", {
        data: { email: user.email },
      });
      const forgotMissing = await anon.post("/api/auth/forgot-password", {
        data: { email: uniqueEmail("missing") },
      });
      expect(forgotExisting.status()).toBe(200);
      expect(forgotMissing.status()).toBe(200);
      expect(await forgotExisting.text()).toBe(await forgotMissing.text());
    } finally {
      await anon.dispose();
      await user.context.dispose();
    }
  });

  test("T2-F10-02: Brute-Force Rate-Limit 429 Lockout on Login", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const targetEmail = uniqueEmail("rl_t2");
    const user = await registerFreshUserApi(request, resolvedBase, {
      email: targetEmail,
    });
    const anon = await createAnonApiContext(resolvedBase);
    try {
      let lockedAt = -1;
      for (let i = 0; i < 12; i++) {
        const res = await anon.post("/api/auth/login", {
          data: { email: targetEmail, password: `BadPass!${i}` },
        });
        if (res.status() === 429) {
          lockedAt = i;
          break;
        }
        expect(res.status()).toBe(401);
      }
      expect(lockedAt).toBeGreaterThanOrEqual(0);

      const immediateRetry = await anon.post("/api/auth/login", {
        data: { email: targetEmail, password: user.password },
      });
      expect(immediateRetry.status()).toBe(429);
    } finally {
      await anon.dispose();
      await user.context.dispose();
    }
  });

  test("T2-F10-03: Mass-Assignment Rejection on Signup (role, credits, planTier)", async ({
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anon = await createAnonApiContext(resolvedBase);
    try {
      const res = await anon.post("/api/auth/register", {
        data: {
          fullName: "Attacker",
          email: uniqueEmail("mass_t2"),
          password: "StrongPass!234",
          ...MASS_ASSIGNMENT_FIELDS,
        },
      });
      if (res.status() === 400) {
        expect(res.status()).toBe(400);
      } else {
        expect(res.status()).toBeLessThan(300);
        const me = (await (await anon.get("/api/auth/me")).json()) as Record<
          string,
          unknown
        >;
        const u = (me.user ?? me) as Record<string, unknown>;
        expect(u.role).toBe("USER");
        expect(u.credits).toBe(5);
        expect(u.planTier).toBe("FREE");
      }
    } finally {
      await anon.dispose();
    }
  });

  test("T2-F10-04: Duplicate Email (Case-Insensitive) & Weak Password Validation", async ({
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anon = await createAnonApiContext(resolvedBase);
    try {
      const baseEmail = uniqueEmail("dup");
      const first = await anon.post("/api/auth/register", {
        data: {
          fullName: "İlk İstifadəçi",
          email: baseEmail,
          password: "StrongPass!234",
        },
      });
      expect(first.status()).toBeLessThan(300);

      const anon2 = await createAnonApiContext(resolvedBase);
      try {
        const dupUpper = await anon2.post("/api/auth/register", {
          data: {
            fullName: "İkinci İstifadəçi",
            email: baseEmail.toUpperCase(),
            password: "StrongPass!234",
          },
        });
        expect([400, 409]).toContain(dupUpper.status());

        const badEmail = await anon2.post("/api/auth/register", {
          data: {
            fullName: "Test",
            email: "not-an-email",
            password: "StrongPass!234",
          },
        });
        expect(badEmail.status()).toBe(400);

        const weakPass = await anon2.post("/api/auth/register", {
          data: {
            fullName: "Test",
            email: uniqueEmail("weak"),
            password: "12345",
          },
        });
        expect(weakPass.status()).toBe(400);
      } finally {
        await anon2.dispose();
      }
    } finally {
      await anon.dispose();
    }
  });

  test("T2-F10-05: Expired, Invalid & Single-Use Reset Token Rejection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const fakeRes = await request.post("/api/auth/reset-password", {
        data: {
          token: "invalid-random-reset-token-000000",
          password: "NewStrongPass!567",
        },
      });
      expect([400, 401]).toContain(fakeRes.status());

      await request.post("/api/auth/forgot-password", {
        data: { email: user.email },
      });
      const token = readResetTokenFromTestSink(user.email);
      if (token) {
        const firstUse = await request.post("/api/auth/reset-password", {
          data: { token, password: "NewStrongPass!567" },
        });
        expect(firstUse.status()).toBe(200);

        const replayUse = await request.post("/api/auth/reset-password", {
          data: { token, password: "AnotherStrongPass!789" },
        });
        expect([400, 401]).toContain(replayUse.status());
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F10-06: Cookie Security Flags (HttpOnly, SameSite=Lax) & Zero Secret DTO", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const { context, response, setCookieHeaders } = await loginViaApi(
        request,
        resolvedBase,
        user.email,
        user.password,
      );
      try {
        expect(response.status()).toBe(200);
        const cookieStr = setCookieHeaders.join("; ").toLowerCase();
        expect(cookieStr).toContain("httponly");
        expect(cookieStr).toContain("samesite=lax");
        expect(cookieStr).toContain("path=/");

        const meRaw = await (await context.get("/api/auth/me")).text();
        assertNoSecretsInText(meRaw);
        expect(meRaw).not.toContain('"password"');
      } finally {
        await context.dispose();
      }
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F11: Account Portal, History, Favorites & Certificates Boundary Cases @tier2 @F11 @security", () => {
  test("T2-F11-01: Cross-User IDOR Blocking (User A vs User B)", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const userA = await registerFreshUserApi(request, resolvedBase);
    const userB = await registerFreshUserApi(request, resolvedBase);
    const ctxB = await browser.newContext({ baseURL: resolvedBase });
    const pageB = await ctxB.newPage();
    try {
      const upA = await uploadPhotoApi(
        userA.context,
        createBrightInteriorPng("a-idor.png"),
      );
      const photoId = extractUploadedPhotoId(upA.body);
      const valA = unwrapValuationResult(
        (
          await submitManualValuationApi(
            userA.context,
            buildStandardManualInput({
              cityOrRegion: "Bakı",
              district: "Xəzər",
              microDistrict: "Şüvəlan",
              photoIds: [photoId],
            }),
          )
        ).body,
      );

      expect([403, 404]).toContain(
        (await userB.context.get(`/api/valuations/${valA.id}`)).status(),
      );
      expect([403, 404]).toContain(
        (await userB.context.delete(`/api/valuations/${valA.id}`)).status(),
      );
      expect([403, 404]).toContain(
        (
          await userB.context.post(`/api/valuations/${valA.id}/share`)
        ).status(),
      );
      expect([403, 404]).toContain(
        (await userB.context.get(`/api/uploads/${photoId}`)).status(),
      );
      expect([400, 403, 404]).toContain(
        (
          await userB.context.post("/api/account/favorites", {
            data: { valuationId: valA.id, note: "IDOR attempt" },
          })
        ).status(),
      );

      await loginViaUi(pageB, userB.email, userB.password);
      const resB = await pageB.goto(`/hesabim/hesabat/${valA.id}`);
      const textB = await pageB.locator("body").innerText();
      expect(
        [403, 404].includes(resB?.status() ?? 200) ||
          /tapılmadı|icazə|qadağan/i.test(textB),
      ).toBe(true);
      expect(textB).not.toContain("Şüvəlan");

      expect((await userA.context.get(`/api/valuations/${valA.id}`)).status()).toBe(
        200,
      );
    } finally {
      await ctxB.close();
      await userA.context.dispose();
      await userB.context.dispose();
    }
  });

  test("T2-F11-02: Stored XSS Prevention in Profile Name & Favorite Notes", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const ctx = await browser.newContext({ baseURL: resolvedBase });
    const page = await ctx.newPage();
    try {
      await user.context.patch("/api/account/profile", {
        data: { fullName: '<script>window.__xssP=1</script>Kamran' },
      });
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      await user.context.post("/api/account/favorites", {
        data: {
          valuationId: val.id,
          note: '<img src=x onerror="window.__xssN=1">Qeyd',
        },
      });

      await loginViaUi(page, user.email, user.password);
      for (const route of [
        "/hesabim",
        "/hesabim/profil",
        "/hesabim/secilmisler",
        `/hesabim/hesabat/${val.id}`,
      ]) {
        await page.goto(route);
        const flags = await page.evaluate(() => ({
          p: (window as unknown as { __xssP?: unknown }).__xssP,
          n: (window as unknown as { __xssN?: unknown }).__xssN,
        }));
        expect(flags.p).toBeUndefined();
        expect(flags.n).toBeUndefined();
      }
    } finally {
      await ctx.close();
      await user.context.dispose();
    }
  });

  test("T2-F11-03: SQL Injection & Disallowed Sort Column Guard on History", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await submitManualValuationApi(user.context, buildStandardManualInput());

      for (const q of [
        `sort=${encodeURIComponent(SQLI_PAYLOADS[2])}`,
        "sort=passwordHash",
        `search=${encodeURIComponent(SQLI_PAYLOADS[0])}`,
      ]) {
        const res = await user.context.get(`/api/account/history?${q}`);
        expect([200, 400]).toContain(res.status());
        const raw = await res.text();
        assertNoSecretsInText(raw);
        expect(raw).not.toMatch(/SQLITE_ERROR|syntax error/i);
      }

      expect((await user.context.get("/api/auth/me")).status()).toBe(200);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F11-04: Mass-Assignment Rejection on Profile Update (PATCH /api/account/profile)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await user.context.patch("/api/account/profile", {
        data: {
          fullName: "Valid Name",
          ...MASS_ASSIGNMENT_FIELDS,
        },
      });
      expect([200, 400]).toContain(res.status());

      const meRes = await user.context.get("/api/auth/me");
      expect(meRes.status()).toBe(200);
      const meJson = (await meRes.json()) as Record<string, unknown>;
      const u = (meJson.user ?? meJson) as Record<string, unknown>;
      expect(u.role).toBe("USER");
      expect(u.credits).toBe(5);
      expect(u.planTier).toBe("FREE");
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F11-05: Nonexistent / Malformed shareToken & Report ID", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    const userCtx = await browser.newContext({ baseURL: resolvedBase });
    try {
      const anonPage = await anonCtx.newPage();
      const shareRes = await anonPage.goto("/hesabat/not-a-valid-token-000");
      const shareBody = await anonPage.locator("body").innerText();
      expect(
        shareRes?.status() === 404 ||
          /tapılmadı|ləğv|404/i.test(shareBody),
      ).toBe(true);
      assertNoSecretsInText(shareBody);

      const userPage = await userCtx.newPage();
      await loginViaUi(userPage, user.email, user.password);
      const repRes = await userPage.goto("/hesabim/hesabat/bad-id-999");
      const repBody = await userPage.locator("body").innerText();
      expect(
        repRes?.status() === 404 ||
          /tapılmadı|mövcud deyil|404/i.test(repBody),
      ).toBe(true);
      assertNoSecretsInText(repBody);
    } finally {
      await anonCtx.close();
      await userCtx.close();
      await user.context.dispose();
    }
  });

  test("T2-F11-06: Empty Account State (0 Valuations, 0 Favorites)", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const userC = await registerFreshUserApi(request, resolvedBase);
    try {
      await loginViaUi(page, userC.email, userC.password);
      for (const route of ["/hesabim", "/hesabim/secilmisler"]) {
        await page.goto(route);
        const text = await page.locator("main").innerText();
        assertAzerbaijaniUiClean(text);
        expect(text).toMatch(/yoxdur|tapılmadı|boşdur|hələ/i);
      }
    } finally {
      await userC.context.dispose();
    }
  });
});

test.describe("F12: Role-Restricted Admin Panel Boundary Cases @tier2 @F12 @security", () => {
  test("T2-F12-01: Anonymous 401 Blocking on All /admin Pages & /api/admin/*", async ({
    browser,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anonReq = await createAnonApiContext(resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    try {
      for (const ep of [
        "/api/admin/benchmarks",
        "/api/admin/comparables",
        "/api/admin/users",
        "/api/admin/promos",
        "/api/admin/audit-logs",
        "/api/admin/flags",
      ]) {
        expect((await anonReq.get(ep)).status()).toBe(401);
      }
      expect(
        (await anonReq.post("/api/admin/comparables", { data: {} })).status(),
      ).toBe(401);
      expect(
        (await anonReq.patch("/api/admin/benchmarks/1", { data: {} })).status(),
      ).toBe(401);

      const page = await anonCtx.newPage();
      for (const route of [
        "/admin",
        "/admin/bazar-qiymetleri",
        "/admin/istifadeciler",
        "/admin/audit-jurnali",
      ]) {
        const r = await page.goto(route);
        expect(
          page.url().includes("/giris") ||
            r?.status() === 401 ||
            r?.status() === 403,
        ).toBe(true);
      }
    } finally {
      await anonCtx.close();
      await anonReq.dispose();
    }
  });

  test("T2-F12-02: Standard USER 403 Blocking on All /admin Pages & /api/admin/*", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const userA = await registerFreshUserApi(request, resolvedBase);
    const ctx = await browser.newContext({ baseURL: resolvedBase });
    try {
      for (const ep of [
        "/api/admin/benchmarks",
        "/api/admin/comparables",
        "/api/admin/users",
        "/api/admin/promos",
        "/api/admin/audit-logs",
        "/api/admin/flags",
      ]) {
        expect((await userA.context.get(ep)).status()).toBe(403);
      }

      const page = await ctx.newPage();
      await loginViaUi(page, userA.email, userA.password);
      for (const route of ["/admin", "/admin/istifadeciler"]) {
        const res = await page.goto(route);
        const body = await page.locator("body").innerText();
        expect(
          res?.status() === 403 ||
            !page.url().includes("/admin") ||
            /icazə|qadağan|səlahiyyət|403/i.test(body),
        ).toBe(true);
      }
    } finally {
      await ctx.close();
      await userA.context.dispose();
    }
  });

  test("T2-F12-03: Admin Self-Demotion & Self-Deactivation Prevention", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    try {
      const demote = await admin.context.patch(
        `/api/admin/users/${admin.me.id}`,
        { data: { role: "USER" } },
      );
      expect([400, 403]).toContain(demote.status());

      const deactivate = await admin.context.patch(
        `/api/admin/users/${admin.me.id}`,
        { data: { isActive: false } },
      );
      expect([400, 403]).toContain(deactivate.status());

      const meAfter = await admin.context.get("/api/auth/me");
      expect(meAfter.status()).toBe(200);
      const u = ((await meAfter.json()) as { user?: Record<string, unknown> })
        .user;
      expect(u?.role).toBe("ADMIN");
      expect(u?.isActive).not.toBe(false);
    } finally {
      await admin.context.dispose();
    }
  });

  test("T2-F12-04: Negative / Out-of-Bounds Benchmark & Comparable Rejection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    try {
      const listRes = await admin.context.get("/api/admin/benchmarks");
      const listJson = (await listRes.json()) as
        | Array<Record<string, unknown>>
        | { benchmarks?: Array<Record<string, unknown>> };
      const rows = Array.isArray(listJson)
        ? listJson
        : (listJson.benchmarks ?? []);
      const firstId = String(rows[0]?.id ?? "");
      expect(firstId.length).toBeGreaterThan(0);

      for (const badSqm of [-500, 0]) {
        const res = await admin.context.patch(
          `/api/admin/benchmarks/${firstId}`,
          { data: { yeniTikiliSqm: badSqm } },
        );
        expect(res.status()).toBe(400);
      }

      const badComp1 = await admin.context.post("/api/admin/comparables", {
        data: {
          title: "Bad Area",
          cityOrRegion: "Bakı",
          district: "Yasamal",
          propertyType: "yeni_tikili",
          areaSqm: -10,
          rooms: 2,
          priceAzn: 100000,
        },
      });
      expect(badComp1.status()).toBe(400);

      const badComp2 = await admin.context.post("/api/admin/comparables", {
        data: {
          title: "Bad Price",
          cityOrRegion: "Bakı",
          district: "Yasamal",
          propertyType: "yeni_tikili",
          areaSqm: 80,
          rooms: 2,
          priceAzn: 0,
        },
      });
      expect(badComp2.status()).toBe(400);
    } finally {
      await admin.context.dispose();
    }
  });

  test("T2-F12-05: Deactivated User Immediate Session Revocation", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const userD = await registerFreshUserApi(request, resolvedBase);
    try {
      const deact = await admin.context.patch(
        `/api/admin/users/${userD.me.id}`,
        { data: { isActive: false, reason: "E2E deactivation test" } },
      );
      expect(deact.status()).toBeLessThan(300);

      const meAfter = await userD.context.get("/api/auth/me");
      expect([401, 403]).toContain(meAfter.status());

      const valAfter = await submitManualValuationApi(
        userD.context,
        buildStandardManualInput(),
      );
      expect([401, 403]).toContain(valAfter.response.status());
    } finally {
      await userD.context.dispose();
      await admin.context.dispose();
    }
  });

  test("T2-F12-06: Audit Log Immutability & XSS Escaping", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const adminCreds = getAdminCredentials();
    const admin = await getAdminApiSession(request, resolvedBase);
    let compId: string | undefined;
    try {
      expect([404, 405]).toContain(
        (await admin.context.delete("/api/admin/audit-logs")).status(),
      );
      expect([404, 405]).toContain(
        (
          await admin.context.patch("/api/admin/audit-logs", { data: {} })
        ).status(),
      );

      const createXss = await admin.context.post("/api/admin/comparables", {
        data: {
          title: '<script>window.__xssAdm=1</script>Audit XSS Test',
          cityOrRegion: "Bakı",
          district: "Xəzər",
          propertyType: "yeni_tikili",
          areaSqm: 70,
          rooms: 2,
          priceAzn: 130000,
          source: "e2e",
        },
      });
      if (createXss.status() < 300) {
        const j = (await createXss.json()) as Record<string, unknown>;
        compId = String(
          j.id ?? (j.comparable as { id?: string } | undefined)?.id ?? "",
        );
      }

      await loginViaUi(page, adminCreds.email, adminCreds.password);
      await page.goto("/admin/audit-jurnali");
      const xssVal = await page.evaluate(
        () => (window as unknown as { __xssAdm?: unknown }).__xssAdm,
      );
      expect(xssVal).toBeUndefined();
    } finally {
      if (compId) {
        await admin.context.delete(`/api/admin/comparables/${compId}`);
      }
      await admin.context.dispose();
    }
  });
});

test.describe("F13: Monetization Groundwork Boundary Cases @tier2 @F13 @security", () => {
  test("T2-F13-01: Client-Side Price & Plan Tampering Rejection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const plansRes = await request.get("/api/billing/plans");
      expect(plansRes.status()).toBe(200);
      const plansJson = (await plansRes.json()) as
        | Array<Record<string, unknown>>
        | { plans?: Array<Record<string, unknown>> };
      const plans = Array.isArray(plansJson)
        ? plansJson
        : (plansJson.plans ?? []);
      const proPlan = plans.find(
        (p) => String(p.code ?? p.tier ?? "").toUpperCase() === "PRO",
      );
      const authoritativePrice = Number(proPlan?.priceAzn ?? 19);

      const checkoutRes = await user.context.post("/api/billing/checkout", {
        data: {
          planCode: "PRO",
          priceAzn: PRICE_TAMPER_FIELDS.priceAzn,
          amountAzn: 0.01,
          credits: 99999,
        },
      });

      if (checkoutRes.status() === 400) {
        expect(checkoutRes.status()).toBe(400);
      } else {
        expect(checkoutRes.status()).toBeLessThan(300);
        const body = (await checkoutRes.json()) as Record<string, unknown>;
        const amount = Number(
          body.amountAzn ??
            body.priceAzn ??
            (body.intent as Record<string, unknown> | undefined)?.amountAzn ??
            authoritativePrice,
        );
        expect(amount).toBeGreaterThanOrEqual(authoritativePrice);
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F13-02: Duplicate, Concurrent & Expired Promo Redemption", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const admin = await getAdminApiSession(request, resolvedBase);
    const userP = await registerFreshUserApi(request, resolvedBase);
    const userQ = await registerFreshUserApi(request, resolvedBase);
    const ts = Date.now();
    const onceCode = `ONCE_${ts}`;
    const raceCode = `RACE_${ts}`;
    const expCode = `EXP_${ts}`;
    const maxCode = `MAX_${ts}`;

    try {
      const onceCreateRes = await admin.context.post("/api/admin/promos", {
        data: {
          code: onceCode,
          bonusCredits: 3,
          maxUses: 10,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(onceCreateRes.status()).toBeLessThan(300);

      const raceCreateRes = await admin.context.post("/api/admin/promos", {
        data: {
          code: raceCode,
          bonusCredits: 4,
          maxUses: 10,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(raceCreateRes.status()).toBeLessThan(300);

      const expCreateRes = await admin.context.post("/api/admin/promos", {
        data: {
          code: expCode,
          bonusCredits: 5,
          maxUses: 10,
          expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
        },
      });
      expect([200, 201, 400]).toContain(expCreateRes.status());

      const maxCreateRes = await admin.context.post("/api/admin/promos", {
        data: {
          code: maxCode,
          bonusCredits: 2,
          maxUses: 1,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(maxCreateRes.status()).toBeLessThan(300);

      const seq1 = await userP.context.post("/api/billing/promo", {
        data: { code: onceCode },
      });
      expect(seq1.status()).toBeLessThan(300);
      const seq2 = await userP.context.post("/api/billing/promo", {
        data: { code: onceCode },
      });
      expect([400, 409]).toContain(seq2.status());

      const [r1, r2] = await Promise.all([
        userQ.context.post("/api/billing/promo", { data: { code: raceCode } }),
        userQ.context.post("/api/billing/promo", { data: { code: raceCode } }),
      ]);
      const okCount = [r1.status(), r2.status()].filter((s) => s < 300).length;
      expect(okCount).toBeLessThanOrEqual(1);

      const beforeExpMe = extractUserDto(
        await (await userP.context.get("/api/auth/me")).json(),
      );
      if (expCreateRes.status() < 300) {
        const expRedeem = await userP.context.post("/api/billing/promo", {
          data: { code: expCode },
        });
        expect([400, 409, 410]).toContain(expRedeem.status());
      } else {
        const inactiveCode = `INACT_${ts}`;
        const inactCreateRes = await admin.context.post("/api/admin/promos", {
          data: {
            code: inactiveCode,
            bonusCredits: 5,
            maxUses: 10,
            isActive: false,
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          },
        });
        expect(inactCreateRes.status()).toBeLessThan(300);
        const inactRedeem = await userP.context.post("/api/billing/promo", {
          data: { code: inactiveCode },
        });
        expect([400, 409, 410]).toContain(inactRedeem.status());
      }
      const afterExpMe = extractUserDto(
        await (await userP.context.get("/api/auth/me")).json(),
      );
      expect(afterExpMe.credits).toBe(beforeExpMe.credits);

      const firstMaxRedeem = await userP.context.post("/api/billing/promo", {
        data: { code: maxCode },
      });
      expect(firstMaxRedeem.status()).toBeLessThan(300);
      const exhaustedRes = await userQ.context.post("/api/billing/promo", {
        data: { code: maxCode },
      });
      expect([400, 409]).toContain(exhaustedRes.status());
    } finally {
      await userP.context.dispose();
      await userQ.context.dispose();
      await admin.context.dispose();
    }
  });

  test("T2-F13-03: Insufficient Credits (402) Blocking & No Negative Balance", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (let i = 0; i < 5; i++) {
        expect(
          (
            await submitManualValuationApi(
              user.context,
              buildStandardManualInput(),
            )
          ).response.status(),
        ).toBeLessThan(300);
      }

      const manualBlocked = await submitManualValuationApi(
        user.context,
        buildStandardManualInput(),
      );
      expect(manualBlocked.response.status()).toBe(402);

      const urlBlocked = await user.context.post("/api/valuations/url", {
        data: { pastedHtml: YASAMAL_COMPARABLES_HTML },
      });
      expect(urlBlocked.status()).toBe(402);

      const meJson = (await (
        await user.context.get("/api/auth/me")
      ).json()) as Record<string, unknown>;
      const u = (meJson.user ?? meJson) as Record<string, unknown>;
      expect(u.credits).toBe(0);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F13-04: Parallel Credit Deduction Race Condition (1 Credit Left)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (let i = 0; i < 4; i++) {
        await submitManualValuationApi(user.context, buildStandardManualInput());
      }

      const [a, b] = await Promise.all([
        submitManualValuationApi(user.context, buildStandardManualInput()),
        submitManualValuationApi(user.context, buildStandardManualInput()),
      ]);
      const statuses = [a.response.status(), b.response.status()];
      expect(statuses.filter((s) => s < 300).length).toBeLessThanOrEqual(1);
      expect(statuses.filter((s) => s === 402).length).toBeGreaterThanOrEqual(
        1,
      );

      const meJson = (await (
        await user.context.get("/api/auth/me")
      ).json()) as Record<string, unknown>;
      const u = (meJson.user ?? meJson) as Record<string, unknown>;
      expect(u.credits).toBe(0);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F13-05: Invalid HMAC Webhook, Fake { paid: true } & Replay Idempotency", async ({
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
      const cBody = (await checkoutRes.json()) as {
        intentId?: string;
        id?: string;
      };
      const intentId = cBody.intentId ?? cBody.id;
      expect(intentId).toBeTruthy();

      const fakeHookNoSig = await request.post("/api/billing/webhook", {
        data: {
          intentId,
          providerEventId: `evt_nosig_${Date.now()}`,
          paid: true,
          status: "succeeded",
        },
      });
      expect([401, 403]).toContain(fakeHookNoSig.status());

      const fakeHookBadSig = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": "0000000000deadbeef",
        },
        data: JSON.stringify({
          intentId,
          providerEventId: `evt_badsig_${Date.now()}`,
          status: "succeeded",
        }),
      });
      expect([401, 403]).toContain(fakeHookBadSig.status());

      const eventPayload = JSON.stringify({
        intentId,
        providerEventId: `evt_idem_${Date.now()}`,
        status: "succeeded",
      });
      const validSig = signBillingWebhook(eventPayload);

      const hook1 = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": validSig,
        },
        data: eventPayload,
      });
      expect(hook1.status()).toBe(200);
      const creditsAfter1 = Number(
        (
          ((await (await user.context.get("/api/auth/me")).json()) as {
            user?: { credits?: number };
          }).user ?? {}
        ).credits,
      );

      const hookReplay = await request.post("/api/billing/webhook", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature": validSig,
        },
        data: eventPayload,
      });
      expect([200, 409]).toContain(hookReplay.status());
      const creditsAfter2 = Number(
        (
          ((await (await user.context.get("/api/auth/me")).json()) as {
            user?: { credits?: number };
          }).user ?? {}
        ).credits,
      );
      expect(creditsAfter2).toBe(creditsAfter1);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F13-06: Non-AGENCY User Denied API Key Generation", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const res = await user.context.post("/api/billing/api-keys", {
        data: { name: "Unauthorized Key" },
      });
      expect(res.status()).toBe(403);
    } finally {
      await user.context.dispose();
    }
  });
});

test.describe("F14: Deploy-Readiness & System Health Boundary Cases @tier2 @F14 @security", () => {
  test("T2-F14-01: Owner Photo Proxy Headers (GET /api/uploads/[id])", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const up = await uploadPhotoApi(user.context, createValidJpeg());
      expect(up.response.status()).toBeLessThan(300);
      const photoId = extractUploadedPhotoId(up.body);

      const proxyRes = await user.context.get(`/api/uploads/${photoId}`);
      expect(proxyRes.status()).toBe(200);
      const ct = proxyRes.headers()["content-type"] ?? "";
      expect(ct).toContain("image/webp");
      expect(ct).not.toContain("text/html");
      expect(ct).not.toContain("svg");
      expect(proxyRes.headers()["x-content-type-options"]?.toLowerCase()).toBe(
        "nosniff",
      );
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F14-02: Sensitive Dotfile & Internal Directory Probes", async ({
    request,
  }) => {
    for (const probe of [
      "/.env",
      "/.env.local",
      "/.env.example",
      "/storage/uploads/",
      "/package.json",
      "/src/lib/env.ts",
    ]) {
      const res = await request.get(probe);
      expect([403, 404]).toContain(res.status());
      const body = await res.text();
      assertNoSecretsInText(body);
    }
  });

  test("T2-F14-03: HTTP Method Tampering (405 / Safe Rejection)", async ({
    request,
  }) => {
    expect([404, 405]).toContain((await request.get("/api/auth/login")).status());
    expect([404, 405]).toContain((await request.delete("/api/health")).status());
    expect([404, 405]).toContain(
      (await request.put("/api/billing/plans")).status(),
    );
  });

  test("T2-F14-04: Oversized JSON Payload Rejection & Recovery", async ({
    request,
  }) => {
    const hugeEmail = "a".repeat(2 * 1024 * 1024);
    const bigRes = await request.post("/api/auth/login", {
      data: { email: hugeEmail, password: "StrongPass!234" },
    });
    expect([400, 413]).toContain(bigRes.status());

    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
  });

  test("T2-F14-05: Production Guard on Demo Billing (NODE_ENV=production)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anon = await createAnonApiContext(resolvedBase);
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const ep of ["/api/billing/demo", "/api/billing/demo-checkout"]) {
        const anonRes = await anon.post(ep, { data: { planCode: "PRO" } });
        expect([401, 403, 404, 405]).toContain(anonRes.status());

        if (process.env.NODE_ENV === "production") {
          const authRes = await user.context.post(ep, {
            data: { planCode: "PRO" },
          });
          expect([403, 404, 405]).toContain(authRes.status());
        }
      }
    } finally {
      await anon.dispose();
      await user.context.dispose();
    }
  });
});

test.describe("F15: Full Azerbaijani UI, Currency & Navigation Boundary Cases @tier2 @F15", () => {
  test("T2-F15-01: Print Media Stylesheet Verification (media: 'print')", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    const userCtx = await browser.newContext({ baseURL: resolvedBase });
    try {
      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      const shareRes = await user.context.post(
        `/api/valuations/${val.id}/share`,
      );
      const shareBody = (await shareRes.json()) as { shareToken?: string };

      const uPage = await userCtx.newPage();
      await loginViaUi(uPage, user.email, user.password);
      await uPage.goto(`/hesabim/hesabat/${val.id}`);
      await uPage.emulateMedia({ media: "print" });
      await expect(uPage.locator("main")).toBeVisible();
      expect(await uPage.locator("main").innerText()).toMatch(
        /məlumatlandırma/i,
      );
      const printBtn = uPage
        .getByRole("button", { name: /çap et|yazdır/i })
        .first();
      if ((await printBtn.count()) > 0) {
        const hiddenInPrint = await printBtn.evaluate((el) => {
          let cur: Element | null = el;
          while (cur) {
            if (window.getComputedStyle(cur).display === "none") return true;
            cur = cur.parentElement;
          }
          return false;
        });
        expect(hiddenInPrint).toBe(true);
      } else {
        const navHiddenInPrint = await uPage
          .locator("nav")
          .first()
          .evaluate((el) => {
            let cur: Element | null = el;
            while (cur) {
              if (window.getComputedStyle(cur).display === "none") return true;
              cur = cur.parentElement;
            }
            return false;
          });
        expect(navHiddenInPrint).toBe(true);
      }

      const aPage = await anonCtx.newPage();
      await aPage.goto(`/hesabat/${shareBody.shareToken}`);
      await aPage.emulateMedia({ media: "print" });
      await expect(aPage.locator("main")).toBeVisible();
      expect(await aPage.locator("main").innerText()).toMatch(
        /məlumatlandırma/i,
      );
    } finally {
      await anonCtx.close();
      await userCtx.close();
      await user.context.dispose();
    }
  });

  test("T2-F15-02: Extreme Narrow Mobile (320x568) & Long Label Overflow Check", async ({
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
              cityOrRegion: "Bakı",
              district: "Nərimanov",
              microDistrict: "Nəriman Nərimanov m.",
              repairLevel: "ela_dizayner",
            }),
          )
        ).body,
      );

      await page.setViewportSize({ width: 320, height: 568 });
      await loginViaUi(page, user.email, user.password);
      await page.goto(`/hesabim/hesabat/${val.id}`);

      const noOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= 321,
      );
      expect(noOverflow).toBe(true);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F15-03: Keyboard-Only Accessibility & Form Label Association", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await page.goto("/giris");
      const emailInput = page.getByLabel(/e-poçt|email/i).first();
      const passInput = page.getByLabel(/şifrə|parol/i).first();
      await expect(emailInput).toBeVisible();
      await expect(passInput).toBeVisible();

      await emailInput.focus();
      await page.keyboard.type(user.email);
      await page.keyboard.press("Tab");
      await page.keyboard.type(user.password);
      await page.keyboard.press("Enter");

      await page.waitForURL((url) => !url.pathname.startsWith("/giris"), {
        timeout: 15_000,
      });

      await page.goto("/qiymetlendirme/manual");
      const accessibleCount = await page.evaluate(() => {
        const controls = Array.from(
          document.querySelectorAll("main input, main select"),
        );
        return controls.filter((el) => {
          const id = el.getAttribute("id");
          const hasForLabel = id
            ? Boolean(document.querySelector(`label[for="${id}"]`))
            : false;
          const wrapped = Boolean(el.closest("label"));
          const aria = Boolean(
            el.getAttribute("aria-label") || el.getAttribute("aria-labelledby"),
          );
          return hasForLabel || wrapped || aria;
        }).length;
      });
      expect(accessibleCount).toBeGreaterThanOrEqual(4);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F15-04: Azerbaijani Empty-Form Validation Messages", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const route of ["/giris", "/qeydiyyat"]) {
        await page.goto(route);
        await page
          .locator("form button[type='submit'], main button")
          .first()
          .click();
        const text = await page.locator("body").innerText();
        assertAzerbaijaniUiClean(text);
        expect(text).not.toMatch(/\b(Required|Invalid input)\b/);
      }

      await loginViaUi(page, user.email, user.password);
      for (const route of [
        "/qiymetlendirme/manual",
        "/qiymetlendirme/elan-url",
      ]) {
        await page.goto(route);
        const submitBtn = page
          .locator("main button[type='submit'], main button")
          .last();
        await submitBtn.click();
        const text = await page.locator("body").innerText();
        assertAzerbaijaniUiClean(text);
        expect(text).not.toMatch(/\b(Required|Invalid input)\b/);
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F15-05: Zero NaN, undefined, [object Object] & Broken Images", async ({
    page,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const up = await uploadPhotoApi(
        user.context,
        createBrightInteriorPng("img-check.png"),
      );
      const photoId = extractUploadedPhotoId(up.body);
      const val = unwrapValuationResult(
        (
          await submitManualValuationApi(
            user.context,
            buildStandardManualInput({ photoIds: [photoId] }),
          )
        ).body,
      );

      await loginViaUi(page, user.email, user.password);
      for (const route of [
        "/",
        "/paketler",
        "/hesabim",
        `/hesabim/hesabat/${val.id}`,
      ]) {
        await page.goto(route);
        const text = await page.locator("body").innerText();
        assertAzerbaijaniUiClean(text);

        const brokenImages = await page.evaluate(() =>
          Array.from(document.querySelectorAll("img"))
            .filter((img) => {
              const style = window.getComputedStyle(img);
              return style.display !== "none" && style.visibility !== "hidden";
            })
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.getAttribute("src") ?? "no-src"),
        );
        expect(
          brokenImages,
          `Broken images on ${route}: ${brokenImages.join(", ")}`,
        ).toEqual([]);
      }
    } finally {
      await user.context.dispose();
    }
  });
});
