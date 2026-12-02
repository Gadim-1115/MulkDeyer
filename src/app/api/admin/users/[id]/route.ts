import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { UUID_REGEX } from "@/lib/account/valuation-access";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getUserDtoById } from "@/lib/auth/users";
import { grantCreditWithTx } from "@/lib/billing/credits";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AdminUpdateUserSchema = z
  .strictObject({
    role: z.enum(["USER", "ADMIN"]).optional(),
    isActive: z.boolean().optional(),
    planTier: z.enum(["FREE", "PRO", "AGENCY"]).optional(),
    grantCredits: z
      .number()
      .int()
      .min(1, "Minimum 1 kredit əlavə edilə bilər")
      .max(10_000, "Maksimum 10 000 kredit əlavə edilə bilər")
      .optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine(
    (v) =>
      v.role !== undefined ||
      v.isActive !== undefined ||
      v.planTier !== undefined ||
      v.grantCredits !== undefined,
    "Yeniləmək üçün ən azı bir sahə göndərilməlidir",
  )
  .refine(
    (v) =>
      v.grantCredits === undefined ||
      (typeof v.reason === "string" && v.reason.trim().length >= 3),
    "Kredit əlavəsi üçün səbəb (minimum 3 simvol) qeyd edilməlidir",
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
      return NextResponse.json(
        { error: "İstifadəçi tapılmadı", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    const parsed = await parseStrictJson(req, AdminUpdateUserSchema);
    if (!parsed.ok) return parsed.response;
    const d = parsed.data;

    if (id === admin.userId && (d.role === "USER" || d.isActive === false)) {
      return NextResponse.json(
        {
          error: "Öz admin səlahiyyətinizi və ya hesabınızı deaktiv edə bilməzsiniz",
          code: "SELF_MODIFICATION_BLOCKED",
        },
        { status: 400 },
      );
    }

    const db = await getDb();
    const t = getTables();

    const targetRows = await db
      .select({
        id: t.users.id,
        email: t.users.email,
        role: t.users.role,
        isActive: t.users.isActive,
        planTier: t.users.planTier,
      })
      .from(t.users)
      .where(eq(t.users.id, id))
      .limit(1);

    const target = targetRows[0];
    if (!target) {
      return NextResponse.json(
        { error: "İstifadəçi tapılmadı", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    const now = new Date();
    const ip = getClientIp(req);

    await db.transaction(async (tx) => {
      const update: Partial<typeof t.users.$inferInsert> = {
        updatedAt: now,
      };
      if (d.role !== undefined) update.role = d.role;
      if (d.isActive !== undefined) update.isActive = d.isActive;
      if (d.planTier !== undefined) update.planTier = d.planTier;

      await tx.update(t.users).set(update).where(eq(t.users.id, id));

      if (d.isActive === false) {
        await tx
          .update(t.sessions)
          .set({ revokedAt: now })
          .where(and(eq(t.sessions.userId, id), isNull(t.sessions.revokedAt)));
      }

      if (d.grantCredits !== undefined) {
        await grantCreditWithTx(tx, {
          userId: id,
          amount: d.grantCredits,
          reason: d.reason || "admin_grant",
          idempotencyKey: `admin-grant:${id}:${crypto.randomUUID()}`,
          referenceType: "admin_user_update",
          referenceId: admin.userId,
        });
      }

      await writeAuditLog(
        {
          actorUserId: admin.userId,
          actorEmail: admin.email,
          action: "admin.user_updated",
          entityType: "user",
          entityId: id,
          details: {
            targetEmail: target.email,
            role: d.role ?? target.role,
            isActive: d.isActive ?? target.isActive,
            planTier: d.planTier ?? target.planTier,
            grantCredits: d.grantCredits ?? 0,
            reason: d.reason ?? null,
          },
          ipAddress: ip,
        },
        tx,
      );
    });

    const user = await getUserDtoById(id);
    return noStoreJson({ user });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
