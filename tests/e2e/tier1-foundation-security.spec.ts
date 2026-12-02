import { expect, test } from "@playwright/test";
import {
  MASS_ASSIGNMENT_FIELDS,
} from "./fixtures/test-data";
import {
  createAnonApiContext,
  loginViaApi,
  loginViaUi,
  registerFreshUserApi,
  uniqueEmail,
} from "./helpers/auth";
import {
  assertNoSecretsInPage,
  assertNoSecretsInText,
  attachErrorCollectors,
} from "./helpers/assertions";
import { navLocators } from "./helpers/locators";

test.describe("F1: Foundation, DB & /api/health @tier1 @F1", () => {
  test("T1-F1-01: /api/health healthy DB & storage JSON", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"] ?? "").toContain("application/json");

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.db).toBeTruthy();
    expect(body.storage).toBeTruthy();
    expect(typeof body.timestamp).toBe("string");
    expect(Number.isNaN(Date.parse(String(body.timestamp)))).toBe(false);
  });

  test("T1-F1-02: Landing page SSR load & brand identity", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = attachErrorCollectors(page);

    const res = await page.goto("/");
    expect(res?.status()).toBe(200);

    const htmlLang = await page.locator("html").getAttribute("lang");
    expect(htmlLang?.toLowerCase()).toContain("az");
    await expect(page).toHaveTitle(/MülkDəyər/i);

    await expect(
      page.getByRole("heading", {
        name: /azərbaycan daşınmaz əmlak bazarı üçün dəqiq və şəffaf qiymətləndirmə/i,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: /elan linkini yoxla/i }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /əl ilə qiymətləndir/i }).first(),
    ).toBeVisible();

    errors.assertClean();
  });

  test("T1-F1-03: Core navigation links & route reachability", async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await page.goto("/");

    const routes: Array<{
      locator: () => ReturnType<typeof navLocators.home>;
      expectedPath: string;
      headingRegex: RegExp;
    }> = [
      {
        locator: () => navLocators.urlValuation(page),
        expectedPath: "/qiymetlendirme/elan-url",
        headingRegex: /elan linki/i,
      },
      {
        locator: () => navLocators.manualValuation(page),
        expectedPath: "/qiymetlendirme/manual",
        headingRegex: /əl ilə/i,
      },
      {
        locator: () => navLocators.plans(page),
        expectedPath: "/paketler",
        headingRegex: /paketlər|tariflər/i,
      },
      {
        locator: () => navLocators.login(page),
        expectedPath: "/giris",
        headingRegex: /daxil ol/i,
      },
      {
        locator: () => navLocators.home(page),
        expectedPath: "/",
        headingRegex: /mülkdəyər|daşınmaz əmlak/i,
      },
    ];

    for (const r of routes) {
      await Promise.all([
        page.waitForURL((url) => url.pathname === r.expectedPath, {
          timeout: 15_000,
        }),
        r.locator().click(),
      ]);
      await expect(page.locator("main")).toBeVisible();
      await expect(
        page.getByRole("heading").filter({ hasText: r.headingRegex }).first(),
      ).toBeVisible();
    }

    errors.assertClean();
  });

  test("T1-F1-04: Zero env/secret/stack leak in /api/health", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const raw = await res.text();
    assertNoSecretsInText(raw);
    expect(raw).not.toContain("file:");
    expect(raw).not.toContain("postgres://");
  });

  test("T1-F1-05: Responsive Azerbaijani rendering on mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = attachErrorCollectors(page);

    for (const path of ["/", "/qiymetlendirme/manual"]) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow on ${path} at 390px`).toBe(true);

      const text = await page.locator("body").innerText();
      expect(text).toMatch(/[əöüğşçı]/i);
      expect(text).not.toContain("\uFFFD");
    }

    errors.assertClean();
  });
});

test.describe("F2: Security Core (14-Check Controls) @tier1 @F2 @security", () => {
  test("T1-F2-01: Session cookie HttpOnly & SameSite=Lax flags", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      const { response, setCookieHeaders } = await loginViaApi(
        request,
        resolvedBase,
        user.email,
        user.password,
      );
      expect(response.status()).toBe(200);
      expect(setCookieHeaders.length).toBeGreaterThan(0);

      const cookieStr = setCookieHeaders.join("; ");
      expect(cookieStr.toLowerCase()).toContain("httponly");
      expect(cookieStr.toLowerCase()).toContain("samesite=lax");

      const ctx = await browser.newContext({ baseURL: resolvedBase });
      const page = await ctx.newPage();
      try {
        await loginViaUi(page, user.email, user.password);
        const docCookie = await page.evaluate(() => document.cookie);
        expect(docCookie.toLowerCase()).not.toContain("session=");
      } finally {
        await ctx.close();
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F2-02: Protected route default-deny (401) when unauthenticated", async ({
    browser,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const anonReq = await createAnonApiContext(resolvedBase);
    try {
      for (const ep of [
        "/api/account/profile",
        "/api/account/history",
        "/api/admin/users",
      ]) {
        const res = await anonReq.get(ep);
        expect(res.status(), `Expected 401 on GET ${ep}`).toBe(401);
      }
      const postProtected = await anonReq.post("/api/billing/checkout", {
        data: { planCode: "PRO" },
      });
      expect(postProtected.status()).toBe(401);
    } finally {
      await anonReq.dispose();
    }

    const anonCtx = await browser.newContext({ baseURL: resolvedBase });
    const page = await anonCtx.newPage();
    try {
      await page.goto("/hesabim");
      expect(page.url()).toContain("/giris");

      await page.goto("/admin");
      expect(page.url()).toContain("/giris");
    } finally {
      await anonCtx.close();
    }
  });

  test("T1-F2-03: Role-based access control (USER denied /admin with 403)", async ({
    browser,
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const user = await registerFreshUserApi(request, resolvedBase);
    try {
      for (const ep of [
        "/api/admin/benchmarks",
        "/api/admin/users",
        "/api/admin/audit-logs",
      ]) {
        const res = await user.context.get(ep);
        expect(res.status(), `Expected 403 for USER on ${ep}`).toBe(403);
      }

      const ctx = await browser.newContext({ baseURL: resolvedBase });
      const page = await ctx.newPage();
      try {
        await loginViaUi(page, user.email, user.password);
        await page.goto("/admin");
        const bodyText = await page.locator("body").innerText();
        const blocked =
          !page.url().endsWith("/admin") ||
          /icazə|qadağan|yetərli səlahiyyət|403/i.test(bodyText);
        expect(blocked).toBe(true);
      } finally {
        await ctx.close();
      }
    } finally {
      await user.context.dispose();
    }
  });

  test("T1-F2-04: .strict() Zod schema & Mass Assignment rejection on signup", async ({
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const ctx = await createAnonApiContext(resolvedBase);
    try {
      const email = uniqueEmail("mass");
      const res = await ctx.post("/api/auth/register", {
        data: {
          fullName: "Test İstifadəçi",
          email,
          password: "StrongPass!234",
          ...MASS_ASSIGNMENT_FIELDS,
        },
      });
      const raw = await res.text();
      expect(raw).not.toContain("passwordHash");

      if (res.status() === 400) {
        expect(res.status()).toBe(400);
      } else {
        expect(res.status()).toBeLessThan(300);
        const meRes = await ctx.get("/api/auth/me");
        expect(meRes.status()).toBe(200);
        const meJson = (await meRes.json()) as Record<string, unknown>;
        const userObj = (meJson.user ?? meJson) as Record<string, unknown>;
        expect(userObj.role).toBe("USER");
        expect(userObj.planTier).toBe("FREE");
        expect(userObj.credits).toBe(5);
      }
    } finally {
      await ctx.dispose();
    }
  });

  test("T1-F2-05: Security headers (nosniff) & zero secrets in browser bundle", async ({
    page,
    request,
  }) => {
    const healthRes = await request.get("/api/health");
    expect(healthRes.headers()["x-content-type-options"]?.toLowerCase()).toBe(
      "nosniff",
    );

    const homeRes = await page.goto("/");
    expect(homeRes?.headers()["x-content-type-options"]?.toLowerCase()).toBe(
      "nosniff",
    );
    await assertNoSecretsInPage(page);

    const scriptSrcs = await page.evaluate(() =>
      Array.from(document.querySelectorAll("script[src]"))
        .map((s) => s.getAttribute("src"))
        .filter((s): s is string => Boolean(s && s.startsWith("/_next/static/"))),
    );

    for (const src of scriptSrcs.slice(0, 6)) {
      const jsRes = await request.get(src);
      expect(jsRes.status()).toBe(200);
      assertNoSecretsInText(await jsRes.text());
    }
  });

  test("T1-F2-06: Brute-force login rate limiting (429)", async ({
    request,
    baseURL,
  }) => {
    const resolvedBase = baseURL ?? "http://localhost:3000";
    const targetEmail = uniqueEmail("ratelimit");
    const user = await registerFreshUserApi(request, resolvedBase, {
      email: targetEmail,
    });
    const anonCtx = await createAnonApiContext(resolvedBase);

    try {
      let saw429 = false;
      for (let i = 0; i < 12; i++) {
        const res = await anonCtx.post("/api/auth/login", {
          data: { email: targetEmail, password: `WrongPass_${i}!` },
        });
        if (res.status() === 429) {
          saw429 = true;
          const body = await res.text();
          expect(body).toMatch(/cəhd|gözlə|məhdud/i);
          break;
        }
        expect(res.status()).toBe(401);
        const errBody = await res.text();
        expect(errBody).toMatch(/e-poçt və ya şifrə yanlışdır/i);
      }
      expect(saw429, "Expected HTTP 429 after repeated failed logins").toBe(true);
    } finally {
      await anonCtx.dispose();
      await user.context.dispose();
    }
  });
});
