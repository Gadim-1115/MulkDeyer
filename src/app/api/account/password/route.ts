import { and, eq, isNull, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/auth/audit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { authErrorResponse, requireSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ChangePasswordSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const session = await requireSession(req);

    const rl = await checkRateLimit(`account:password:${session.userId}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) return rateLimitedResponse(rl);

    const parsed = await parseStrictJson(req, ChangePasswordSchema);
    if (!parsed.ok) return parsed.response;
    const { currentPassword, newPassword } = parsed.data;

    const db = await getDb();
    const t = getTables();
    const rows = await db
      .select({ passwordHash: t.users.passwordHash })
      .from(t.users)
      .where(eq(t.users.id, session.userId))
      .limit(1);
    const current = rows[0];
    if (!current || !(await verifyPassword(currentPassword, current.passwordHash))) {
      return NextResponse.json(
        { error: "Cari şifrə yanlışdır", code: "INVALID_CREDENTIALS" },
        { status: 401 },
      );
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(t.users)
        .set({ passwordHash, updatedAt: now })
        .where(eq(t.users.id, session.userId));
      // Sign out every other device; keep the current session alive.
      await tx
        .update(t.sessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(t.sessions.userId, session.userId),
            ne(t.sessions.id, session.sessionId),
            isNull(t.sessions.revokedAt),
          ),
        );
      await writeAuditLog(
        {
          actorUserId: session.userId,
          actorEmail: session.email,
          action: "account.password_change",
          entityType: "user",
          entityId: session.userId,
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    return noStoreJson({ ok: true, message: "Şifrəniz yeniləndi" });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
