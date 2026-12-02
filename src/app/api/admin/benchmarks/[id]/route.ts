import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_REGEX } from "@/lib/account/valuation-access";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";
import { toBenchmarkDto } from "../route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateBenchmarkSchema = z
  .strictObject({
    basePricePerSqmAzn: z
      .number()
      .finite()
      .min(100, "1 m² baza qiyməti minimum 100 AZN olmalıdır")
      .max(100_000, "1 m² baza qiyməti maksimum 100 000 AZN ola bilər")
      .optional(),
    yeniTikiliSqm: z
      .number()
      .finite()
      .min(100, "1 m² baza qiyməti minimum 100 AZN olmalıdır")
      .max(100_000, "1 m² baza qiyməti maksimum 100 000 AZN ola bilər")
      .optional(),
    landPricePerSotAzn: z.number().finite().min(500).max(5_000_000).optional(),
    minSpreadPct: z.number().finite().min(0.02).max(0.4).optional(),
    maxSpreadPct: z.number().finite().min(0.02).max(0.4).optional(),
    rentalYieldAnnualPct: z.number().finite().min(1).max(25).optional(),
    annualTrendPct: z.number().finite().min(-20).max(40).optional(),
    isActive: z.boolean().optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine(
    (v) =>
      v.basePricePerSqmAzn !== undefined ||
      v.yeniTikiliSqm !== undefined ||
      v.landPricePerSotAzn !== undefined ||
      v.minSpreadPct !== undefined ||
      v.maxSpreadPct !== undefined ||
      v.rentalYieldAnnualPct !== undefined ||
      v.annualTrendPct !== undefined ||
      v.isActive !== undefined,
    "Yeniləmək üçün ən azı bir sahə göndərilməlidir",
  );

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Bazar qiyməti tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const parsed = await parseStrictJson(req, UpdateBenchmarkSchema);
    if (!parsed.ok) return parsed.response;
    const d = parsed.data;

    const db = await getDb();
    const t = getTables();

    const existingRows = await db
      .select()
      .from(t.districtBenchmarks)
      .where(eq(t.districtBenchmarks.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Bazar qiyməti tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const nextSqm = d.basePricePerSqmAzn ?? d.yeniTikiliSqm;
    const now = new Date();
    const updateValues: Partial<typeof t.districtBenchmarks.$inferInsert> = {
      updatedAt: now,
    };
    if (nextSqm !== undefined) updateValues.basePricePerSqmAzn = nextSqm;
    if (d.landPricePerSotAzn !== undefined) updateValues.landPricePerSotAzn = d.landPricePerSotAzn;
    if (d.minSpreadPct !== undefined) updateValues.minSpreadPct = d.minSpreadPct;
    if (d.maxSpreadPct !== undefined) updateValues.maxSpreadPct = d.maxSpreadPct;
    if (d.rentalYieldAnnualPct !== undefined) {
      updateValues.rentalYieldAnnualPct = d.rentalYieldAnnualPct;
    }
    if (d.annualTrendPct !== undefined) updateValues.annualTrendPct = d.annualTrendPct;
    if (d.isActive !== undefined) updateValues.isActive = d.isActive;

    const updated = await db.transaction(async (tx) => {
      const rows = await tx
        .update(t.districtBenchmarks)
        .set(updateValues)
        .where(eq(t.districtBenchmarks.id, id))
        .returning();

      await writeAuditLog(
        {
          actorUserId: admin.userId,
          actorEmail: admin.email,
          action: "admin.benchmark_update",
          entityType: "district_benchmark",
          entityId: id,
          details: {
            benchmarkKey: existing.benchmarkKey,
            previousSqm: existing.basePricePerSqmAzn,
            nextSqm: nextSqm ?? existing.basePricePerSqmAzn,
            reason: d.reason ?? null,
          },
          ipAddress: getClientIp(req),
        },
        tx,
      );

      return rows[0];
    });

    return noStoreJson({ benchmark: toBenchmarkDto(updated) });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Bazar qiyməti tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const db = await getDb();
    const t = getTables();

    const deleted = await db.transaction(async (tx) => {
      const rows = await tx
        .delete(t.districtBenchmarks)
        .where(eq(t.districtBenchmarks.id, id))
        .returning({ id: t.districtBenchmarks.id, benchmarkKey: t.districtBenchmarks.benchmarkKey });

      if (rows.length > 0) {
        await writeAuditLog(
          {
            actorUserId: admin.userId,
            actorEmail: admin.email,
            action: "admin.benchmark_delete",
            entityType: "district_benchmark",
            entityId: id,
            details: { benchmarkKey: rows[0].benchmarkKey },
            ipAddress: getClientIp(req),
          },
          tx,
        );
      }
      return rows;
    });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Bazar qiyməti tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }
    return noStoreJson({ ok: true });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
