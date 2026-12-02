import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { and, eq, gte, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, getDbDriver, getTables, pingDb } from "@/lib/db";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
});

afterAll(async () => {
  await ctx.cleanup();
});

describe("dual-driver SQLite bootstrap & concurrent transaction lock", () => {
  it("bootstraps all 19 tables and responds to pingDb()", async () => {
    expect(getDbDriver()).toBe("sqlite");
    expect(await pingDb()).toBe(true);

    const raw = new DatabaseSync(ctx.dbFilePath);
    try {
      const rows = raw
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all() as Array<{ name: string }>;
      const tableNames = rows.map((r) => r.name);

      const expectedTables = [
        "agency_api_keys",
        "audit_logs",
        "comparable_listings",
        "credit_ledger",
        "district_benchmarks",
        "favorites",
        "feature_flags",
        "password_reset_tokens",
        "payment_events",
        "payment_intents",
        "promo_codes",
        "promo_redemptions",
        "rate_limit_entries",
        "sessions",
        "subscription_plans",
        "subscriptions",
        "uploaded_photos",
        "users",
        "valuations",
      ];

      expect(tableNames).toHaveLength(19);
      expect(tableNames).toEqual(expectedTables);
    } finally {
      raw.close();
    }
  });

  it("serializes concurrent Promise.all db.transaction calls with atomic credit deduction", async () => {
    const db = await getDb();
    const t = getTables();
    const now = new Date();
    const userId = crypto.randomUUID();

    await db.insert(t.users).values({
      id: userId,
      email: "race@mulkdeyer.az",
      passwordHash: "hash",
      fullName: "Race Test",
      role: "USER",
      planTier: "FREE",
      credits: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map(async (attempt) =>
        db.transaction(async (tx) => {
          const updated = await tx
            .update(t.users)
            .set({ credits: sql`${t.users.credits} - 1` })
            .where(and(eq(t.users.id, userId), gte(t.users.credits, 1)))
            .returning({ id: t.users.id, credits: t.users.credits });

          if (updated.length === 0) {
            return `empty-${attempt}`;
          }
          return `ok-${attempt}`;
        }),
      ),
    );

    const successes = results.filter((r) => r.startsWith("ok-"));
    const empties = results.filter((r) => r.startsWith("empty-"));
    expect(successes).toHaveLength(1);
    expect(empties).toHaveLength(4);

    const finalUser = await db
      .select({ credits: t.users.credits })
      .from(t.users)
      .where(eq(t.users.id, userId))
      .limit(1);

    expect(finalUser[0]?.credits).toBe(0);
  });
});
