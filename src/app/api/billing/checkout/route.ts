import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CheckoutSchema = z.strictObject({
  planCode: z.enum(["PRO", "AGENCY"]),
  billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
  promoCode: z.string().trim().min(2).max(40).optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const ip = getClientIp(req);

    const rl = await checkRateLimit(`billing:checkout:${session.userId}`, 20, 15 * 60 * 1000);
    if (!rl.allowed) return rateLimitedResponse(rl);

    const parsed = await parseStrictJson(req, CheckoutSchema);
    if (!parsed.ok) return parsed.response;
    const { planCode, billingCycle, promoCode } = parsed.data;

    await ensureSeeded();
    const db = await getDb();
    const t = getTables();

    const planRows = await db
      .select()
      .from(t.subscriptionPlans)
      .where(and(eq(t.subscriptionPlans.code, planCode), eq(t.subscriptionPlans.isActive, true)))
      .limit(1);

    const plan = planRows[0];
    if (!plan) {
      return NextResponse.json(
        { error: "Seçilmiş paket tapılmadı və ya aktiv deyil", code: "PLAN_NOT_FOUND" },
        { status: 404 },
      );
    }

    const baseAmountAzn =
      billingCycle === "annual" ? plan.annualPriceAzn : plan.monthlyPriceAzn;
    const creditsToGrant =
      billingCycle === "annual" ? plan.monthlyCredits * 12 : plan.monthlyCredits;

    let discountAzn = 0;
    let promoCodeId: string | null = null;
    const now = new Date();

    if (promoCode) {
      const normalizedCode = promoCode.toUpperCase();
      const promoRows = await db
        .select()
        .from(t.promoCodes)
        .where(eq(t.promoCodes.code, normalizedCode))
        .limit(1);
      const promo = promoRows[0];

      if (
        !promo ||
        !promo.isActive ||
        (promo.expiresAt && promo.expiresAt.getTime() <= now.getTime()) ||
        promo.usedCount >= promo.maxUses
      ) {
        return NextResponse.json(
          { error: "Promo kod etibarsızdır və ya müddəti bitib", code: "INVALID_PROMO" },
          { status: 400 },
        );
      }

      if (promo.type === "PERCENT_DISCOUNT") {
        const pct = Math.min(Math.max(promo.value, 1), 90);
        discountAzn = Math.round(baseAmountAzn * (pct / 100));
        promoCodeId = promo.id;
      }
    }

    const finalAmountAzn = Math.max(1, Math.round(baseAmountAzn - discountAzn));
    const intentId = crypto.randomUUID();

    await db.transaction(async (tx) => {
      await tx.insert(t.paymentIntents).values({
        id: intentId,
        userId: session.userId,
        planId: plan.id,
        planCode: plan.code,
        billingCycle,
        promoCodeId,
        baseAmountAzn,
        discountAzn,
        finalAmountAzn,
        creditsToGrant,
        currency: "AZN",
        status: "pending",
        provider: "manual_gateway",
        providerIntentId: null,
        fulfilledAt: null,
        createdAt: now,
        updatedAt: now,
      });

      await writeAuditLog(
        {
          actorUserId: session.userId,
          actorEmail: session.email,
          action: "billing.checkout_created",
          entityType: "payment_intent",
          entityId: intentId,
          details: {
            planCode: plan.code,
            billingCycle,
            baseAmountAzn,
            discountAzn,
            finalAmountAzn,
            creditsToGrant,
          },
          ipAddress: ip,
        },
        tx,
      );
    });

    return noStoreJson(
      {
        intentId,
        id: intentId,
        planCode: plan.code,
        billingCycle,
        baseAmountAzn,
        discountAzn,
        amountAzn: finalAmountAzn,
        finalAmountAzn,
        creditsToGrant,
        currency: "AZN",
        status: "pending",
      },
      { status: 201 },
    );
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
