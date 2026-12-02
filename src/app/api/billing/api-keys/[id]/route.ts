import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { UUID_REGEX } from "@/lib/account/valuation-access";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { sameOriginViolation } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "API açarı tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    const db = await getDb();
    const t = getTables();
    const now = new Date();

    const updated = await db
      .update(t.agencyApiKeys)
      .set({ revokedAt: now })
      .where(
        and(
          eq(t.agencyApiKeys.id, id),
          eq(t.agencyApiKeys.userId, session.userId),
          isNull(t.agencyApiKeys.revokedAt),
        ),
      )
      .returning({ id: t.agencyApiKeys.id });

    if (updated.length === 0) {
      return NextResponse.json({ error: "API açarı tapılmadı", code: "NOT_FOUND" }, { status: 404 });
    }

    await writeAuditLog({
      actorUserId: session.userId,
      actorEmail: session.email,
      action: "billing.api_key_revoked",
      entityType: "agency_api_key",
      entityId: id,
      ipAddress: getClientIp(req),
    });

    return noStoreJson({ ok: true });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
