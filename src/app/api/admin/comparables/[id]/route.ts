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

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UpdateComparableSchema = z
  .strictObject({
    titleAz: z.string().trim().min(3).max(160).optional(),
    title: z.string().trim().min(3).max(160).optional(),
    areaSqm: z.number().finite().min(10).max(5000).optional(),
    rooms: z.number().int().min(1).max(30).optional(),
    priceAzn: z.number().finite().min(1000).max(50_000_000).optional(),
    repairLevel: z.enum(["temirsiz", "orta", "yaxsi", "ela_dizayner"]).optional(),
    isOutlier: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.titleAz !== undefined ||
      v.title !== undefined ||
      v.areaSqm !== undefined ||
      v.rooms !== undefined ||
      v.priceAzn !== undefined ||
      v.repairLevel !== undefined ||
      v.isOutlier !== undefined ||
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
      return NextResponse.json({ error: "Elan tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const parsed = await parseStrictJson(req, UpdateComparableSchema);
    if (!parsed.ok) return parsed.response;
    const d = parsed.data;

    const db = await getDb();
    const t = getTables();
    const rows = await db
      .select()
      .from(t.comparableListings)
      .where(eq(t.comparableListings.id, id))
      .limit(1);
    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: "Elan tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const nextArea = d.areaSqm ?? existing.areaSqm;
    const nextPrice = d.priceAzn !== undefined ? Math.round(d.priceAzn) : existing.priceAzn;
    const nextTitle = d.titleAz ?? d.title;

    const update: Partial<typeof t.comparableListings.$inferInsert> = {
      priceAzn: nextPrice,
      areaSqm: nextArea,
      pricePerSqmAzn: Math.round(nextPrice / nextArea),
    };
    if (nextTitle !== undefined) update.titleAz = nextTitle;
    if (d.rooms !== undefined) update.rooms = d.rooms;
    if (d.repairLevel !== undefined) update.repairLevel = d.repairLevel;
    if (d.isOutlier !== undefined) update.isOutlier = d.isOutlier;
    if (d.isActive !== undefined) update.isActive = d.isActive;

    const updated = await db.transaction(async (tx) => {
      const res = await tx
        .update(t.comparableListings)
        .set(update)
        .where(eq(t.comparableListings.id, id))
        .returning();

      await writeAuditLog(
        {
          actorUserId: admin.userId,
          actorEmail: admin.email,
          action: "admin.comparable_updated",
          entityType: "comparable_listing",
          entityId: id,
          details: { priceAzn: nextPrice, areaSqm: nextArea },
          ipAddress: getClientIp(req),
        },
        tx,
      );

      return res[0];
    });

    return noStoreJson({
      comparable: {
        ...updated,
        listedAt: updated.listedAt.toISOString(),
        createdAt: updated.createdAt.toISOString(),
      },
    });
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
      return NextResponse.json({ error: "Elan tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const db = await getDb();
    const t = getTables();

    const deleted = await db.transaction(async (tx) => {
      const rows = await tx
        .delete(t.comparableListings)
        .where(eq(t.comparableListings.id, id))
        .returning({ id: t.comparableListings.id, titleAz: t.comparableListings.titleAz });

      if (rows.length > 0) {
        await writeAuditLog(
          {
            actorUserId: admin.userId,
            actorEmail: admin.email,
            action: "admin.comparable_deleted",
            entityType: "comparable_listing",
            entityId: id,
            details: { titleAz: rows[0].titleAz },
            ipAddress: getClientIp(req),
          },
          tx,
        );
      }
      return rows;
    });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Elan tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }
    return noStoreJson({ ok: true });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
