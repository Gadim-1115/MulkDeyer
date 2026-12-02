import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { generateOpaqueToken, sha256Hex } from "@/lib/auth/password";
import {
  AUTH_IP_LIMITS,
  AUTH_RESET_LIMIT,
  checkRateLimit,
  getClientIp,
} from "@/lib/auth/rate-limit";
import { deliverPasswordReset } from "@/lib/auth/reset-delivery";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { ForgotPasswordSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESET_TTL_MS = 15 * 60 * 1000;

// Identical body for existing and non-existing accounts (anti-enumeration, Check #9).
const GENERIC_OK = {
  ok: true,
  message:
    "Əgər bu e-poçt ünvanı sistemdə mövcuddursa, şifrə sıfırlama təlimatı göndərildi.",
} as const;

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  await ensureSeeded();
  const ip = getClientIp(req);

  const parsed = await parseStrictJson(req, ForgotPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const { email } = parsed.data;

  const rlPair = await checkRateLimit(
    `auth:forgot:pair:${ip}:${email}`,
    AUTH_RESET_LIMIT.limit,
    AUTH_RESET_LIMIT.windowMs,
  );
  if (!rlPair.allowed) return rateLimitedResponse(rlPair);

  const rlIp = await checkRateLimit(
    `auth:forgot:ip:${ip}`,
    AUTH_IP_LIMITS.forgotIp(),
    AUTH_RESET_LIMIT.windowMs,
  );
  if (!rlIp.allowed) return rateLimitedResponse(rlIp);

  const db = await getDb();
  const t = getTables();
  const rows = await db
    .select({ id: t.users.id, isActive: t.users.isActive })
    .from(t.users)
    .where(eq(t.users.email, email))
    .limit(1);
  const user = rows[0];

  if (user && user.isActive) {
    const token = generateOpaqueToken(32);
    const now = new Date();
    await db.transaction(async (tx) => {
      // Invalidate older outstanding tokens so only the newest link works.
      await tx
        .update(t.passwordResetTokens)
        .set({ usedAt: now })
        .where(and(eq(t.passwordResetTokens.userId, user.id), isNull(t.passwordResetTokens.usedAt)));
      await tx.insert(t.passwordResetTokens).values({
        id: crypto.randomUUID(),
        userId: user.id,
        tokenHash: sha256Hex(token),
        attempts: 0,
        expiresAt: new Date(now.getTime() + RESET_TTL_MS),
        usedAt: null,
        createdAt: now,
      });
    });
    await deliverPasswordReset({ email, token });
  }

  return noStoreJson(GENERIC_OK);
}
