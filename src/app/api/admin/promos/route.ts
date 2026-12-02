import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreatePromoSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(2, "Promo kod ən azı 2 simvol olmalıdır")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Promo kod yalnız hərf, rəqəm, _ və - ola bilər"),
  bonusCredits: z.number().int().min(1).max(1000).optional(),
  type: z.enum(["BONUS_CREDITS", "PERCENT_DISCOUNT"]).optional(),
  value: z.number().finite().positive().max(1000).optional(),
  maxUses: z.number().int().min(1).max(100_000).default(50),
  isActive: z.boolean().default(true),
  expiresAt: z.string().datetime().nullable().optional(),
});

const TogglePromoSchema = z.strictObject({
  id: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    const db = await getDb();
    const t = getTables();

    const [promos, intents] = await Promise.all([
      db.select().from(t.promoCodes).orderBy(desc(t.promoCodes.createdAt)),
      db
        .select({
          id: t.paymentIntents.id,
          userId: t.paymentIntents.userId,
          userEmail: t.users.email,
          planCode: t.paymentIntents.planCode,
          billingCycle: t.paymentIntents.billingCycle,
          finalAmountAzn: t.paymentIntents.finalAmountAzn,
          creditsToGrant: t.paymentIntents.creditsToGrant,
          status: t.paymentIntents.status,
          provider: t.paymentIntents.provider,
          createdAt: t.paymentIntents.createdAt,
        })
        .from(t.paymentIntents)
        .leftJoin(t.users, eq(t.paymentIntents.userId, t.users.id))
        .orderBy(desc(t.paymentIntents.createdAt))
        .limit(50),
    ]);

    return noStoreJson({
      promos: promos.map((p) => ({
        ...p,
        expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      paymentIntents: intents.map((it) => ({
        id: it.id,
        userEmail: it.userEmail ?? "-",
        planCode: it.planCode,
        billingCycle: it.billingCycle,
        finalAmountAzn: it.finalAmountAzn,
        creditsToGrant: it.creditsToGrant,
        status: it.status,
        provider: it.provider,
        createdAt: it.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const admin = await requireAdmin(req);
    const parsed = await parseStrictJson(req, CreatePromoSchema);
    if (!parsed.ok) return parsed.response;
    const d = parsed.data;

    const code = d.code.toUpperCase();
    const promoType = d.type ?? "BONUS_CREDITS";
    const value =
      promoType === "BONUS_CREDITS"
        ? (d.bonusCredits ?? (d.value ? Math.round(d.value) : 5))
        : (d.value ?? 10);

    if (promoType === "PERCENT_DISCOUNT" && (value < 1 || value > 90)) {
      return NextResponse.json(
        { error: "Faiz endirimi 1 ilə 90 arasında olmalıdır", code: "VALIDATION_ERROR" },
        { status: 400 },
      );
    }

    const db = await getDb();
    const t = getTables();

    const existing = await db
      .select({ id: t.promoCodes.id })
      .from(t.promoCodes)
      .where(eq(t.promoCodes.code, code))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Bu promo kod artıq mövcuddur", code: "DUPLICATE_CODE" },
        { status: 409 },
      );
    }

    const id = crypto.randomUUID();
    const now = new Date();
    const expiresAt = d.expiresAt ? new Date(d.expiresAt) : null;

    const row = {
      id,
      code,
      type: promoType,
      value,
      maxUses: d.maxUses,
      usedCount: 0,
      isActive: d.isActive,
      expiresAt,
      createdAt: now,
    };

    await db.transaction(async (tx) => {
      await tx.insert(t.promoCodes).values(row);
      await writeAuditLog(
        {
          actorUserId: admin.userId,
          actorEmail: admin.email,
          action: "admin.promo_created",
          entityType: "promo_code",
          entityId: id,
          details: { code, type: promoType, value, maxUses: d.maxUses },
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    return noStoreJson(
      {
        id,
        promo: {
          ...row,
          expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function PATCH(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const admin = await requireAdmin(req);
    const parsed = await parseStrictJson(req, TogglePromoSchema);
    if (!parsed.ok) return parsed.response;

    const db = await getDb();
    const t = getTables();

    const updated = await db
      .update(t.promoCodes)
      .set({ isActive: parsed.data.isActive })
      .where(eq(t.promoCodes.id, parsed.data.id))
      .returning();

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "Promo kod tapılmadı", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    await writeAuditLog({
      actorUserId: admin.userId,
      actorEmail: admin.email,
      action: "admin.promo_toggled",
      entityType: "promo_code",
      entityId: parsed.data.id,
      details: { code: updated[0].code, isActive: parsed.data.isActive },
      ipAddress: getClientIp(req),
    });

    return noStoreJson({
      promo: {
        ...updated[0],
        expiresAt: updated[0].expiresAt ? updated[0].expiresAt.toISOString() : null,
        createdAt: updated[0].createdAt.toISOString(),
      },
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
