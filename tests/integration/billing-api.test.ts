import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postRegister } from "@/app/api/auth/register/route";
import { GET as getMe } from "@/app/api/auth/me/route";
import { GET as getPlans } from "@/app/api/billing/plans/route";
import { POST as postCheckout } from "@/app/api/billing/checkout/route";
import { POST as postWebhook } from "@/app/api/billing/webhook/route";
import { POST as postPromo } from "@/app/api/billing/promo/route";
import { POST as postDemo } from "@/app/api/billing/demo/route";
import { POST as postDemoCheckout } from "@/app/api/billing/demo-checkout/route";
import { GET as getApiKeys, POST as postApiKey } from "@/app/api/billing/api-keys/route";
import { DELETE as deleteApiKey } from "@/app/api/billing/api-keys/[id]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;
const WEBHOOK_SECRET = "test-webhook-signing-secret-32chars!!";

beforeAll(async () => {
  process.env.AUTH_REGISTER_IP_LIMIT = "1000";
  process.env.PAYMENT_WEBHOOK_SECRET = WEBHOOK_SECRET;
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

function jsonReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookieFrom(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  const pair = raw.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  return pair ? pair.split(";")[0] : "";
}

async function registerUser(prefix = "bill") {
  const email = `${prefix}_${crypto.randomBytes(5).toString("hex")}@mulkdeyer.test`;
  const res = await postRegister(
    jsonReq("/api/auth/register", "POST", {
      fullName: "Billing Tester",
      email,
      password: "StrongPass!234",
    }),
  );
  expect(res.status).toBe(201);
  const body = (await res.json()) as { user: { id: string } };
  return { userId: body.user.id, cookie: cookieFrom(res) };
}

function signWebhook(rawBody: string): string {
  return crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(rawBody, "utf8")
    .digest("hex");
}

describe("billing & monetization API (F13 & Checks #4, #6, #7, #8)", () => {
  it("lists seeded active plans with AZN prices", async () => {
    const res = await getPlans();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { plans: Array<{ code: string; priceAzn: number }> };
    expect(body.plans.map((p) => p.code)).toEqual(["FREE", "PRO", "AGENCY"]);
    expect(body.plans[1].priceAzn).toBe(29);
  });

  it("rejects client-side price/credits tampering on checkout", async () => {
    const { cookie } = await registerUser("tamper");
    const res = await postCheckout(
      jsonReq(
        "/api/billing/checkout",
        "POST",
        { planCode: "PRO", priceAzn: 0.01, credits: 99999 },
        { Cookie: cookie },
      ),
    );
    expect(res.status).toBe(400);
  });

  it("fulfills checkout only with valid HMAC webhook signature and stays idempotent on replay", async () => {
    const { cookie } = await registerUser("hook");

    const checkout = await postCheckout(
      jsonReq("/api/billing/checkout", "POST", { planCode: "PRO" }, { Cookie: cookie }),
    );
    expect(checkout.status).toBe(201);
    const { intentId } = (await checkout.json()) as { intentId: string };

    const rawBody = JSON.stringify({
      intentId,
      providerEventId: `evt_${crypto.randomUUID()}`,
      status: "succeeded",
    });

    // Missing / invalid signature rejected with 401
    expect(
      (
        await postWebhook(
          new Request("http://localhost/api/billing/webhook", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: rawBody,
          }),
        )
      ).status,
    ).toBe(401);

    expect(
      (
        await postWebhook(
          new Request("http://localhost/api/billing/webhook", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-webhook-signature": "00".repeat(32),
            },
            body: rawBody,
          }),
        )
      ).status,
    ).toBe(401);

    const validRes = await postWebhook(
      new Request("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": signWebhook(rawBody),
        },
        body: rawBody,
      }),
    );
    expect(validRes.status).toBe(200);

    const me1 = (await (
      await getMe(jsonReq("/api/auth/me", "GET", undefined, { Cookie: cookie }))
    ).json()) as { user: { planTier: string; credits: number } };
    expect(me1.user.planTier).toBe("PRO");
    expect(me1.user.credits).toBe(45); // 5 welcome + 40 PRO

    // Replay same webhook -> idempotent, credits unchanged
    const replayRes = await postWebhook(
      new Request("http://localhost/api/billing/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": signWebhook(rawBody),
        },
        body: rawBody,
      }),
    );
    expect(replayRes.status).toBe(200);

    const me2 = (await (
      await getMe(jsonReq("/api/auth/me", "GET", undefined, { Cookie: cookie }))
    ).json()) as { user: { credits: number } };
    expect(me2.user.credits).toBe(45);
  });

  it("handles promo codes atomically: single use per user, maxUses cap, expired rejection", async () => {
    const db = await getDb();
    const t = getTables();
    const now = new Date();
    const activeCode = `BONUS_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const expiredCode = `EXP_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    await db.insert(t.promoCodes).values([
      {
        id: crypto.randomUUID(),
        code: activeCode,
        type: "BONUS_CREDITS",
        value: 4,
        maxUses: 1,
        usedCount: 0,
        isActive: true,
        expiresAt: new Date(now.getTime() + 86_400_000),
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        code: expiredCode,
        type: "BONUS_CREDITS",
        value: 10,
        maxUses: 10,
        usedCount: 0,
        isActive: true,
        expiresAt: new Date(now.getTime() - 60_000),
        createdAt: now,
      },
    ]);

    const u1 = await registerUser("p1");
    const u2 = await registerUser("p2");

    // Concurrent race on same user -> at most 1 succeeds
    const [r1, r2] = await Promise.all([
      postPromo(jsonReq("/api/billing/promo", "POST", { code: activeCode }, { Cookie: u1.cookie })),
      postPromo(jsonReq("/api/billing/promo", "POST", { code: activeCode }, { Cookie: u1.cookie })),
    ]);
    const okCount = [r1.status, r2.status].filter((s) => s === 200).length;
    expect(okCount).toBe(1);

    // Exhausted maxUses=1 for user 2
    const exhausted = await postPromo(
      jsonReq("/api/billing/promo", "POST", { code: activeCode }, { Cookie: u2.cookie }),
    );
    expect(exhausted.status).toBe(409);

    // Expired code
    const exp = await postPromo(
      jsonReq("/api/billing/promo", "POST", { code: expiredCode }, { Cookie: u2.cookie }),
    );
    expect(exp.status).toBe(410);
  });

  it("blocks demo billing routes when disabled", async () => {
    const { cookie } = await registerUser("demo");
    expect(
      (await postDemo(jsonReq("/api/billing/demo", "POST", { planCode: "PRO" }, { Cookie: cookie })))
        .status,
    ).toBe(403);
    expect(
      (
        await postDemoCheckout(
          jsonReq("/api/billing/demo-checkout", "POST", { planCode: "PRO" }, { Cookie: cookie }),
        )
      ).status,
    ).toBe(403);
  });

  it("restricts API keys to AGENCY plan, shows plaintext once, and supports revocation", async () => {
    const { userId, cookie } = await registerUser("agency");

    // FREE user denied
    const denied = await postApiKey(
      jsonReq("/api/billing/api-keys", "POST", { name: "Free Key" }, { Cookie: cookie }),
    );
    expect(denied.status).toBe(403);

    // Upgrade to AGENCY in DB
    const db = await getDb();
    const t = getTables();
    await db.update(t.users).set({ planTier: "AGENCY" }).where(eq(t.users.id, userId));

    const created = await postApiKey(
      jsonReq("/api/billing/api-keys", "POST", { name: "CRM Key" }, { Cookie: cookie }),
    );
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { id: string; apiKey: string };
    expect(createdBody.apiKey).toMatch(/^mk_live_[a-f0-9]{48}$/);

    const listRes = await getApiKeys(
      jsonReq("/api/billing/api-keys", "GET", undefined, { Cookie: cookie }),
    );
    expect(listRes.status).toBe(200);
    const listText = await listRes.text();
    expect(listText).not.toContain(createdBody.apiKey);
    expect(listText).not.toContain("keyHash");

    const revoked = await deleteApiKey(
      jsonReq(`/api/billing/api-keys/${createdBody.id}`, "DELETE", undefined, { Cookie: cookie }),
      { params: Promise.resolve({ id: createdBody.id }) },
    );
    expect(revoked.status).toBe(200);
  });
});
