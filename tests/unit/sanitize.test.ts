import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  allowlistSortColumn,
  allowlistSortDirection,
  formatZodErrorsAz,
  parseStrictJson,
  sanitizeHttpUrl,
  sanitizeSafeNextPath,
  toUserDto,
} from "@/lib/security/sanitize";

describe("sanitize & DTO security helpers", () => {
  it("sanitizes HTTP/HTTPS URLs and blocks unsafe schemes, credentials, and control chars", () => {
    expect(sanitizeHttpUrl("https://bina.az/items/123")).toBe("https://bina.az/items/123");
    expect(sanitizeHttpUrl("http://tap.az/elan/456")).toBe("http://tap.az/elan/456");
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeHttpUrl("file:///etc/passwd")).toBeNull();
    expect(sanitizeHttpUrl("https://user:pass@bina.az/items/1")).toBeNull();
    expect(sanitizeHttpUrl("https://bina.az/\nSet-Cookie: a=b")).toBeNull();
    expect(sanitizeHttpUrl(`https://bina.az/${"a".repeat(2050)}`)).toBeNull();
    expect(sanitizeHttpUrl("not-a-url")).toBeNull();
  });

  it("validates safe redirect next paths against open-redirect payloads", () => {
    expect(sanitizeSafeNextPath("/hesabim")).toBe("/hesabim");
    expect(sanitizeSafeNextPath("/admin/bazar-qiymetleri?page=2")).toBe(
      "/admin/bazar-qiymetleri?page=2",
    );
    expect(sanitizeSafeNextPath("https://evil.example")).toBe("/hesabim");
    expect(sanitizeSafeNextPath("//evil.example")).toBe("/hesabim");
    expect(sanitizeSafeNextPath("/\\evil.example")).toBe("/hesabim");
  });

  it("strips passwordHash and unexpected fields in toUserDto", () => {
    const rawUser = {
      id: "u-1",
      email: "user@mulkdeyer.az",
      fullName: "Əli Vəliyev",
      phone: "+994501234567",
      preferredRegion: "baki",
      role: "USER" as const,
      planTier: "FREE" as const,
      credits: 5,
      isActive: true,
      createdAt: new Date("2026-11-30T10:00:00Z"),
      passwordHash: "$2b$12$secret",
      secretToken: "leaked",
    };

    const dto = toUserDto(rawUser);
    expect(dto).toEqual({
      id: "u-1",
      email: "user@mulkdeyer.az",
      fullName: "Əli Vəliyev",
      phone: "+994501234567",
      preferredRegion: "baki",
      role: "USER",
      planTier: "FREE",
      credits: 5,
      isActive: true,
      createdAt: "2026-11-30T10:00:00.000Z",
    });
    expect("passwordHash" in dto).toBe(false);
    expect("secretToken" in dto).toBe(false);
  });

  it("prevents SQL injection and prototype pollution in allowlistSortColumn", () => {
    const allowlist = {
      createdAt: "created_at_col",
      priceAzn: "price_azn_col",
    };

    expect(allowlistSortColumn("priceAzn", allowlist, "createdAt")).toBe("price_azn_col");
    expect(allowlistSortColumn("createdAt; DROP TABLE users;--", allowlist, "createdAt")).toBe(
      "created_at_col",
    );
    expect(allowlistSortColumn("__proto__", allowlist, "createdAt")).toBe("created_at_col");
    expect(allowlistSortColumn("constructor", allowlist, "createdAt")).toBe("created_at_col");
    expect(allowlistSortDirection("asc")).toBe("asc");
    expect(allowlistSortDirection("DESC; DROP TABLE")).toBe("desc");
  });

  it("rejects mass-assignment fields via z.strictObject and formats Azerbaijani errors", async () => {
    const RegisterSchema = z.strictObject({
      email: z.string().email("E-poçt düzgün deyil"),
      fullName: z.string().min(2, "Ad ən azı 2 simvol olmalıdır"),
    });

    const req = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "user@mulkdeyer.az",
        fullName: "Leyla",
        role: "ADMIN",
        credits: 9999,
      }),
    });

    const parsed = await parseStrictJson(req, RegisterSchema);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(400);
      const body = await parsed.response.json();
      expect(body.code).toBe("VALIDATION_ERROR");
      expect(body.error).toContain("role");
    }

    const badParse = RegisterSchema.safeParse({ email: "bad", fullName: "A" });
    expect(badParse.success).toBe(false);
    if (!badParse.success) {
      const formatted = formatZodErrorsAz(badParse.error);
      expect(formatted.fieldErrors.email?.[0]).toBe("E-poçt düzgün deyil");
    }
  });
});
