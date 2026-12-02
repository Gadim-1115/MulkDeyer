import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { findComparables } from "@/lib/valuation/comparables";
import type { ValuationInput } from "@/types/valuation";
import {
  createIsolatedTestEnv,
  type IsolatedTestContext,
} from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
  await ensureSeeded();
});

afterAll(async () => {
  await ctx.cleanup();
});

function makeInput(overrides: Partial<ValuationInput> = {}): ValuationInput {
  return {
    cityOrRegion: "baki",
    district: "yasamal",
    microDistrict: "yeni-yasamal",
    propertyType: "yeni_tikili",
    areaSqm: 90,
    rooms: 3,
    floor: 7,
    totalFloors: 16,
    documentType: "cixaris",
    repairLevel: "yaxsi",
    isFurnished: false,
    ...overrides,
  };
}

describe("comparables DB integration (F9)", () => {
  it("returns sorted 3-8 comparables and districtBenchmarks for Baku districts", async () => {
    const summary = await findComparables(makeInput(), 240_000);
    expect(summary.count).toBeGreaterThanOrEqual(3);
    expect(summary.count).toBeLessThanOrEqual(8);

    for (let i = 1; i < summary.items.length; i++) {
      expect(summary.items[i - 1].similarityScore).toBeGreaterThanOrEqual(
        summary.items[i].similarityScore,
      );
    }

    expect(summary.districtBenchmarks).toBeDefined();
    expect(summary.districtBenchmarks!.length).toBeGreaterThanOrEqual(3);
  });

  it("applies neighbor fallback when local district has < 3 matching comparables", async () => {
    const summary = await findComparables(
      makeInput({
        cityOrRegion: "baki",
        district: "pirallahi",
        microDistrict: undefined,
        propertyType: "yeni_tikili",
        areaSqm: 75,
        rooms: 2,
      }),
    );

    expect(summary.count).toBeGreaterThanOrEqual(1);
    expect(summary.widenedSearch).toBe(true);
    expect(summary.usedNeighborFallback).toBe(true);
  });

  it("resolves Baku Masazır alias to seeded xirdalan-abseron / masazir comparables", async () => {
    const summary = await findComparables(
      makeInput({
        cityOrRegion: "baki",
        district: undefined,
        microDistrict: "masazir",
        propertyType: "yeni_tikili",
        areaSqm: 62,
        rooms: 2,
      }),
    );

    expect(summary.count).toBeGreaterThanOrEqual(1);
    expect(
      summary.items.some((item) => item.microDistrictNameAz === "Masazır"),
    ).toBe(true);
  });

  it("excludes isOutlier=true and isActive=false comparable listings", async () => {
    const db = await getDb();
    const t = getTables();
    const now = new Date();
    const outlierId = crypto.randomUUID();
    const inactiveId = crypto.randomUUID();

    await db.insert(t.comparableListings).values([
      {
        id: outlierId,
        seedKey: `test-outlier-${outlierId}`,
        titleAz: "Outlier test listing",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "nerimanov",
        districtNameAz: "Nərimanov",
        microDistrictSlug: "genclik",
        microDistrictNameAz: "Gənclik m.",
        propertyType: "yeni_tikili",
        buildingProject: null,
        areaSqm: 95,
        landSot: null,
        rooms: 3,
        floor: 6,
        totalFloors: 14,
        repairLevel: "yaxsi",
        documentType: "cixaris",
        priceAzn: 99_000_000,
        pricePerSqmAzn: 1_042_105,
        sourcePortal: "bina.az",
        sourceUrl: null,
        isOutlier: true,
        isActive: true,
        listedAt: now,
        createdAt: now,
      },
      {
        id: inactiveId,
        seedKey: `test-inactive-${inactiveId}`,
        titleAz: "Inactive test listing",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "nerimanov",
        districtNameAz: "Nərimanov",
        microDistrictSlug: "genclik",
        microDistrictNameAz: "Gənclik m.",
        propertyType: "yeni_tikili",
        buildingProject: null,
        areaSqm: 95,
        landSot: null,
        rooms: 3,
        floor: 6,
        totalFloors: 14,
        repairLevel: "yaxsi",
        documentType: "cixaris",
        priceAzn: 88_000_000,
        pricePerSqmAzn: 926_315,
        sourcePortal: "bina.az",
        sourceUrl: null,
        isOutlier: false,
        isActive: false,
        listedAt: now,
        createdAt: now,
      },
    ]);

    try {
      const summary = await findComparables(
        makeInput({
          district: "nerimanov",
          microDistrict: "genclik",
          areaSqm: 95,
          rooms: 3,
        }),
      );
      const ids = summary.items.map((i) => i.id);
      expect(ids).not.toContain(outlierId);
      expect(ids).not.toContain(inactiveId);
    } finally {
      await db
        .delete(t.comparableListings)
        .where(eq(t.comparableListings.id, outlierId));
      await db
        .delete(t.comparableListings)
        .where(eq(t.comparableListings.id, inactiveId));
    }
  });

  it("handles single-match boundary cleanly (min === median === max)", async () => {
    const db = await getDb();
    const t = getTables();
    const now = new Date();
    const singleId = crypto.randomUUID();

    await db.insert(t.comparableListings).values({
      id: singleId,
      seedKey: `test-single-${singleId}`,
      titleAz: "Yevlax nadir ofis elanı",
      citySlug: "yevlax",
      cityNameAz: "Yevlax",
      districtSlug: null,
      districtNameAz: null,
      microDistrictSlug: null,
      microDistrictNameAz: null,
      propertyType: "ofis_kommersiya",
      buildingProject: null,
      areaSqm: 410,
      landSot: null,
      rooms: 8,
      floor: 1,
      totalFloors: 3,
      repairLevel: "yaxsi",
      documentType: "cixaris",
      priceAzn: 410_000,
      pricePerSqmAzn: 1000,
      sourcePortal: "tap.az",
      sourceUrl: null,
      isOutlier: false,
      isActive: true,
      listedAt: now,
      createdAt: now,
    });

    try {
      const summary = await findComparables(
        makeInput({
          cityOrRegion: "yevlax",
          district: undefined,
          microDistrict: undefined,
          propertyType: "ofis_kommersiya",
          areaSqm: 410,
          rooms: 8,
          floor: 1,
          totalFloors: 3,
        }),
      );
      expect(summary.count).toBe(1);
      expect(summary.minPricePerSqmAzn).toBe(1000);
      expect(summary.medianPricePerSqmAzn).toBe(1000);
      expect(summary.maxPricePerSqmAzn).toBe(1000);
    } finally {
      await db
        .delete(t.comparableListings)
        .where(eq(t.comparableListings.id, singleId));
    }
  });
});
