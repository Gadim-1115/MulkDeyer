import "server-only";
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { writeAuditLog } from "@/lib/auth/audit";
import { grantCreditWithTx } from "@/lib/billing/credits";
import { getDb, getTables } from "@/lib/db";
import type { JsonObject } from "@/lib/db/types";
import { getEnv } from "@/lib/env";

export class PaymentIntentNotFoundError extends Error {
  readonly status = 404 as const;
  readonly code = "INTENT_NOT_FOUND" as const;

  constructor(message = "Ödəniş niyyəti tapılmadı") {
    super(message);
    this.name = "PaymentIntentNotFoundError";
  }
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = getEnv().PAYMENT_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) {
    return false;
  }

  const normalized = signatureHeader.trim().replace(/^sha256=/i, "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const sigBuf = Buffer.from(normalized, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  return (
    sigBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(sigBuf, expectedBuf)
  );
}

export async function fulfillPaymentIntent(params: {
  intentId: string;
  providerEventId: string;
  status: "succeeded" | "failed" | "cancelled";
  rawPayload?: JsonObject;
}): Promise<{ ok: true; idempotent: boolean; status: string }> {
  const { intentId, providerEventId, status, rawPayload } = params;
  const db = await getDb();
  const t = getTables();

  return db.transaction(async (tx) => {
    const existingEvent = await tx
      .select({ id: t.paymentEvents.id })
      .from(t.paymentEvents)
      .where(eq(t.paymentEvents.providerEventId, providerEventId))
      .limit(1);

    if (existingEvent.length > 0) {
      return { ok: true as const, idempotent: true, status };
    }

    const intentRows = await tx
      .select()
      .from(t.paymentIntents)
      .where(eq(t.paymentIntents.id, intentId))
      .limit(1);

    const intent = intentRows[0];
    if (!intent) {
      throw new PaymentIntentNotFoundError();
    }

    const now = new Date();
    await tx.insert(t.paymentEvents).values({
      id: crypto.randomUUID(),
      paymentIntentId: intent.id,
      providerEventId,
      eventType: `payment_intent.${status}`,
      payloadJson: rawPayload ?? { intentId, providerEventId, status },
      processedAt: now,
    });

    if (status === "succeeded") {
      const updatedIntent = await tx
        .update(t.paymentIntents)
        .set({
          status: "succeeded",
          fulfilledAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(t.paymentIntents.id, intent.id),
            isNull(t.paymentIntents.fulfilledAt),
          ),
        )
        .returning({ id: t.paymentIntents.id });

      if (updatedIntent.length === 0) {
        return { ok: true as const, idempotent: true, status: "succeeded" };
      }

      await tx
        .update(t.users)
        .set({
          planTier: intent.planCode,
          updatedAt: now,
        })
        .where(eq(t.users.id, intent.userId));

      const periodDays = intent.billingCycle === "annual" ? 365 : 30;
      const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

      await tx
        .update(t.subscriptions)
        .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
        .where(
          and(
            eq(t.subscriptions.userId, intent.userId),
            eq(t.subscriptions.status, "active"),
          ),
        );

      await tx.insert(t.subscriptions).values({
        id: crypto.randomUUID(),
        userId: intent.userId,
        planId: intent.planId,
        planCode: intent.planCode,
        status: "active",
        billingCycle: intent.billingCycle,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        cancelledAt: null,
        createdAt: now,
        updatedAt: now,
      });

      await grantCreditWithTx(tx, {
        userId: intent.userId,
        amount: intent.creditsToGrant,
        reason: `plan_purchase:${intent.planCode}`,
        idempotencyKey: `payment:${intent.id}`,
        referenceType: "payment_intent",
        referenceId: intent.id,
      });

      await writeAuditLog(
        {
          actorUserId: intent.userId,
          actorEmail: null,
          action: "billing.payment_fulfilled",
          entityType: "payment_intent",
          entityId: intent.id,
          details: {
            planCode: intent.planCode,
            billingCycle: intent.billingCycle,
            finalAmountAzn: intent.finalAmountAzn,
            creditsToGrant: intent.creditsToGrant,
            providerEventId,
          },
        },
        tx,
      );

      return { ok: true as const, idempotent: false, status: "succeeded" };
    }

    await tx
      .update(t.paymentIntents)
      .set({
        status,
        updatedAt: now,
      })
      .where(
        and(
          eq(t.paymentIntents.id, intent.id),
          isNull(t.paymentIntents.fulfilledAt),
        ),
      );

    return { ok: true as const, idempotent: false, status };
  });
}
