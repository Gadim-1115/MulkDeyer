import { expect, test } from "@playwright/test";
import { createBrightInteriorPng } from "./fixtures/media";
import {
  PRICE_TAMPER_FIELDS,
  SQLI_PAYLOADS,
  UNSAFE_URL_SCHEMES,
  XSS_PAYLOADS,
  buildStandardManualInput,
} from "./fixtures/test-data";
import {
  createAnonApiContext,
  loginViaApi,
  loginViaUi,
  registerFreshUserApi,
} from "./helpers/auth";
import {
  assertNoSecretsInText,
  assertWaterfallInvariants,
  extractUploadedPhotoId,
  unwrapValuationResult,
} from "./helpers/assertions";
import {
  submitManualValuationApi,
  uploadPhotoApi,
} from "./helpers/manual-wizard";

test.describe("F1: Foundation, DB & /api/health Boundary Cases @tier2 @F1", () => {
  test("T2-F1-01: Disallowed HTTP methods on /api/health", async ({
    request,
  }) => {
    for (const method of ["post", "put", "delete", "patch"] as const) {
      const res = await request[method]("/api/health");
      expect([404, 405]).toContain(res.status());
      const body = await res.text();
      assertNoSecretsInText(body);
      expect(body).not.toMatch(/__next_error__|Application error/i);
    }
  });

  test("T2-F1-02: Concurrent /api/health burst stability", async ({
    request,
  }) => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => request.get("/api/health")),
    );

    for (const res of responses) {
      expect(res.status()).toBe(200);
      const json = (await res.json()) as Record<string, unknown>;
      expect(json.status).toBe("ok");
      expect(json.db).toBeTruthy();
      expect(json.storage).toBeTruthy();
    }
  });

  test("T2-F1-03: Unknown page & unknown API endpoint 404 handling", async ({
    page,
    request,
  }) => {
    const pageRes = await page.goto("/olmayan-sehife-123");
    expect(pageRes?.status()).toBe(404);
    const pageText = await page.locator("body").innerText();
    expect(pageText).toMatch(/tapılmadı|404|səhifə/i);
    assertNoSecretsInText(pageText);
    await expect(
      page.getByRole("link", { name: /ana səhifə|mülkdəyər/i }).first(),
    ).toBeVisible();

    const apiRes = await request.get("/api/olmayan-endpoint");
    expect(apiRes.status()).toBe(404);
    const apiBody = await apiRes.text();
    assertNoSecretsInText(apiBody);
  });

  test("T2-F1-04: Debug query noise & alternate Accept header on /api/health", async ({
    request,
  }) => {
    const res = await request.get("/api/health?debug=1&env=dump", {
      headers: { Accept: "text/html" },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"] ?? "").toContain("application/json");
    const raw = await res.text();
    assertNoSecretsInText(raw);
    const json = JSON.parse(raw) as Record<string, unknown>;
    expect(json.status).toBe("ok");
    expect(json.env).toBeUndefined();
    expect(json.debug).toBeUndefined();
  });

  test("T2-F1-05: True SSR HTML verification without client hydration", async ({
    request,
  }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("MülkDəyər");
    expect(html).toMatch(
      /Azərbaycan daşınmaz əmlak bazarı üçün dəqiq və şəffaf qiymətləndirmə/i,
    );
  });
});

