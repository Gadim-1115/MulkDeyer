import "server-only";
import { eq, lte } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  retryAfterSec: number;
}

export const AUTH_LOGIN_LIMIT = { limit: 8, windowMs: 15 * 60 * 1000 } as const;
export const AUTH_REGISTER_LIMIT = { limit: 10, windowMs: 60 * 60 * 1000 } as const;
export const AUTH_RESET_LIMIT = { limit: 3, windowMs: 15 * 60 * 1000 } as const;

/**
 * Coarse per-IP / per-email ceilings. Defaults are strict; operators behind shared NAT or
 * running automated suites can raise them via env (never lower than 1).
 */
export function envLimit(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, 1_000_000);
}

export const AUTH_IP_LIMITS = {
  register: () => envLimit("AUTH_REGISTER_IP_LIMIT", AUTH_REGISTER_LIMIT.limit),
  loginIp: () => envLimit("AUTH_LOGIN_IP_LIMIT", 60),
  loginEmail: () => envLimit("AUTH_LOGIN_EMAIL_LIMIT", 20),
  forgotIp: () => envLimit("AUTH_FORGOT_IP_LIMIT", 20),
  resetIp: () => envLimit("AUTH_RESET_IP_LIMIT", 20),
} as const;

export async function cleanupExpiredRateLimits(nowMs = Date.now()): Promise<void> {
  const db = await getDb();
  const t = getTables();
  await db.delete(t.rateLimitEntries).where(lte(t.rateLimitEntries.expiresAt, nowMs));
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): Promise<RateLimitResult> {
  const db = await getDb();
  const t = getTables();

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(t.rateLimitEntries)
      .where(eq(t.rateLimitEntries.key, key))
      .limit(1);

    const existing = existingRows[0];

    if (!existing || nowMs >= existing.windowStart + 2 * windowMs) {
      const expiresAt = nowMs + 2 * windowMs;
      const allowed = limit > 0;
      const initialCount = allowed ? 1 : 0;

      if (!existing) {
        await tx.insert(t.rateLimitEntries).values({
          key,
          currCount: initialCount,
          prevCount: 0,
          windowStart: nowMs,
          expiresAt,
        });
      } else {
        await tx
          .update(t.rateLimitEntries)
          .set({
            currCount: initialCount,
            prevCount: 0,
            windowStart: nowMs,
            expiresAt,
          })
          .where(eq(t.rateLimitEntries.key, key));
      }

      return {
        allowed,
        remaining: Math.max(0, limit - initialCount),
        resetAt: new Date(nowMs + windowMs),
        retryAfterSec: allowed ? 0 : Math.ceil(windowMs / 1000),
      };
    }

    let prevCount = existing.prevCount;
    let currCount = existing.currCount;
    let windowStart = existing.windowStart;

    if (nowMs >= windowStart + windowMs) {
      prevCount = currCount;
      currCount = 0;
      windowStart = windowStart + windowMs;
    }

    const elapsed = Math.max(0, nowMs - windowStart);
    const weight = Math.max(0, 1 - elapsed / windowMs);
    const effectiveCount = prevCount * weight + currCount;

    if (effectiveCount >= limit) {
      const retryAfterMs = Math.max(1000, windowMs - elapsed);
      const retryAfterSec = Math.ceil(retryAfterMs / 1000);
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(nowMs + retryAfterMs),
        retryAfterSec,
      };
    }

    const nextCurrCount = currCount + 1;
    const expiresAt = windowStart + 2 * windowMs;

    await tx
      .update(t.rateLimitEntries)
      .set({
        currCount: nextCurrCount,
        prevCount,
        windowStart,
        expiresAt,
      })
      .where(eq(t.rateLimitEntries.key, key));

    const remaining = Math.max(0, Math.floor(limit - (prevCount * weight + nextCurrCount)));

    return {
      allowed: true,
      remaining,
      resetAt: new Date(windowStart + windowMs),
      retryAfterSec: 0,
    };
  });
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "127.0.0.1";
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt.getTime() / 1000)),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(Math.max(1, result.retryAfterSec));
  }
  return headers;
}

export async function peekRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): Promise<RateLimitResult> {
  const db = await getDb();
  const t = getTables();

  const rows = await db
    .select()
    .from(t.rateLimitEntries)
    .where(eq(t.rateLimitEntries.key, key))
    .limit(1);

  const existing = rows[0];
  if (!existing || nowMs >= existing.windowStart + 2 * windowMs) {
    return {
      allowed: limit > 0,
      remaining: Math.max(0, limit),
      resetAt: new Date(nowMs + windowMs),
      retryAfterSec: limit > 0 ? 0 : Math.ceil(windowMs / 1000),
    };
  }

  let prevCount = existing.prevCount;
  let currCount = existing.currCount;
  let windowStart = existing.windowStart;

  if (nowMs >= windowStart + windowMs) {
    prevCount = currCount;
    currCount = 0;
    windowStart = windowStart + windowMs;
  }

  const elapsed = Math.max(0, nowMs - windowStart);
  const weight = Math.max(0, 1 - elapsed / windowMs);
  const effectiveCount = prevCount * weight + currCount;

  if (effectiveCount >= limit) {
    const retryAfterMs = Math.max(1000, windowMs - elapsed);
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(nowMs + retryAfterMs),
      retryAfterSec: Math.ceil(retryAfterMs / 1000),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, Math.floor(limit - effectiveCount)),
    resetAt: new Date(windowStart + windowMs),
    retryAfterSec: 0,
  };
}

export async function clearRateLimit(key: string): Promise<void> {
  const db = await getDb();
  const t = getTables();
  await db.delete(t.rateLimitEntries).where(eq(t.rateLimitEntries.key, key));
}
