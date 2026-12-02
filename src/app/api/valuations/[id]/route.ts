import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { findAccessibleValuation, findOwnedValuation, toValuationDto } from "@/lib/account/valuation-access";
import { writeAuditLog } from "@/lib/auth/audit";
import { getVerifiedGuestTokenHash } from "@/lib/auth/guest";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, getOptionalSession, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";
import { deleteStoredPhotoFile } from "@/lib/uploads/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "Qiymətləndirmə tapılmadı", code: "NOT_FOUND" } as const;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const session = await getOptionalSession(req);
  const guestHash = await getVerifiedGuestTokenHash(req);
  if (!session && !guestHash) {
    return NextResponse.json({ error: "Giriş tələb olunur", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const row = await findAccessibleValuation(id, session, guestHash);
  if (!row) return NextResponse.json(NOT_FOUND, { status: 404 });

  const owner = Boolean(session && (row.userId === session.userId || session.role === "ADMIN"));
  return noStoreJson({ valuation: toValuationDto(row, { owner }) });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const { id } = await context.params;

    // Ownership scoped in the query itself (Check #2); non-owners just see 404.
    const row = await findOwnedValuation(id, session.userId);
    if (!row) return NextResponse.json(NOT_FOUND, { status: 404 });

    const db = await getDb();
    const t = getTables();

    const photos = await db
      .select({ id: t.uploadedPhotos.id, storageKey: t.uploadedPhotos.storageKey })
      .from(t.uploadedPhotos)
      .where(and(eq(t.uploadedPhotos.valuationId, row.id), eq(t.uploadedPhotos.userId, session.userId)));

    await db.transaction(async (tx) => {
      await tx.delete(t.uploadedPhotos).where(
        and(eq(t.uploadedPhotos.valuationId, row.id), eq(t.uploadedPhotos.userId, session.userId)),
      );
      await tx.delete(t.valuations).where(
        and(eq(t.valuations.id, row.id), eq(t.valuations.userId, session.userId)),
      );
      await writeAuditLog(
        {
          actorUserId: session.userId,
          actorEmail: session.email,
          action: "valuation.delete",
          entityType: "valuation",
          entityId: row.id,
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    for (const photo of photos) {
      try {
        await deleteStoredPhotoFile(photo.storageKey);
      } catch {
        // file already gone; DB row is the source of truth
      }
    }

    return noStoreJson({ ok: true });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
