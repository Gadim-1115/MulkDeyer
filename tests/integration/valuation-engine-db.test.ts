import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { evaluateProperty } from "@/lib/valuation/engine";
import { createIsolatedTestEnv, type IsolatedTestContext } from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
  await ensureSeeded();
});

afterAll(async () => {
  await ctx.cleanup();
});

describe("Valuation Engine DB benchmark lookup (F4)", () => {
  it("reads active districtBenchmarks from DB and immediately reflects admin edits", async () => {
    const baseInput = {
      cityOrRegion: "baki",
      district: "yasamal",
      propertyType: "yeni_tikili" as const,
      areaSqm: 100,
      rooms: 3,
      floor: 6,
      totalFloors: 14,
      documentType: "cixaris" as const,
      repairLevel: "orta" as const,
      isFurnished: false,
    };

    const initial = await evaluateProperty(baseInput);
    expect(initial.benchmark.basePricePerSqmAzn).toBe(2750);

    const db = await getDb();
    const t = getTables();

    await db
      .update(t.districtBenchmarks)
      .set({ basePricePerSqmAzn: 3150, updatedAt: new Date() })
      .where(
        and(
          eq(t.districtBenchmarks.citySlug, "baki"),
          eq(t.districtBenchmarks.districtSlug, "yasamal"),
          isNull(t.districtBenchmarks.microDistrictSlug),
          eq(t.districtBenchmarks.propertyType, "yeni_tikili"),
        ),
      );

    const updated = await evaluateProperty(baseInput);
    expect(updated.benchmark.basePricePerSqmAzn).toBe(3150);
    expect(updated.result.districtAvgPerSqmAzn).toBe(3150);
    expect(updated.result.propertyOnlyAzn).toBeGreaterThan(initial.result.propertyOnlyAzn);

    // Deactivating row falls back cleanly to static geography.ts rate (2750)
    await db
      .update(t.districtBenchmarks)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(t.districtBenchmarks.citySlug, "baki"),
          eq(t.districtBenchmarks.districtSlug, "yasamal"),
          isNull(t.districtBenchmarks.microDistrictSlug),
          eq(t.districtBenchmarks.propertyType, "yeni_tikili"),
        ),
      );

    const fallback = await evaluateProperty(baseInput);
    expect(fallback.benchmark.basePricePerSqmAzn).toBe(2750);
  });
});
