import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  cleanupExpiredRateLimits,
  rateLimitHeaders,
} from "@/lib/auth/rate-limit";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

describe("DB-backed sliding-window rate limiter", () => {
  it("allows up to limit, blocks subsequent attempts with Retry-After, and recovers after window", async () => {
    const t0 = 1_700_000_000_000;
    const windowMs = 60_000;
    const key = "login:127.0.0.1";

    for (let i = 0; i < 5; i++) {
      const res = await checkRateLimit(key, 5, windowMs, t0 + i * 100);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(4 - i);
      expect(res.retryAfterSec).toBe(0);
    }

    const blocked = await checkRateLimit(key, 5, windowMs, t0 + 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    const headers = rateLimitHeaders(blocked);
    expect(Number(headers["Retry-After"])).toBeGreaterThan(0);
    expect(headers["X-RateLimit-Remaining"]).toBe("0");

    // Different key stays independent
    const otherKey = await checkRateLimit("login:10.0.0.2", 5, windowMs, t0 + 1000);
    expect(otherKey.allowed).toBe(true);
    expect(otherKey.remaining).toBe(4);

    // Recovers after 2 windows have elapsed
    const recovered = await checkRateLimit(key, 5, windowMs, t0 + 2 * windowMs + 1000);
    expect(recovered.allowed).toBe(true);
    expect(recovered.remaining).toBe(4);

    // Cleanup removes expired entries cleanly
    await cleanupExpiredRateLimits(t0 + 10 * windowMs);
    const afterCleanup = await checkRateLimit(key, 5, windowMs, t0 + 10 * windowMs + 100);
    expect(afterCleanup.allowed).toBe(true);
  });
});
