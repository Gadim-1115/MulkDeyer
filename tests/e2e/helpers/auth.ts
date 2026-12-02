import crypto from "node:crypto";
import fs from "node:fs";
import {
  expect,
  request as pwRequest,
  type APIRequest,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";

export interface UserMeDto {
  id: string;
  email: string;
  fullName: string;
  role: "USER" | "ADMIN";
  planTier: "FREE" | "PRO" | "AGENCY";
  credits: number;
  isActive?: boolean;
}

export interface TestUserSession {
  email: string;
  password: string;
  fullName: string;
  context: APIRequestContext;
  me: UserMeDto;
}

export function uniqueEmail(prefix = "e2e"): string {
  const rand = crypto.randomBytes(4).toString("hex");
  return `${prefix}_${Date.now()}_${rand}@mulkdeyer.test`;
}

export function extractUserDto(payload: unknown): UserMeDto {
  if (payload && typeof payload === "object" && "user" in payload) {
    return (payload as { user: UserMeDto }).user;
  }
  return payload as UserMeDto;
}

export async function createAnonApiContext(
  baseURL = "http://localhost:3000",
  extraHTTPHeaders?: Record<string, string>,
): Promise<APIRequestContext> {
  return pwRequest.newContext({ baseURL, extraHTTPHeaders });
}

export async function registerFreshUserApi(
  _ignoredOrFactory?: APIRequest | APIRequestContext,
  baseURL = "http://localhost:3000",
  overrides: {
    fullName?: string;
    email?: string;
    password?: string;
  } = {},
): Promise<TestUserSession> {
  const email = overrides.email ?? uniqueEmail("user");
  const password = overrides.password ?? "StrongPass!234";
  const fullName = overrides.fullName ?? "E2E İstifadəçi";

  const context = await pwRequest.newContext({ baseURL });
  const regRes = await context.post("/api/auth/register", {
    data: { fullName, email, password },
  });
  expect(
    regRes.status(),
    `Expected register 200/201 for ${email}, got ${regRes.status()}`,
  ).toBeLessThan(300);

  const meRes = await context.get("/api/auth/me");
  expect(meRes.status()).toBe(200);
  const meJson = (await meRes.json()) as Record<string, unknown>;
  expect(JSON.stringify(meJson)).not.toContain("passwordHash");
  const me = extractUserDto(meJson);

  return { email, password, fullName, context, me };
}

export async function loginViaApi(
  _ignoredOrFactory: APIRequest | APIRequestContext,
  baseURL: string,
  email: string,
  password: string,
): Promise<{
  context: APIRequestContext;
  response: APIResponse;
  setCookieHeaders: string[];
}> {
  const context = await pwRequest.newContext({ baseURL });
  const response = await context.post("/api/auth/login", {
    data: { email, password },
  });
  const setCookieHeaders = response
    .headersArray()
    .filter((h: { name: string; value: string }) => h.name.toLowerCase() === "set-cookie")
    .map((h: { name: string; value: string }) => h.value);

  return { context, response, setCookieHeaders };
}

export async function loginViaUi(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto("/giris");
  await page.getByLabel(/e-poçt|email/i).fill(email);
  await page.getByLabel(/şifrə|parol/i).first().fill(password);
  await page.getByRole("button", { name: /daxil ol/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/giris"), {
    timeout: 15_000,
  });
}

export async function logoutViaUi(page: Page): Promise<void> {
  const logoutBtn = page.getByRole("button", { name: /çıxış/i }).first();
  if ((await logoutBtn.count()) > 0) {
    await logoutBtn.click();
  } else {
    await page.getByRole("link", { name: /çıxış/i }).first().click();
  }
  await expect(
    page.getByRole("link", { name: /daxil ol/i }).first(),
  ).toBeVisible({ timeout: 10_000 });
}

export function getAdminCredentials(): { email: string; password: string } {
  const email = process.env.ADMIN_SEED_EMAIL;
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD environment variables are required for admin E2E tests.",
    );
  }
  return { email, password };
}

export async function getAdminApiSession(
  _ignoredOrFactory?: APIRequest | APIRequestContext,
  baseURL = "http://localhost:3000",
): Promise<{ context: APIRequestContext; me: UserMeDto }> {
  const { email, password } = getAdminCredentials();
  const { context, response } = await loginViaApi(
    pwRequest,
    baseURL,
    email,
    password,
  );
  expect(
    response.status(),
    `Admin login failed (${response.status()})`,
  ).toBe(200);
  const meRes = await context.get("/api/auth/me");
  expect(meRes.status()).toBe(200);
  const me = extractUserDto(await meRes.json());
  expect(me.role).toBe("ADMIN");
  return { context, me };
}

export function signBillingWebhook(rawBody: string): string {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error(
      "PAYMENT_WEBHOOK_SECRET environment variable is required to sign billing webhooks in E2E tests.",
    );
  }
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function readResetTokenFromTestSink(email: string): string | null {
  const logPath = process.env.E2E_RESET_TOKEN_LOG;
  if (!logPath || !fs.existsSync(logPath)) return null;
  const lines = fs.readFileSync(logPath, "utf8").split(/\r?\n/).reverse();
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line) as { email?: string; token?: string };
      if (
        parsed.email?.toLowerCase() === email.toLowerCase() &&
        typeof parsed.token === "string" &&
        parsed.token.length > 8
      ) {
        return parsed.token;
      }
    } catch {
      const match = line.match(
        new RegExp(`${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*?([A-Za-z0-9_-]{20,})`, "i"),
      );
      if (match) return match[1];
    }
  }
  return null;
}
