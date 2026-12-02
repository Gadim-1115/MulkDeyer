import { describe, expect, it } from "vitest";
import {
  BCRYPT_COST,
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  timingSafeEqualStrings,
  verifyPassword,
} from "@/lib/auth/password";

describe("password & crypto primitives", () => {
  it("hashes passwords with bcrypt cost >= 12 and verifies correctly", async () => {
    expect(BCRYPT_COST).toBeGreaterThanOrEqual(12);
    const hash = await hashPassword("MulkDeyer#2026");

    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword("MulkDeyer#2026", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
    expect(await verifyPassword("MulkDeyer#2026", "")).toBe(false);
  });

  it("generates unique 64-char hex opaque tokens and deterministic SHA-256 hashes", () => {
    const t1 = generateOpaqueToken(32);
    const t2 = generateOpaqueToken(32);
    expect(t1).toMatch(/^[a-f0-9]{64}$/);
    expect(t2).toMatch(/^[a-f0-9]{64}$/);
    expect(t1).not.toBe(t2);

    const h1 = sha256Hex(t1);
    const h2 = sha256Hex(t1);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(t1);
  });

  it("compares strings in timing-safe manner across equal, unequal, and mismatched lengths", () => {
    expect(timingSafeEqualStrings("abc123", "abc123")).toBe(true);
    expect(timingSafeEqualStrings("abc123", "abc124")).toBe(false);
    expect(timingSafeEqualStrings("short", "much-longer-string")).toBe(false);
    expect(timingSafeEqualStrings("", "")).toBe(true);
  });
});
