import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/auth/audit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  AUTH_IP_LIMITS,
  AUTH_LOGIN_LIMIT,
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  peekRateLimit,
} from "@/lib/auth/rate-limit";
import { noStoreJson, rateLimitedResponse } from "@/lib/auth/responses";
import { attachSessionCookie, createSession } from "@/lib/auth/session";
import { getUserDtoById } from "@/lib/auth/users";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { isFeatureEnabled } from "@/lib/flags";
import { LoginSchema } from "@/lib/security/auth-schemas";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INVALID_CREDENTIALS_BODY = {
  error: "E-poçt və ya şifrə yanlışdır",
  code: "INVALID_CREDENTIALS",
} as const;

let dummyHashPromise: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("mulkdeyer-timing-parity-dummy-password");
  return dummyHashPromise;
}

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  await ensureSeeded();
  const ip = getClientIp(req);

  const parsed = await parseStrictJson(req, LoginSchema);
  if (!parsed.ok) return parsed.response;
  const { email, password } = parsed.data;

  const pairKey = `auth:login:pair:${ip}:${email}`;
  const emailKey = `auth:login:email:${email}`;
  const ipKey = `auth:login:ip:${ip}`;

  // Check #9: enforce active lockouts before verifying credentials (even with valid password).
  const [peekPair, peekEmail, peekIp] = await Promise.all([
    peekRateLimit(pairKey, AUTH_LOGIN_LIMIT.limit, AUTH_LOGIN_LIMIT.windowMs),
    peekRateLimit(emailKey, AUTH_IP_LIMITS.loginEmail(), 60 * 60 * 1000),
    peekRateLimit(ipKey, AUTH_IP_LIMITS.loginIp(), AUTH_LOGIN_LIMIT.windowMs),
  ]);
  if (!peekPair.allowed) return rateLimitedResponse(peekPair);
  if (!peekEmail.allowed) return rateLimitedResponse(peekEmail);
  if (!peekIp.allowed) return rateLimitedResponse(peekIp);

  const db = await getDb();
  const t = getTables();
  const rows = await db
    .select({
      id: t.users.id,
      email: t.users.email,
      passwordHash: t.users.passwordHash,
      role: t.users.role,
      isActive: t.users.isActive,
    })
    .from(t.users)
    .where(eq(t.users.email, email))
    .limit(1);
  const user = rows[0];

  const passwordOk = await verifyPassword(
    password,
    user ? user.passwordHash : await getDummyHash(),
  );
  if (!user || !passwordOk || !user.isActive) {
    // Only failed attempts consume brute-force budget.
    const rlPair = await checkRateLimit(
      pairKey,
      AUTH_LOGIN_LIMIT.limit,
      AUTH_LOGIN_LIMIT.windowMs,
    );
    if (!rlPair.allowed) return rateLimitedResponse(rlPair);

    const rlEmail = await checkRateLimit(
      emailKey,
      AUTH_IP_LIMITS.loginEmail(),
      60 * 60 * 1000,
    );
    if (!rlEmail.allowed) return rateLimitedResponse(rlEmail);

    const rlIp = await checkRateLimit(
      ipKey,
      AUTH_IP_LIMITS.loginIp(),
      AUTH_LOGIN_LIMIT.windowMs,
    );
    if (!rlIp.allowed) return rateLimitedResponse(rlIp);

    return NextResponse.json(INVALID_CREDENTIALS_BODY, { status: 401 });
  }

  if (user.role !== "ADMIN" && (await isFeatureEnabled("MAINTENANCE_MODE", false))) {
    return NextResponse.json(
      { error: "Sistemdə texniki baxış gedir. Bir az sonra yenidən cəhd edin.", code: "MAINTENANCE" },
      { status: 503 },
    );
  }

  await clearRateLimit(pairKey);

  const now = new Date();
  await db.update(t.users).set({ lastLoginAt: now, updatedAt: now }).where(eq(t.users.id, user.id));
  if (user.role === "ADMIN") {
    await writeAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      action: "auth.admin_login",
      entityType: "user",
      entityId: user.id,
      ipAddress: ip,
    });
  }

  const session = await createSession(user.id, {
    ipAddress: ip,
    userAgent: req.headers.get("user-agent"),
  });
  const dto = await getUserDtoById(user.id);
  const res = noStoreJson({ user: dto }, { status: 200 });
  return attachSessionCookie(res, session.token, session.expiresAt);
}
