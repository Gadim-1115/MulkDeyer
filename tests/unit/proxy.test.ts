import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

describe("Next.js 16 proxy route guard & security headers", () => {
  it("redirects unauthenticated /admin and /hesabim requests to /giris?next=... with 307", () => {
    const adminReq = new NextRequest("http://localhost:3000/admin");
    const adminRes = proxy(adminReq);

    expect(adminRes.status).toBe(307);
    expect(adminRes.headers.get("location")).toBe("http://localhost:3000/giris?next=%2Fadmin");
    expect(adminRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(adminRes.headers.get("x-frame-options")).toBe("DENY");

    const accountReq = new NextRequest("http://localhost:3000/hesabim/balans");
    const accountRes = proxy(accountReq);
    expect(accountRes.status).toBe(307);
    expect(accountRes.headers.get("location")).toBe(
      "http://localhost:3000/giris?next=%2Fhesabim%2Fbalans",
    );
  });

  it("redirects malformed session cookies on /admin", () => {
    const req = new NextRequest("http://localhost:3000/admin", {
      headers: {
        cookie: "mulkdeyer_session=not-a-64-hex-token",
      },
    });
    const res = proxy(req);
    expect(res.status).toBe(307);
  });

  it("allows well-formed 64-hex session cookies on /admin and attaches all security headers", () => {
    const validToken = "a".repeat(64);
    const req = new NextRequest("http://localhost:3000/admin", {
      headers: {
        cookie: `mulkdeyer_session=${validToken}`,
      },
    });
    const res = proxy(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("permissions-policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });

  it("does not HTML-redirect /api/* routes", () => {
    const apiReq = new NextRequest("http://localhost:3000/api/admin/users");
    const apiRes = proxy(apiReq);
    expect(apiRes.status).toBe(200);
    expect(apiRes.headers.get("location")).toBeNull();
  });
});
