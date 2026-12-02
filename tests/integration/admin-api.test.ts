import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postRegister } from "@/app/api/auth/register/route";
import { GET as getMe } from "@/app/api/auth/me/route";
import { GET as getOverview } from "@/app/api/admin/overview/route";
import { GET as getBenchmarks } from "@/app/api/admin/benchmarks/route";
import { PATCH as patchBenchmark } from "@/app/api/admin/benchmarks/[id]/route";
import { GET as getComparables, POST as postComparable } from "@/app/api/admin/comparables/route";
import {
  DELETE as deleteComparable,
  PATCH as patchComparable,
} from "@/app/api/admin/comparables/[id]/route";
import { GET as getUsers } from "@/app/api/admin/users/route";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { GET as getPromos, POST as postPromo } from "@/app/api/admin/promos/route";
import {
  DELETE as deleteAuditLogs,
  GET as getAuditLogs,
  PATCH as patchAuditLogs,
  POST as postAuditLogs,
} from "@/app/api/admin/audit-logs/route";
import { GET as getFlags, POST as postFlags } from "@/app/api/admin/flags/route";
import { PATCH as patchFlag } from "@/app/api/admin/flags/[key]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  process.env.AUTH_REGISTER_IP_LIMIT = "1000";
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

function jsonReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookieFrom(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  const pair = raw.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  return pair ? pair.split(";")[0] : "";
}

async function createAccount(role: "USER" | "ADMIN") {
  const email = `${role.toLowerCase()}_${crypto.randomBytes(5).toString("hex")}@mulkdeyer.test`;
  const res = await postRegister(
    jsonReq("/api/auth/register", "POST", {
      fullName: `${role} Tester`,
      email,
      password: "StrongPass!234",
    }),
  );
  expect(res.status).toBe(201);
  const body = (await res.json()) as { user: { id: string } };
  if (role === "ADMIN") {
    const db = await getDb();
    const t = getTables();
    await db.update(t.users).set({ role: "ADMIN" }).where(eq(t.users.id, body.user.id));
  }
  return { userId: body.user.id, email, cookie: cookieFrom(res) };
}

