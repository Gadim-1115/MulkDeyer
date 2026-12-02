import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/auth/audit";
import { hashPassword } from "@/lib/auth/password";
import {
  AUTH_IP_LIMITS,
  AUTH_REGISTER_LIMIT,
  checkRateLimit,
  getClientIp,
} from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { attachSessionCookie, createSession } from "@/lib/auth/session";
import { getUserDtoById } from "@/lib/auth/users";
import { grantCreditWithTx } from "@/lib/billing/credits";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { isFeatureEnabled } from "@/lib/flags";
import { sameOriginViolation } from "@/lib/security/origin";
import { RegisterSchema } from "@/lib/security/auth-schemas";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WELCOME_CREDITS = 5;

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  await ensureSeeded();
  const ip = getClientIp(req);

  const rl = await checkRateLimit(
    `auth:register:ip:${ip}`,
    AUTH_IP_LIMITS.register(),
    AUTH_REGISTER_LIMIT.windowMs,
  );
  if (!rl.allowed) {
    return rateLimitedResponse(rl, "Qeydiyyat limiti dolub. Bir az sonra yenidən cəhd edin.");
  }

  if (!(await isFeatureEnabled("ALLOW_PUBLIC_REGISTRATION", true))) {
    return NextResponse.json(
      { error: "Hazırda yeni qeydiyyat müvəqqəti dayandırılıb", code: "REGISTRATION_CLOSED" },
      { status: 403 },
    );
  }

  // Strict schema: unknown keys (role, credits, planTier, isAdmin ...) are rejected with 400 (Check #8).
  const parsed = await parseStrictJson(req, RegisterSchema);
  if (!parsed.ok) return parsed.response;
  const { fullName, email, password } = parsed.data;

  const db = await getDb();
  const t = getTables();

  const existing = await db
    .select({ id: t.users.id })
    .from(t.users)
    .where(eq(t.users.email, email))
    .limit(1);
  if (existing.length > 0) {
    return NextResponse.json(
      { error: "Bu e-poçt ünvanı ilə hesab artıq mövcuddur", code: "EMAIL_TAKEN" },
      { status: 409 },
    );
  }

  const passwordHash = await hashPassword(password);
  const userId = crypto.randomUUID();
  const now = new Date();

  try {
    await db.transaction(async (tx) => {
      await tx.insert(t.users).values({
        id: userId,
        email,
        passwordHash,
        fullName,
        phone: null,
        preferredRegion: null,
        role: "USER",
        planTier: "FREE",
        credits: 0,
        isActive: true,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
      });
      await grantCreditWithTx(tx, {
        userId,
        amount: WELCOME_CREDITS,
        reason: "welcome_bonus",
        idempotencyKey: `welcome:${userId}`,
        referenceType: "user",
        referenceId: userId,
      });
      await writeAuditLog(
        {
          actorUserId: userId,
          actorEmail: email,
          action: "auth.register",
          entityType: "user",
          entityId: userId,
          ipAddress: ip,
        },
        tx,
      );
    });
  } catch (err) {
    // Unique index race (two concurrent registrations for the same e-mail).
    const raced = await db
      .select({ id: t.users.id })
      .from(t.users)
      .where(eq(t.users.email, email))
      .limit(1);
    if (raced.length > 0) {
      return NextResponse.json(
        { error: "Bu e-poçt ünvanı ilə hesab artıq mövcuddur", code: "EMAIL_TAKEN" },
        { status: 409 },
      );
    }
    throw err;
  }

  const session = await createSession(userId, {
    ipAddress: ip,
    userAgent: req.headers.get("user-agent"),
  });
  const user = await getUserDtoById(userId);
  const res = noStoreJson({ user }, { status: 201 });
  return attachSessionCookie(res, session.token, session.expiresAt);
}
