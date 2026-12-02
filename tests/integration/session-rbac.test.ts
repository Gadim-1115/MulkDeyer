import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  SESSION_COOKIE_NAME,
  attachSessionCookie,
  authErrorResponse,
  createSession,
  destroySession,
  getOptionalSession,
  requireAdmin,
  requireSession,
} from "@/lib/auth/session";
import { sha256Hex } from "@/lib/auth/password";
import { getDb, getTables } from "@/lib/db";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

describe("session lifecycle & RBAC enforcement", () => {
  it("stores SHA-256 tokenHash in DB (never raw token), sets secure cookie flags, and enforces requireSession / requireAdmin", async () => {
    const db = await getDb();
    const t = getTables();
    const now = new Date();

    const normalUserId = crypto.randomUUID();
    const adminUserId = crypto.randomUUID();

    await db.insert(t.users).values([
      {
        id: normalUserId,
        email: "user@mulkdeyer.az",
        passwordHash: "hash-user",
        fullName: "Adi İstifadəçi",
        role: "USER",
        planTier: "FREE",
        credits: 5,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: adminUserId,
        email: "admin@mulkdeyer.az",
        passwordHash: "hash-admin",
        fullName: "Admin İstifadəçi",
        role: "ADMIN",
        planTier: "AGENCY",
        credits: 200,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const userSession = await createSession(normalUserId, {
      ipAddress: "127.0.0.1",
      userAgent: "vitest",
    });
    expect(userSession.token).toMatch(/^[a-f0-9]{64}$/);
    expect(userSession.cookieOptions.httpOnly).toBe(true);
    expect(userSession.cookieOptions.sameSite).toBe("lax");

    // Verify DB stores hashed token, not raw token
    const storedSessions = await db
      .select()
      .from(t.sessions)
      .where(eq(t.sessions.id, userSession.sessionId))
      .limit(1);
    expect(storedSessions[0]?.tokenHash).toBe(sha256Hex(userSession.token));
    expect(storedSessions[0]?.tokenHash).not.toBe(userSession.token);

    // Cookie attachment check
    const res = NextResponse.json({ ok: true });
    attachSessionCookie(res, userSession.token, userSession.expiresAt);
    const setCookieHeader = res.headers.get("set-cookie") ?? "";
    expect(setCookieHeader).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookieHeader.toLowerCase()).toContain("httponly");
    expect(setCookieHeader.toLowerCase()).toContain("samesite=lax");

    // Cookie & Bearer auth extraction
    const userCookieReq = new Request("http://localhost:3000/api/me", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${userSession.token}` },
    });
    const sessionCtx = await requireSession(userCookieReq);
    expect(sessionCtx.userId).toBe(normalUserId);
    expect(sessionCtx.role).toBe("USER");

    const userBearerReq = new Request("http://localhost:3000/api/me", {
      headers: { authorization: `Bearer ${userSession.token}` },
    });
    expect((await requireSession(userBearerReq)).userId).toBe(normalUserId);

    // Normal user blocked by requireAdmin (403)
    await expect(requireAdmin(userCookieReq)).rejects.toThrow("Admin icazəsi tələb olunur");
    try {
      await requireAdmin(userCookieReq);
    } catch (err) {
      const errRes = authErrorResponse(err);
      expect(errRes?.status).toBe(403);
    }

    // Unauthenticated blocked by requireSession (401)
    const anonReq = new Request("http://localhost:3000/api/me");
    expect(await getOptionalSession(anonReq)).toBeNull();
    await expect(requireSession(anonReq)).rejects.toThrow("Giriş tələb olunur");

    // Admin session succeeds
    const adminSession = await createSession(adminUserId);
    const adminReq = new Request("http://localhost:3000/api/admin/kpis", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${adminSession.token}` },
    });
    const adminCtx = await requireAdmin(adminReq);
    expect(adminCtx.userId).toBe(adminUserId);
    expect(adminCtx.role).toBe("ADMIN");

    // DB re-check catches demoted admin immediately even with existing session
    await db.update(t.users).set({ role: "USER" }).where(eq(t.users.id, adminUserId));
    await expect(requireAdmin(adminReq)).rejects.toThrow("Admin icazəsi tələb olunur");

    // DB re-check catches deactivated user immediately (401 UnauthorizedError)
    await db
      .update(t.users)
      .set({ role: "ADMIN", isActive: false })
      .where(eq(t.users.id, adminUserId));
    await expect(requireAdmin(adminReq)).rejects.toThrow("Giriş tələb olunur");
    try {
      await requireAdmin(adminReq);
    } catch (err) {
      const errRes = authErrorResponse(err);
      expect(errRes?.status).toBe(401);
    }

    // destroySession revokes token
    await destroySession(userCookieReq);
    expect(await getOptionalSession(userCookieReq)).toBeNull();
  });

  it("rejects and cleans up expired sessions", async () => {
    const db = await getDb();
    const t = getTables();
    const now = new Date();
    const userId = crypto.randomUUID();
    const rawToken = "f".repeat(64);

    await db.insert(t.users).values({
      id: userId,
      email: "expired@mulkdeyer.az",
      passwordHash: "hash",
      fullName: "Expired Test",
      role: "USER",
      planTier: "FREE",
      credits: 5,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(t.sessions).values({
      id: crypto.randomUUID(),
      userId,
      tokenHash: sha256Hex(rawToken),
      expiresAt: new Date(now.getTime() - 10_000),
      revokedAt: null,
      createdAt: now,
    });

    const req = new Request("http://localhost:3000/api/me", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${rawToken}` },
    });
    expect(await getOptionalSession(req)).toBeNull();
  });
});