describe("admin API & RBAC (F12 & Checks #1, #5, #8, #11)", () => {
  it("blocks anonymous (401) and USER (403) across all admin endpoints", async () => {
    const user = await createAccount("USER");

    expect((await getOverview(jsonReq("/api/admin/overview", "GET"))).status).toBe(401);
    expect((await getBenchmarks(jsonReq("/api/admin/benchmarks", "GET"))).status).toBe(401);
    expect((await getUsers(jsonReq("/api/admin/users", "GET"))).status).toBe(401);

    for (const res of [
      await getOverview(jsonReq("/api/admin/overview", "GET", undefined, { Cookie: user.cookie })),
      await getBenchmarks(jsonReq("/api/admin/benchmarks", "GET", undefined, { Cookie: user.cookie })),
      await getComparables(jsonReq("/api/admin/comparables", "GET", undefined, { Cookie: user.cookie })),
      await getUsers(jsonReq("/api/admin/users", "GET", undefined, { Cookie: user.cookie })),
      await getPromos(jsonReq("/api/admin/promos", "GET", undefined, { Cookie: user.cookie })),
      await getAuditLogs(jsonReq("/api/admin/audit-logs", "GET", undefined, { Cookie: user.cookie })),
      await getFlags(jsonReq("/api/admin/flags", "GET", undefined, { Cookie: user.cookie })),
      await postFlags(
        jsonReq("/api/admin/flags", "POST", { key: "MAINTENANCE_MODE", enabled: true }, { Cookie: user.cookie }),
      ),
    ]) {
      expect(res.status).toBe(403);
    }
  });

  it("allows ADMIN benchmark calibration and rejects negative/zero values", async () => {
    const admin = await createAccount("ADMIN");
    const listRes = await getBenchmarks(
      jsonReq("/api/admin/benchmarks", "GET", undefined, { Cookie: admin.cookie }),
    );
    expect(listRes.status).toBe(200);
    const { benchmarks } = (await listRes.json()) as {
      benchmarks: Array<{ id: string; yeniTikiliSqm: number }>;
    };
    expect(benchmarks.length).toBeGreaterThan(20);
    const target = benchmarks[0];

    expect(
      (
        await patchBenchmark(
          jsonReq(`/api/admin/benchmarks/${target.id}`, "PATCH", { yeniTikiliSqm: 0 }, { Cookie: admin.cookie }),
          { params: Promise.resolve({ id: target.id }) },
        )
      ).status,
    ).toBe(400);

    const ok = await patchBenchmark(
      jsonReq(
        `/api/admin/benchmarks/${target.id}`,
        "PATCH",
        { yeniTikiliSqm: target.yeniTikiliSqm + 100, reason: "Vitest" },
        { Cookie: admin.cookie },
      ),
      { params: Promise.resolve({ id: target.id }) },
    );
    expect(ok.status).toBe(200);
  });

  it("supports comparables CRUD with validation bounds", async () => {
    const admin = await createAccount("ADMIN");

    const bad = await postComparable(
      jsonReq(
        "/api/admin/comparables",
        "POST",
        {
          title: "Bad",
          cityOrRegion: "Bakı",
          district: "Yasamal",
          propertyType: "yeni_tikili",
          areaSqm: -5,
          rooms: 2,
          priceAzn: 100000,
        },
        { Cookie: admin.cookie },
      ),
    );
    expect(bad.status).toBe(400);

    const created = await postComparable(
      jsonReq(
        "/api/admin/comparables",
        "POST",
        {
          title: "Yasamal test elan",
          cityOrRegion: "Bakı",
          district: "Yasamal",
          propertyType: "yeni_tikili",
          areaSqm: 100,
          rooms: 3,
          priceAzn: 250000,
        },
        { Cookie: admin.cookie },
      ),
    );
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const patched = await patchComparable(
      jsonReq(`/api/admin/comparables/${id}`, "PATCH", { priceAzn: 260000 }, { Cookie: admin.cookie }),
      { params: Promise.resolve({ id }) },
    );
    expect(patched.status).toBe(200);

    const deleted = await deleteComparable(
      jsonReq(`/api/admin/comparables/${id}`, "DELETE", undefined, { Cookie: admin.cookie }),
      { params: Promise.resolve({ id }) },
    );
    expect(deleted.status).toBe(200);
  });

  it("prevents admin self-demotion/deactivation, revokes deactivated user sessions, and grants credits", async () => {
    const admin = await createAccount("ADMIN");
    const target = await createAccount("USER");

    expect(
      (
        await patchUser(
          jsonReq(`/api/admin/users/${admin.userId}`, "PATCH", { role: "USER" }, { Cookie: admin.cookie }),
          { params: Promise.resolve({ id: admin.userId }) },
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await patchUser(
          jsonReq(`/api/admin/users/${admin.userId}`, "PATCH", { isActive: false }, { Cookie: admin.cookie }),
          { params: Promise.resolve({ id: admin.userId }) },
        )
      ).status,
    ).toBe(400);

    const granted = await patchUser(
      jsonReq(
        `/api/admin/users/${target.userId}`,
        "PATCH",
        { grantCredits: 10, reason: "Bonus" },
        { Cookie: admin.cookie },
      ),
      { params: Promise.resolve({ id: target.userId }) },
    );
    expect(granted.status).toBe(200);
    const grantedJson = (await granted.json()) as { user: { credits: number } };
    expect(grantedJson.user.credits).toBe(15);

    const deact = await patchUser(
      jsonReq(`/api/admin/users/${target.userId}`, "PATCH", { isActive: false }, { Cookie: admin.cookie }),
      { params: Promise.resolve({ id: target.userId }) },
    );
    expect(deact.status).toBe(200);

    expect((await getMe(jsonReq("/api/auth/me", "GET", undefined, { Cookie: target.cookie }))).status).toBe(
      401,
    );
  });

  it("enforces audit-log immutability (405) and updates feature flags + promos", async () => {
    const admin = await createAccount("ADMIN");

    expect(
      (await postAuditLogs(jsonReq("/api/admin/audit-logs", "POST", {}, { Cookie: admin.cookie }))).status,
    ).toBe(405);
    expect(
      (await patchAuditLogs(jsonReq("/api/admin/audit-logs", "PATCH", {}, { Cookie: admin.cookie }))).status,
    ).toBe(405);
    expect(
      (await deleteAuditLogs(jsonReq("/api/admin/audit-logs", "DELETE", undefined, { Cookie: admin.cookie })))
        .status,
    ).toBe(405);

    const flagRes = await patchFlag(
      jsonReq("/api/admin/flags/ENABLE_VISION_AI", "PATCH", { enabled: false }, { Cookie: admin.cookie }),
      { params: Promise.resolve({ key: "ENABLE_VISION_AI" }) },
    );
    expect(flagRes.status).toBe(200);

    // Restore flag
    await patchFlag(
      jsonReq("/api/admin/flags/ENABLE_VISION_AI", "PATCH", { enabled: true }, { Cookie: admin.cookie }),
      { params: Promise.resolve({ key: "ENABLE_VISION_AI" }) },
    );

    const promoRes = await postPromo(
      jsonReq(
        "/api/admin/promos",
        "POST",
        { code: `ADM_${crypto.randomBytes(3).toString("hex")}`, bonusCredits: 5, maxUses: 10 },
        { Cookie: admin.cookie },
      ),
    );
    expect(promoRes.status).toBe(201);

    const logs = await getAuditLogs(
      jsonReq("/api/admin/audit-logs", "GET", undefined, { Cookie: admin.cookie }),
    );
    expect(logs.status).toBe(200);
    const logsText = await logs.text();
    expect(logsText).not.toContain("passwordHash");
  });
});
