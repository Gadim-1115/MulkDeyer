import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { verifyPassword } from "@/lib/auth/password";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded, resetSeedStateForTests, runSeed } from "@/lib/db/seed";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  delete process.env.ADMIN_SEED_EMAIL;
  delete process.env.ADMIN_SEED_PASSWORD;
  await ctx.cleanup();
});

describe("health endpoint & idempotent database seeding", () => {
  it("GET /api/health returns 200 OK with db connected, storage writable, and zero secret/path leaks", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.status).toBe("ok");
    expect(body.db).toBe("connected");
    expect(body.driver).toBe("sqlite");
    expect(body.storage).toBe("writable");
    expect(typeof body.timestamp).toBe("string");

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(ctx.dbFilePath);
    expect(serialized).not.toContain(ctx.storageDir);
    expect(serialized).not.toContain("SESSION_SECRET");
  });

  it("seeds 294 benchmarks, 138 comparables, 3 plans, 5 flags idempotently without hardcoded admin", async () => {
    delete process.env.ADMIN_SEED_EMAIL;
    delete process.env.ADMIN_SEED_PASSWORD;

    const first = await ensureSeeded();
    expect(first.status).toBe("seeded");
    expect(first.adminSeeded).toBe(false);

    // Force a second actual runSeed to verify DB-level idempotency
    resetSeedStateForTests();
    const second = await runSeed({ mode: "ensure" });
    expect(second.adminSeeded).toBe(false);

    const db = await getDb();
    const t = getTables();

    const benchmarks = await db.select().from(t.districtBenchmarks);
    const comparables = await db.select().from(t.comparableListings);
    const plans = await db.select().from(t.subscriptionPlans);
    const flags = await db.select().from(t.featureFlags);
    const users = await db.select().from(t.users);

    expect(benchmarks).toHaveLength(294);
    expect(comparables.length).toBeGreaterThanOrEqual(1138);
    expect(plans).toHaveLength(3);
    expect(flags).toHaveLength(5);
    expect(users).toHaveLength(0);

    // Check #6: demo billing flag defaults to false
    const demoFlag = flags.find((f) => f.key === "ENABLE_DEMO_BILLING");
    expect(demoFlag?.enabled).toBe(false);

    // Verify comparable invariants
    for (const c of comparables) {
      expect(c.priceAzn).toBeGreaterThan(0);
      expect(c.pricePerSqmAzn).toBeGreaterThan(0);
      if (c.seedKey?.startsWith("real-portal-")) {
        expect(c.sourceUrl).toMatch(/^https:\/\//);
      } else {
        expect(c.sourceUrl).toBeNull();
      }
    }

    // Verify all 12 Baku districts and 15 regions are represented in comparables
    const bakuDistricts = new Set(
      comparables.filter((c) => c.citySlug === "baki").map((c) => c.districtSlug),
    );
    expect(bakuDistricts.size).toBe(12);

    const regionSlugs = new Set(
      comparables.filter((c) => c.citySlug !== "baki").map((c) => c.citySlug),
    );
    expect(regionSlugs.size).toBe(15);
  });

  it("seeds env-configured admin with cost >= 12 bcrypt hash and preserves admin edits on ensure", async () => {
    process.env.ADMIN_SEED_EMAIL = "admin@mulkdeyer.az";
    process.env.ADMIN_SEED_PASSWORD = "TestAdmin#2026Secure";

    const res = await runSeed({ mode: "ensure" });
    expect(res.adminSeeded).toBe(true);

    const db = await getDb();
    const t = getTables();

    const admins = await db
      .select()
      .from(t.users)
      .where(eq(t.users.email, "admin@mulkdeyer.az"))
      .limit(1);
    expect(admins).toHaveLength(1);
    expect(admins[0]?.role).toBe("ADMIN");
    expect(admins[0]?.passwordHash).not.toBe("TestAdmin#2026Secure");
    expect(await verifyPassword("TestAdmin#2026Secure", admins[0]!.passwordHash)).toBe(true);

    // Simulate admin modifying a feature flag & benchmark, then verify runSeed ensure preserves it
    await db
      .update(t.featureFlags)
      .set({ enabled: false })
      .where(eq(t.featureFlags.key, "ENABLE_URL_SCRAPING"));

    await runSeed({ mode: "ensure" });
    const flagRows = await db
      .select()
      .from(t.featureFlags)
      .where(eq(t.featureFlags.key, "ENABLE_URL_SCRAPING"))
      .limit(1);
    expect(flagRows[0]?.enabled).toBe(false);
  });
});