test.describe("F2: Security Core Boundary Cases @tier2 @F2 @security", () => {
  test("T2-F2-01: Cross-tenant IDOR on valuations & uploaded photos", async ({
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
      const upRes = await uploadPhotoApi(
        userA.context,
        createBrightInteriorPng("idor-owner.png"),
      );
      expect(upRes.response.status()).toBeLessThan(300);
      const photoAId = extractUploadedPhotoId(upRes.body);

      const valRes = await submitManualValuationApi(
        userA.context,
        buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Səbail",
          microDistrict: "Badamdar",
          areaSqm: 135,
          photoIds: [photoAId],
        }),
      );
      expect(valRes.response.status()).toBeLessThan(300);
      const valA = unwrapValuationResult(valRes.body);
      expect(valA.id).toBeTruthy();

      const getValB = await userB.context.get(`/api/valuations/${valA.id}`);
      expect([403, 404]).toContain(getValB.status());

      const delValB = await userB.context.delete(`/api/valuations/${valA.id}`);
      expect([403, 404]).toContain(delValB.status());

      const getPhotoB = await userB.context.get(`/api/uploads/${photoAId}`);
      expect([403, 404]).toContain(getPhotoB.status());

      await loginViaUi(pageB, userB.email, userB.password);
      const uiRes = await pageB.goto(`/hesabim/hesabat/${valA.id}`);
      const uiBody = await pageB.locator("body").innerText();
      expect(
        [403, 404].includes(uiRes?.status() ?? 200) ||
          /tapılmadı|icazə|mövcud deyil|qadağan/i.test(uiBody),
      ).toBe(true);
      expect(uiBody).not.toContain("Badamdar");
    } finally {
      await ctxB.close();
      await userA.context.dispose();
      await userB.context.dispose();
    }
  });

  test("T2-F2-02: Client-side price/credit tampering in manual valuation", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const tamperedPayload = {
        ...buildStandardManualInput({
          cityOrRegion: "Bakı",
          district: "Yasamal",
          areaSqm: 90,
        }),
        ...PRICE_TAMPER_FIELDS,
      };
      const res = await user.context.post("/api/valuations/manual", {
        data: tamperedPayload,
      });

      if (res.status() === 400) {
        expect(res.status()).toBe(400);
      } else {
        expect(res.status()).toBeLessThan(300);
        const dto = unwrapValuationResult(
          (await res.json()) as Record<string, unknown>,
        );
        assertWaterfallInvariants(dto);
        expect(dto.estimatedPriceAzn).not.toBe(9999999);
        expect(dto.propertyOnlyAzn).toBeGreaterThan(50000);
        expect(dto.propertyOnlyAzn).toBeLessThan(1000000);

        const meRes = await user.context.get("/api/auth/me");
        const meJson = (await meRes.json()) as Record<string, unknown>;
        const u = (meJson.user ?? meJson) as Record<string, unknown>;
        expect(Number(u.credits)).toBe(4);
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F2-03: Stored XSS neutralization in profile & notes", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    const ctx = await browser.newContext({ baseURL: resolvedBase });
    const page = await ctx.newPage();
    const dialogs: string[] = [];
    page.on("dialog", async (d) => {
      dialogs.push(d.message());
      await d.dismiss();
    });

    try {
      const xssName = `${XSS_PAYLOADS[0]}${XSS_PAYLOADS[1]}Xəqani`;
      const xssNote = `${XSS_PAYLOADS[2]}Qeyd`;

      const patchProfile = await user.context.patch("/api/account/profile", {
        data: { fullName: xssName },
      });
      expect(patchProfile.status()).toBeLessThan(300);

      const val = unwrapValuationResult(
        (await submitManualValuationApi(user.context, buildStandardManualInput()))
          .body,
      );
      const favRes = await user.context.post("/api/account/favorites", {
        data: { valuationId: val.id, note: xssNote },
      });
      expect(favRes.status()).toBeLessThan(300);

      await loginViaUi(page, user.email, user.password);
      for (const route of [
        "/hesabim",
        "/hesabim/profil",
        "/hesabim/secilmisler",
        `/hesabim/hesabat/${val.id}`,
      ]) {
        await page.goto(route);
        const xssTriggered = await page.evaluate(
          () => (window as unknown as { __xss?: unknown }).__xss,
        );
        expect(xssTriggered).toBeUndefined();
      }

      await page.goto("/hesabim/secilmisler");
      expect(await page.locator("main").innerText()).toContain("Qeyd");
      expect(dialogs).toEqual([]);
    } finally {
      await ctx.close();
      await user.context.dispose();
    }
  });

  test("T2-F2-04: SQL injection strings in history sort & search params", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      await submitManualValuationApi(user.context, buildStandardManualInput());

      for (const payload of SQLI_PAYLOADS) {
        const res = await user.context.get(
          `/api/account/history?sortBy=${encodeURIComponent(payload)}&sortDir=${encodeURIComponent("ASC;SELECT 1")}&q=${encodeURIComponent(SQLI_PAYLOADS[0])}&sort=${encodeURIComponent(payload)}`,
        );
        expect([200, 400]).toContain(res.status());
        const body = await res.text();
        assertNoSecretsInText(body);
        expect(body).not.toMatch(/SQLITE_ERROR|syntax error|near "|PG::/i);
      }

      expect((await request.get("/api/health")).status()).toBe(200);
      expect((await user.context.get("/api/auth/me")).status()).toBe(200);
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F2-05: Logout session invalidation & forged cookie rejection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const { context: loggedInCtx, response, setCookieHeaders } =
        await loginViaApi(request, resolvedBase, user.email, user.password);
      expect(response.status()).toBe(200);
      const rawCookie = setCookieHeaders
        .map((h) => h.split(";")[0])
        .join("; ");
      expect(rawCookie.length).toBeGreaterThan(0);

      const logoutRes = await loggedInCtx.post("/api/auth/logout");
      expect(logoutRes.status()).toBeLessThan(300);

      const replayCtx = await createAnonApiContext(resolvedBase, {
        Cookie: rawCookie,
      });
      const forgedCtx = await createAnonApiContext(resolvedBase, {
        Cookie: "session=forged_token_123; mulkdeyer_session=forged_token_123",
      });
      try {
        expect((await replayCtx.get("/api/auth/me")).status()).toBe(401);
        expect((await replayCtx.get("/api/account/profile")).status()).toBe(
          401,
        );

        expect((await forgedCtx.get("/api/auth/me")).status()).toBe(401);
        expect((await forgedCtx.get("/api/account/profile")).status()).toBe(
          401,
        );
      } finally {
        await replayCtx.dispose();
        await forgedCtx.dispose();
        await loggedInCtx.dispose();
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T2-F2-06: Unsafe URL scheme (javascript: / data:) injection", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const badUrl of UNSAFE_URL_SCHEMES.slice(0, 2)) {
        const urlRes = await user.context.post("/api/valuations/url", {
          data: { url: badUrl },
        });
        expect([400, 422]).toContain(urlRes.status());

        const manualRes = await user.context.post("/api/valuations/manual", {
          data: {
            ...buildStandardManualInput(),
            sourceUrl: badUrl,
          },
        });
        expect([400, 422]).toContain(manualRes.status());
      }
    } finally {
      await user.context.dispose();
    }
  });
});
