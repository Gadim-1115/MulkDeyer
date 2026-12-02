import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/auth/audit";
import { hashPassword, sha256Hex } from "@/lib/auth/password";
import {
  AUTH_IP_LIMITS,
  AUTH_RESET_LIMIT,
  checkRateLimit,
  getClientIp,
} from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { ResetPasswordSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INVALID_TOKEN = {
  error: "Sıfırlama linki yanlışdır və ya müddəti bitib",
  code: "INVALID_RESET_TOKEN",
} as const;

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  await ensureSeeded();
  const ip = getClientIp(req);

  const rlIp = await checkRateLimit(
    `auth:reset:ip:${ip}`,
    AUTH_IP_LIMITS.resetIp(),
    AUTH_RESET_LIMIT.windowMs,
  );
  if (!rlIp.allowed) return rateLimitedResponse(rlIp);

  const parsed = await parseStrictJson(req, ResetPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const { token, password } = parsed.data;

  const db = await getDb();
  const t = getTables();
  const tokenHash = sha256Hex(token);
  const now = new Date();

  const rows = await db
    .select({
      id: t.passwordResetTokens.id,
      userId: t.passwordResetTokens.userId,
    })
    .from(t.passwordResetTokens)
    .where(
      and(
        eq(t.passwordResetTokens.tokenHash, tokenHash),
        isNull(t.passwordResetTokens.usedAt),
        gt(t.passwordResetTokens.expiresAt, now),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) {
    return NextResponse.json(INVALID_TOKEN, { status: 400 });
  }

  const passwordHash = await hashPassword(password);

  const outcome = await db.transaction(async (tx) => {
    // Atomic single-use consumption (Check #7): only one concurrent request can flip usedAt.
    const consumed = await tx
      .update(t.passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(t.passwordResetTokens.id, row.id),
          isNull(t.passwordResetTokens.usedAt),
          gt(t.passwordResetTokens.expiresAt, now),
        ),
      )
      .returning({ id: t.passwordResetTokens.id });
    if (consumed.length === 0) return null;

    const updated = await tx
      .update(t.users)
      .set({ passwordHash, updatedAt: now })
      .where(and(eq(t.users.id, row.userId), eq(t.users.isActive, true)))
      .returning({ id: t.users.id, email: t.users.email });
    if (updated.length === 0) return null;

    // Revoke every existing session after a password reset.
    await tx
      .update(t.sessions)
      .set({ revokedAt: now })
      .where(and(eq(t.sessions.userId, row.userId), isNull(t.sessions.revokedAt)));

    await writeAuditLog(
      {
        actorUserId: updated[0].id,
        actorEmail: updated[0].email,
        action: "auth.password_reset",
        entityType: "user",
        entityId: updated[0].id,
        ipAddress: ip,
      },
      tx,
    );
    return updated[0].id;
  });

  if (!outcome) {
    return NextResponse.json(INVALID_TOKEN, { status: 400 });
  }
  return noStoreJson({ ok: true, message: "Şifrəniz uğurla yeniləndi. İndi daxil ola bilərsiniz." });
}
