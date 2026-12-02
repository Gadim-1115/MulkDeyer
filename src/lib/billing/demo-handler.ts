import "server-only";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { fulfillPaymentIntent } from "@/lib/billing/webhook";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { getEnv, isProduction } from "@/lib/env";
import { isFeatureEnabled } from "@/lib/flags";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

const DemoCheckoutSchema = z.strictObject({
  planCode: z.enum(["PRO", "AGENCY"]),
  billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
});

export async function handleDemoCheckout(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const env = getEnv();

    if (
      isProduction() ||
      !env.ALLOW_DEMO_BILLING ||
      !(await isFeatureEnabled("ENABLE_DEMO_BILLING", false))
    ) {
      return NextResponse.json(
        { error: "Sınaq ödənişi bu mühitdə deaktivdir", code: "DEMO_BILLING_DISABLED" },
        { status: 403 },
      );
    }

    const parsed = await parseStrictJson(req, DemoCheckoutSchema);
    if (!parsed.ok) return parsed.response;
    const { planCode, billingCycle } = parsed.data;

    await ensureSeeded();
    const db = await getDb();
    const t = getTables();

    const plans = await db
      .select()
      .from(t.subscriptionPlans)
      .where(and(eq(t.subscriptionPlans.code, planCode), eq(t.subscriptionPlans.isActive, true)))
      .limit(1);
    const plan = plans[0];
    if (!plan) {
      return NextResponse.json(
        { error: "Paket tapılmadı", code: "PLAN_NOT_FOUND" },
        { status: 404 },
      );
    }

    const amount = billingCycle === "annual" ? plan.annualPriceAzn : plan.monthlyPriceAzn;
    const creditsToGrant =
      billingCycle === "annual" ? plan.monthlyCredits * 12 : plan.monthlyCredits;
    const intentId = crypto.randomUUID();
    const now = new Date();

    await db.insert(t.paymentIntents).values({
      id: intentId,
      userId: session.userId,
      planId: plan.id,
      planCode: plan.code,
      billingCycle,
      promoCodeId: null,
      baseAmountAzn: amount,
      discountAzn: 0,
      finalAmountAzn: amount,
      creditsToGrant,
      currency: "AZN",
      status: "pending",
      provider: "demo_dev",
      providerIntentId: null,
      fulfilledAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await fulfillPaymentIntent({
      intentId,
      providerEventId: `demo_${intentId}`,
      status: "succeeded",
      rawPayload: { demo: true, planCode, billingCycle },
    });

    return noStoreJson({ ok: true, intentId, planCode, creditsToGrant }, { status: 201 });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
