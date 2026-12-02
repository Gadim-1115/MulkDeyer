import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getUserDtoById } from "@/lib/auth/users";
import { getDb, getTables } from "@/lib/db";
import { ProfileUpdateSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  try {
    const session = await requireSession(req);
    const user = await getUserDtoById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "Giriş tələb olunur", code: "UNAUTHORIZED" }, { status: 401 });
    }
    return noStoreJson({ user });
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
    const session = await requireSession(req);

    // Check #8: strict allowlist (fullName, phone, preferredRegion). role/credits/planTier => 400.
    const parsed = await parseStrictJson(req, ProfileUpdateSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const update: {
      fullName?: string;
      phone?: string | null;
      preferredRegion?: string | null;
      updatedAt: Date;
    } = { updatedAt: new Date() };
    if (body.fullName !== undefined) update.fullName = body.fullName;
    if (body.phone !== undefined) update.phone = body.phone === "" ? null : body.phone;
    if (body.preferredRegion !== undefined) {
      update.preferredRegion = body.preferredRegion === "" ? null : body.preferredRegion;
    }

    const db = await getDb();
    const t = getTables();
    await db.update(t.users).set(update).where(eq(t.users.id, session.userId));

    await writeAuditLog({
      actorUserId: session.userId,
      actorEmail: session.email,
      action: "account.profile_update",
      entityType: "user",
      entityId: session.userId,
      ipAddress: getClientIp(req),
    });

    const user = await getUserDtoById(session.userId);
    return noStoreJson({ user });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
