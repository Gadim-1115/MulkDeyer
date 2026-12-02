import "server-only";
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb, getTables } from "@/lib/db";
import type { PlanTier, UserRole } from "@/lib/db/types";
import { generateOpaqueToken, sha256Hex } from "./password";

export const SESSION_COOKIE_NAME = "mulkdeyer_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/;

export interface SessionContext {
  sessionId: string;
  userId: string;
  role: UserRole;
  planTier: PlanTier;
  credits: number;
  email: string;
  fullName: string;
}

export class AuthError extends Error {
  readonly status: 401 | 403;
  readonly code: "UNAUTHORIZED" | "FORBIDDEN";

  constructor(status: 401 | 403, code: "UNAUTHORIZED" | "FORBIDDEN", message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

export class UnauthorizedError extends AuthError {
  constructor(message = "Giriş tələb olunur") {
    super(401, "UNAUTHORIZED", message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AuthError {
  constructor(message = "Bu əməliyyat üçün icazəniz yoxdur") {
    super(403, "FORBIDDEN", message);
    this.name = "ForbiddenError";
  }
}

export function authErrorResponse(err: unknown): NextResponse | null {
  if (err instanceof AuthError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status },
    );
  }
  return null;
}

export interface CreateSessionResult {
  sessionId: string;
  token: string;
  expiresAt: Date;
  cookieOptions: {
    name: string;
    value: string;
    httpOnly: true;
    sameSite: "lax";
    secure: boolean;
    path: string;
    maxAge: number;
    expires: Date;
  };
}

export function buildSessionCookieOptions(token: string, expiresAt: Date) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    expires: expiresAt,
  };
}

export async function createSession(
  userId: string,
  meta?: { ipAddress?: string | null; userAgent?: string | null },
): Promise<CreateSessionResult> {
  const db = await getDb();
  const t = getTables();

  const sessionId = crypto.randomUUID();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  await db.insert(t.sessions).values({
    id: sessionId,
    userId,
    tokenHash,
    ipAddress: meta?.ipAddress ?? null,
    userAgent: meta?.userAgent?.slice(0, 512) ?? null,
    expiresAt,
    revokedAt: null,
    createdAt: now,
  });

  return {
    sessionId,
    token: rawToken,
    expiresAt,
    cookieOptions: buildSessionCookieOptions(rawToken, expiresAt),
  };
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  expiresAt: Date,
): NextResponse {
  res.cookies.set(buildSessionCookieOptions(token, expiresAt));
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
  return res;
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export async function extractSessionToken(req?: Request): Promise<string | null> {
  let raw: string | null = null;

  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      raw = authHeader.slice(7).trim();
    } else {
      raw = parseCookieHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
    }
  } else {
    try {
      const cookieStore = await cookies();
      raw = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
    } catch {
      raw = null;
    }
  }

  if (!raw || !TOKEN_HEX_REGEX.test(raw)) {
    return null;
  }
  return raw;
}

export async function hasPresentedSessionCredential(
  req?: Request,
): Promise<boolean> {
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      return authHeader.slice(7).trim().length > 0;
    }
    const cookieVal = parseCookieHeader(
      req.headers.get("cookie"),
      SESSION_COOKIE_NAME,
    );
    return Boolean(cookieVal && cookieVal.trim().length > 0);
  }
  try {
    const cookieStore = await cookies();
    return Boolean(cookieStore.get(SESSION_COOKIE_NAME)?.value?.trim());
  } catch {
    return false;
  }
}

export async function getOptionalSession(req?: Request): Promise<SessionContext | null> {
  const token = await extractSessionToken(req);
  if (!token) {
    return null;
  }

  const db = await getDb();
  const t = getTables();
  const tokenHash = sha256Hex(token);

  const rows = await db
    .select({
      sessionId: t.sessions.id,
      expiresAt: t.sessions.expiresAt,
      revokedAt: t.sessions.revokedAt,
      userId: t.users.id,
      role: t.users.role,
      planTier: t.users.planTier,
      credits: t.users.credits,
      email: t.users.email,
      fullName: t.users.fullName,
      isActive: t.users.isActive,
    })
    .from(t.sessions)
    .innerJoin(t.users, eq(t.sessions.userId, t.users.id))
    .where(eq(t.sessions.tokenHash, tokenHash))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  if (row.revokedAt) {
    return null;
  }

  const now = new Date();
  if (row.expiresAt.getTime() <= now.getTime()) {
    await db.delete(t.sessions).where(eq(t.sessions.id, row.sessionId));
    return null;
  }

  if (!row.isActive) {
    return null;
  }

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    role: row.role,
    planTier: row.planTier,
    credits: row.credits,
    email: row.email,
    fullName: row.fullName,
  };
}

export async function requireSession(req?: Request): Promise<SessionContext> {
  const ctx = await getOptionalSession(req);
  if (!ctx) {
    throw new UnauthorizedError("Giriş tələb olunur");
  }
  return ctx;
}

export async function requireAdmin(req?: Request): Promise<SessionContext> {
  const session = await requireSession(req);
  const db = await getDb();
  const t = getTables();

  // Explicitly re-verify role & active status from the DB on every admin request (Check #1)
  const rows = await db
    .select({
      id: t.users.id,
      role: t.users.role,
      planTier: t.users.planTier,
      credits: t.users.credits,
      email: t.users.email,
      fullName: t.users.fullName,
      isActive: t.users.isActive,
    })
    .from(t.users)
    .where(eq(t.users.id, session.userId))
    .limit(1);

  const user = rows[0];
  if (!user || !user.isActive) {
    throw new UnauthorizedError("Hesab aktiv deyil və ya tapılmadı");
  }

  if (user.role !== "ADMIN") {
    throw new ForbiddenError("Admin icazəsi tələb olunur");
  }

  return {
    sessionId: session.sessionId,
    userId: user.id,
    role: user.role,
    planTier: user.planTier,
    credits: user.credits,
    email: user.email,
    fullName: user.fullName,
  };
}

export async function destroySession(req?: Request): Promise<void> {
  const token = await extractSessionToken(req);
  if (!token) {
    return;
  }
  const db = await getDb();
  const t = getTables();
  const tokenHash = sha256Hex(token);
  await db
    .update(t.sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(t.sessions.tokenHash, tokenHash), isNull(t.sessions.revokedAt)));
}

export async function destroyAllUserSessions(userId: string): Promise<void> {
  const db = await getDb();
  const t = getTables();
  await db
    .update(t.sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(t.sessions.userId, userId), isNull(t.sessions.revokedAt)));
}
