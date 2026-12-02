import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  enrichComparablesWithPropertyResult,
  findComparables,
} from "@/lib/valuation/comparables";
import type { ValuationInput } from "@/types/valuation";
import {
  createIsolatedTestEnv,
  type IsolatedTestContext,
} from "../helpers/test-db";

let ctx: IsolatedTestContext;

beforeAll(async () => {
  ctx = await createIsolatedTestEnv();
  const { ensureSeeded } = await import("@/lib/db/seed");
  await ensureSeeded();
});

afterAll(async () => {
  await ctx.cleanup();
});

function baseInput(overrides: Partial<ValuationInput> = {}): ValuationInput {
  return {
    cityOrRegion: "baki",
    district: "yasamal",
    microDistrict: "elmler-akademiyasi",
    propertyType: "yeni_tikili",
    areaSqm: 100,
    rooms: 3,
    floor: 8,
    totalFloors: 16,
    documentType: "cixaris",
    repairLevel: "yaxsi",
    isFurnished: false,
    ...overrides,
  };
}

describe("comparables engine unit invariants (F9)", () => {
  it("computes min <= median <= max, 0..100 similarity scores, and canonical alias fields", async () => {
    const summary = await findComparables(baseInput(), 295_000);

    expect(summary.count).toBeGreaterThanOrEqual(1);
    expect(summary.count).toBeLessThanOrEqual(8);
    expect(summary.compCount).toBe(summary.count);
    expect(summary.minPricePerSqmAzn).toBeLessThanOrEqual(
      summary.medianPricePerSqmAzn,
    );
    expect(summary.medianPricePerSqmAzn).toBeLessThanOrEqual(
      summary.maxPricePerSqmAzn,
    );
    expect(summary.minPricePerSqm).toBe(summary.minPricePerSqmAzn);
    expect(summary.medianPricePerSqm).toBe(summary.medianPricePerSqmAzn);
    expect(summary.maxPricePerSqm).toBe(summary.maxPricePerSqmAzn);
    expect(summary.avgPricePerSqm).toBe(summary.avgPricePerSqmAzn);
    expect(summary.percentilePosition).toBe(summary.percentileRank);
    expect(summary.askingVerdict).toBe(summary.verdictLabelAz);

    for (const item of summary.items) {
      expect(item.similarityScore).toBeGreaterThanOrEqual(0);
      expect(item.similarityScore).toBeLessThanOrEqual(100);
    }
  });

  it("classifies high asking prices as 'baha' and low asking prices as 'ucuz' with consistent percentile ordering", async () => {
    const base = baseInput({ areaSqm: 95 });
    const high = await findComparables(base, 950_000);
    const low = await findComparables(base, 70_000);

    expect(high.verdict).toBe("baha");
    expect(high.verdictLabelAz).toBe("Bazar ortalamasından baha");
    expect(high.askingDiffPct).toBeGreaterThan(12);

    expect(low.verdict).toBe("ucuz");
    expect(low.verdictLabelAz).toBe("Bazar ortalamasından sərfəli");
    expect(low.askingDiffPct).toBeLessThan(-10);

    expect(high.percentileRank!).toBeGreaterThanOrEqual(low.percentileRank!);
  });

  it("returns empty-state 'Kifayət qədər oxşar elan tapılmadı' when zero matches exist", async () => {
    const empty = await findComparables(
      baseInput({
        cityOrRegion: "berde",
        district: undefined,
        microDistrict: undefined,
        propertyType: "ofis_kommersiya",
        areaSqm: 3800,
        rooms: 20,
      }),
    );

    expect(empty.count).toBe(0);
    expect(empty.compCount).toBe(0);
    expect(empty.items).toEqual([]);
    expect(empty.verdict).toBe("melumat_azdir");
    expect(empty.verdictLabelAz).toBe("Kifayət qədər oxşar elan tapılmadı");
    expect(empty.percentileRank).toBeNull();
  });

  it("enrichComparablesWithPropertyResult computes percentileRank and adds 'Sizin əmlak' chart bar", async () => {
    const raw = await findComparables(baseInput());
    expect(raw.percentileRank).toBeNull();

    const enriched = enrichComparablesWithPropertyResult(
      raw,
      raw.medianPricePerSqmAzn,
    );
    expect(enriched.percentileRank).not.toBeNull();
    expect(enriched.percentilePosition).toBe(enriched.percentileRank);
    expect(
      enriched.districtBenchmarks?.some((b) => b.key === "property"),
    ).toBe(true);
  });
});
