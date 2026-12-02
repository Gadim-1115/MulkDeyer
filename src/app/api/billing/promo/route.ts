import crypto from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { grantCreditWithTx } from "@/lib/billing/credits";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PromoRedeemSchema = z.strictObject({
  code: z.string().trim().min(2, "Promo kod daxil edilməlidir").max(50),
});

class PromoError extends Error {
  readonly status: 400 | 409 | 410;
  readonly code: string;

  constructor(status: 400 | 409 | 410, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const ip = getClientIp(req);

    const rl = await checkRateLimit(`billing:promo:${session.userId}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) return rateLimitedResponse(rl);

    const parsed = await parseStrictJson(req, PromoRedeemSchema);
    if (!parsed.ok) return parsed.response;

    const normalizedCode = parsed.data.code.toUpperCase();
    await ensureSeeded();

    const db = await getDb();
    const t = getTables();
    const now = new Date();

    const outcome = await db.transaction(async (tx) => {
      const promoRows = await tx
        .select()
        .from(t.promoCodes)
        .where(eq(t.promoCodes.code, normalizedCode))
        .limit(1);

      const promo = promoRows[0];
      if (!promo) {
        throw new PromoError(400, "PROMO_NOT_FOUND", "Promo kod tapılmadı");
      }

      if (!promo.isActive) {
        throw new PromoError(400, "PROMO_INACTIVE", "Bu promo kod aktiv deyil");
      }

      if (promo.expiresAt && promo.expiresAt.getTime() <= now.getTime()) {
        throw new PromoError(410, "PROMO_EXPIRED", "Bu promo kodun müddəti bitib");
      }

      const alreadyRedeemed = await tx
        .select({ id: t.promoRedemptions.id })
        .from(t.promoRedemptions)
        .where(
          and(
            eq(t.promoRedemptions.promoCodeId, promo.id),
            eq(t.promoRedemptions.userId, session.userId),
          ),
        )
        .limit(1);

      if (alreadyRedeemed.length > 0) {
        throw new PromoError(
          409,
          "PROMO_ALREADY_REDEEMED",
          "Bu promo kodu artıq istifadə etmisiniz",
        );
      }

      const bumped = await tx
        .update(t.promoCodes)
        .set({ usedCount: sql`${t.promoCodes.usedCount} + 1` })
        .where(
          and(
            eq(t.promoCodes.id, promo.id),
            eq(t.promoCodes.isActive, true),
            lt(t.promoCodes.usedCount, promo.maxUses),
          ),
        )
        .returning({ id: t.promoCodes.id });

      if (bumped.length === 0) {
        throw new PromoError(
          409,
          "PROMO_EXHAUSTED",
          "Bu promo kodun istifadə limiti dolub",
        );
      }

      const creditsGranted =
        promo.type === "BONUS_CREDITS" ? Math.max(1, Math.round(promo.value)) : 0;

      try {
        await tx.insert(t.promoRedemptions).values({
          id: crypto.randomUUID(),
          promoCodeId: promo.id,
          userId: session.userId,
          paymentIntentId: null,
          creditsGranted,
          redeemedAt: now,
        });
      } catch {
        throw new PromoError(
          409,
          "PROMO_ALREADY_REDEEMED",
          "Bu promo kodu artıq istifadə etmisiniz",
        );
      }

      let remainingCredits = session.credits;
      if (creditsGranted > 0) {
        const creditRes = await grantCreditWithTx(tx, {
          userId: session.userId,
          amount: creditsGranted,
          reason: `promo:${promo.code}`,
          idempotencyKey: `promo:${promo.id}:${session.userId}`,
          referenceType: "promo_code",
          referenceId: promo.id,
        });
        remainingCredits = creditRes.remainingCredits;
      }

      await writeAuditLog(
        {
          actorUserId: session.userId,
          actorEmail: session.email,
          action: "billing.promo_redeemed",
          entityType: "promo_code",
          entityId: promo.id,
          details: { code: promo.code, type: promo.type, creditsGranted },
          ipAddress: ip,
        },
        tx,
      );

      return {
        ok: true as const,
        code: promo.code,
        type: promo.type,
        creditsGranted,
        remainingCredits,
      };
    });

    return noStoreJson(outcome, { status: 200 });
  } catch (err) {
    if (err instanceof PromoError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
