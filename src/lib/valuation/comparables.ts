import "server-only";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import {
  BAKU_DISTRICTS,
  NEIGHBORING_DISTRICTS,
  normalizeAzText,
  resolveBaselineFromGeography,
  validateAndNormalizeLocation,
  type BakuDistrictSlug,
} from "@/lib/valuation/geography";
import { deduplicateBrokerListings } from "@/lib/valuation/deduplicator";
import {
  extractStreetTokens,
  resolveStreetProfile,
} from "@/lib/valuation/streets";
import type {
  ComparableListingItem,
  ComparablesSummary,
  DistrictComparisonBar,
  PropertyType,
  RepairLevel,
  ValuationInput,
} from "@/types/valuation";

const REPAIR_RANK: Record<RepairLevel, number> = {
  temirsiz: 0,
  orta: 1,
  yaxsi: 2,
  ela_dizayner: 3,
};

function computePercentileRank(sortedValues: number[], target: number): number {
  if (sortedValues.length === 0) return 0;
  let below = 0;
  let equal = 0;
  for (const val of sortedValues) {
    if (val < target) below += 1;
    else if (val === target) equal += 1;
  }
  return Math.round(((below + 0.5 * equal) / sortedValues.length) * 100);
}

function buildBenchmarksFromRows(params: {
  rows: Array<{
    citySlug: string;
    cityNameAz: string;
    districtSlug: string | null;
    districtNameAz: string | null;
    microDistrictSlug: string | null;
    microDistrictNameAz: string | null;
    basePricePerSqmAzn: number;
  }>;
  targetCitySlug: string;
  targetCityNameAz: string;
  targetDistrictSlug: BakuDistrictSlug | null;
  targetDistrictNameAz: string | null;
  targetMicroSlug: string | null;
  targetMicroNameAz: string | null;
  medianPricePerSqmAzn: number;
  count: number;
  effectiveAskingPerSqm: number | null;
  propertyPricePerSqmAzn?: number;
}): DistrictComparisonBar[] {
  const bars: DistrictComparisonBar[] = [];
  const {
    rows,
    targetCitySlug,
    targetCityNameAz,
    targetDistrictSlug,
    targetDistrictNameAz,
    targetMicroSlug,
    targetMicroNameAz,
    medianPricePerSqmAzn,
    count,
    effectiveAskingPerSqm,
    propertyPricePerSqmAzn,
  } = params;

  if (propertyPricePerSqmAzn && propertyPricePerSqmAzn > 0) {
    bars.push({
      key: "property",
      labelAz: "Sizin əmlak",
      pricePerSqmAzn: Math.round(propertyPricePerSqmAzn),
    });
  }

  if (effectiveAskingPerSqm && effectiveAskingPerSqm > 0) {
    bars.push({
      key: "asking",
      labelAz: "Elan qiyməti",
      pricePerSqmAzn: Math.round(effectiveAskingPerSqm),
    });
  }

  if (count > 0 && medianPricePerSqmAzn > 0) {
    bars.push({
      key: "comparables_median",
      labelAz: "Oxşar elanlar (median)",
      pricePerSqmAzn: Math.round(medianPricePerSqmAzn),
    });
  }

  if (targetMicroSlug) {
    const microRow = rows.find((r) => r.microDistrictSlug === targetMicroSlug);
    if (microRow) {
      bars.push({
        key: "micro",
        labelAz: targetMicroNameAz ?? microRow.microDistrictNameAz ?? "Mikrorayon",
        pricePerSqmAzn: Math.round(microRow.basePricePerSqmAzn),
      });
    }
  }

  if (targetCitySlug === "baki" && targetDistrictSlug) {
    const distRow = rows.find(
      (r) =>
        r.citySlug === "baki" &&
        r.districtSlug === targetDistrictSlug &&
        r.microDistrictSlug === null,
    );
    if (distRow) {
      bars.push({
        key: "district",
        labelAz: `${targetDistrictNameAz ?? distRow.districtNameAz ?? "Rayon"} ortalaması`,
        pricePerSqmAzn: Math.round(distRow.basePricePerSqmAzn),
      });
    }

    const neighborSlugs = NEIGHBORING_DISTRICTS[targetDistrictSlug] ?? [];
    const neighborRows = rows.filter(
      (r) =>
        r.citySlug === "baki" &&
        r.microDistrictSlug === null &&
        r.districtSlug !== null &&
        neighborSlugs.includes(r.districtSlug as BakuDistrictSlug),
    );
    if (neighborRows.length > 0) {
      const avgNeighbors = Math.round(
        neighborRows.reduce((s, r) => s + r.basePricePerSqmAzn, 0) /
          neighborRows.length,
      );
      bars.push({
        key: "neighbors",
        labelAz: "Qonşu rayonlar ortalaması",
        pricePerSqmAzn: avgNeighbors,
      });
    }
  } else if (targetCitySlug !== "baki") {
    const regionRow = rows.find(
      (r) =>
        r.citySlug === targetCitySlug &&
        r.districtSlug === null &&
        r.microDistrictSlug === null,
    );
    if (regionRow) {
      bars.push({
        key: "district",
        labelAz: `${targetCityNameAz} ortalaması`,
        pricePerSqmAzn: Math.round(regionRow.basePricePerSqmAzn),
      });
    }
  }

  const bakuDistrictRows = rows.filter(
    (r) =>
      r.citySlug === "baki" &&
      r.districtSlug !== null &&
      r.microDistrictSlug === null,
  );
  if (bakuDistrictRows.length > 0) {
    const bakuAvg = Math.round(
      bakuDistrictRows.reduce((s, r) => s + r.basePricePerSqmAzn, 0) /
        bakuDistrictRows.length,
    );
    bars.push({
      key: "city",
      labelAz: "Bakı ortalaması",
      pricePerSqmAzn: bakuAvg,
    });
  }

  return bars;
}

export function enrichComparablesWithPropertyResult(
  summary: ComparablesSummary,
  propertyPricePerSqmAzn: number,
): ComparablesSummary {
  if (!Number.isFinite(propertyPricePerSqmAzn) || propertyPricePerSqmAzn <= 0) {
    return summary;
  }

  const roundedSqm = Math.round(propertyPricePerSqmAzn);
  let percentileRank = summary.percentileRank;
  if (percentileRank === null && summary.items.length > 0) {
    const sortedSqms = summary.items
      .map((i) => Math.round(i.pricePerSqmAzn))
      .sort((a, b) => a - b);
    percentileRank = computePercentileRank(sortedSqms, roundedSqm);
  }

  const existingBars = summary.districtBenchmarks ?? [];
  const hasPropertyBar = existingBars.some((b) => b.key === "property");
  const nextBars: DistrictComparisonBar[] = hasPropertyBar
    ? existingBars.map((b) =>
        b.key === "property" ? { ...b, pricePerSqmAzn: roundedSqm } : b,
      )
    : [
        { key: "property", labelAz: "Sizin əmlak", pricePerSqmAzn: roundedSqm },
        ...existingBars,
      ];

  return {
    ...summary,
    percentileRank,
    percentilePosition: percentileRank,
    districtBenchmarks: nextBars,
  };
}

export async function findComparables(
  input: ValuationInput,
  askingPriceAzn?: number,
  options?: { propertyPricePerSqmAzn?: number },
): Promise<ComparablesSummary> {
  const normalized = validateAndNormalizeLocation({
    cityOrRegion: input.cityOrRegion,
    district: input.district,
    microDistrict: input.microDistrict,
  });

  const geo = resolveBaselineFromGeography({
    cityOrRegion: normalized.cityOrRegion,
    district: normalized.district,
    microDistrict: normalized.microDistrict,
    propertyType: input.propertyType,
  });

  const streetMatch = input.streetAddress
    ? resolveStreetProfile(input.streetAddress, geo.districtSlug)
    : null;
  const targetCitySlug = geo.citySlug;
  const targetDistrictSlug = geo.districtSlug;
  const targetMicroSlug =
    geo.microDistrictSlug ??
    (streetMatch && streetMatch.citySlug === targetCitySlug
      ? streetMatch.microDistrictSlug
      : null);
  const streetTokens = extractStreetTokens(input.streetAddress, streetMatch);
  const targetPropertyType = input.propertyType;
  const targetAreaSqm = Math.max(10, input.areaSqm);
  const targetRooms = Math.max(1, input.rooms);

  const db = await getDb();
  const t = getTables();

  const isApartment =
    targetPropertyType === "yeni_tikili" || targetPropertyType === "kohne_tikili";
  const propertyTypeGroup: PropertyType[] =
    targetPropertyType === "heyet_evi" || targetPropertyType === "bag_evi"
      ? ["heyet_evi", "bag_evi"]
      : [targetPropertyType];

  type ComparableRow = typeof t.comparableListings.$inferSelect;
  const candidateMap = new Map<string, ComparableRow>();

  const addRows = (rows: ComparableRow[]) => {
    for (const row of rows) {
      if (!candidateMap.has(row.id)) {
        candidateMap.set(row.id, row);
      }
    }
  };

  // Tier 1: Exact city, exact propertyType, ±30% area, ±1 room (for apartments), exact district if Baku
  const minAreaT1 = targetAreaSqm * 0.7;
  const maxAreaT1 = targetAreaSqm * 1.3;
  const t1Conditions = [
    eq(t.comparableListings.isActive, true),
    eq(t.comparableListings.isOutlier, false),
    eq(t.comparableListings.citySlug, targetCitySlug),
    eq(t.comparableListings.propertyType, targetPropertyType),
    gte(t.comparableListings.areaSqm, minAreaT1),
    lte(t.comparableListings.areaSqm, maxAreaT1),
  ];

  if (targetDistrictSlug) {
    t1Conditions.push(eq(t.comparableListings.districtSlug, targetDistrictSlug));
  }
  if (isApartment) {
    t1Conditions.push(
      gte(t.comparableListings.rooms, Math.max(1, targetRooms - 1)),
    );
    t1Conditions.push(lte(t.comparableListings.rooms, targetRooms + 1));
  }

  // Tier 1A: If a micro-district or street resolves to a micro-district, try focused same-micro matches first
  if (targetMicroSlug) {
    const microConditions = [
      ...t1Conditions,
      eq(t.comparableListings.microDistrictSlug, targetMicroSlug),
    ];
    const tier1MicroRows = await db
      .select()
      .from(t.comparableListings)
      .where(and(...microConditions))
      .orderBy(desc(t.comparableListings.listedAt))
      .limit(100);
    if (tier1MicroRows.length >= 3) {
      addRows(tier1MicroRows);
    }
  }

  if (candidateMap.size < 3) {
    const tier1Rows = await db
      .select()
      .from(t.comparableListings)
      .where(and(...t1Conditions))
      .orderBy(desc(t.comparableListings.listedAt))
      .limit(200);
    addRows(tier1Rows);
  }

  let widenedSearch = false;
  let usedNeighborFallback = false;

  // Tier 2: Widened ±40% area, house grouping (heyet_evi/bag_evi), neighbor districts in Baku
  if (candidateMap.size < 3) {
    widenedSearch = true;
    const minAreaT2 = targetAreaSqm * 0.6;
    const maxAreaT2 = targetAreaSqm * 1.4;

    if (targetCitySlug === "baki" && targetDistrictSlug) {
      const neighbors = NEIGHBORING_DISTRICTS[targetDistrictSlug] ?? [];
      const districtScope = [targetDistrictSlug, ...neighbors];

      const tier2Rows = await db
        .select()
        .from(t.comparableListings)
        .where(
          and(
            eq(t.comparableListings.isActive, true),
            eq(t.comparableListings.isOutlier, false),
            eq(t.comparableListings.citySlug, "baki"),
            inArray(t.comparableListings.districtSlug, districtScope),
            inArray(t.comparableListings.propertyType, propertyTypeGroup),
            gte(t.comparableListings.areaSqm, minAreaT2),
            lte(t.comparableListings.areaSqm, maxAreaT2),
            gte(t.comparableListings.rooms, Math.max(1, targetRooms - 2)),
            lte(t.comparableListings.rooms, targetRooms + 2),
          ),
        )
        .orderBy(desc(t.comparableListings.listedAt))
        .limit(120);

      addRows(tier2Rows);
      if (tier2Rows.some((r) => r.districtSlug !== targetDistrictSlug)) {
        usedNeighborFallback = true;
      }
    } else {
      const tier2RegionalRows = await db
        .select()
        .from(t.comparableListings)
        .where(
          and(
            eq(t.comparableListings.isActive, true),
            eq(t.comparableListings.isOutlier, false),
            eq(t.comparableListings.citySlug, targetCitySlug),
            inArray(t.comparableListings.propertyType, propertyTypeGroup),
            gte(t.comparableListings.areaSqm, minAreaT2),
            lte(t.comparableListings.areaSqm, maxAreaT2),
            gte(t.comparableListings.rooms, Math.max(1, targetRooms - 2)),
            lte(t.comparableListings.rooms, targetRooms + 2),
          ),
        )
        .orderBy(desc(t.comparableListings.listedAt))
        .limit(40);
      addRows(tier2RegionalRows);
    }
  }

  // Tier 3 (Baku only): Citywide fallback within ±40% area if still < 3
  if (candidateMap.size < 3 && targetCitySlug === "baki") {
    widenedSearch = true;
    usedNeighborFallback = true;
    const minAreaT3 = targetAreaSqm * 0.6;
    const maxAreaT3 = targetAreaSqm * 1.4;

    const tier3Rows = await db
      .select()
      .from(t.comparableListings)
      .where(
        and(
          eq(t.comparableListings.isActive, true),
          eq(t.comparableListings.isOutlier, false),
          eq(t.comparableListings.citySlug, "baki"),
          inArray(t.comparableListings.propertyType, propertyTypeGroup),
          gte(t.comparableListings.areaSqm, minAreaT3),
          lte(t.comparableListings.areaSqm, maxAreaT3),
        ),
      )
      .orderBy(desc(t.comparableListings.listedAt))
      .limit(50);
    addRows(tier3Rows);
  } else if (candidateMap.size < 3 && targetCitySlug !== "baki") {
    widenedSearch = true;
    const minAreaReg = targetAreaSqm * 0.45;
    const maxAreaReg = targetAreaSqm * 2.2;
    const regionalTypes: PropertyType[] = isApartment
      ? ["yeni_tikili", "kohne_tikili"]
      : propertyTypeGroup;
    const tier3RegionalRows = await db
      .select()
      .from(t.comparableListings)
      .where(
        and(
          eq(t.comparableListings.isActive, true),
          eq(t.comparableListings.isOutlier, false),
          eq(t.comparableListings.citySlug, targetCitySlug),
          inArray(t.comparableListings.propertyType, regionalTypes),
          gte(t.comparableListings.areaSqm, minAreaReg),
          lte(t.comparableListings.areaSqm, maxAreaReg),
        ),
      )
      .orderBy(desc(t.comparableListings.listedAt))
      .limit(40);
    addRows(tier3RegionalRows);
  }

  const neighborSet = new Set<string>(
    targetDistrictSlug ? NEIGHBORING_DISTRICTS[targetDistrictSlug] ?? [] : [],
  );

  const scored = Array.from(candidateMap.values()).map((row) => {
    let locPts = 4;
    if (targetMicroSlug && row.microDistrictSlug === targetMicroSlug) {
      locPts = 40;
    } else if (
      targetDistrictSlug &&
      row.districtSlug === targetDistrictSlug
    ) {
      locPts = 25;
    } else if (
      targetCitySlug !== "baki" &&
      row.citySlug === targetCitySlug
    ) {
      locPts = 25;
    } else if (row.districtSlug && neighborSet.has(row.districtSlug)) {
      locPts = 10;
    }

    const areaDeltaRatio =
      Math.abs(row.areaSqm - targetAreaSqm) / Math.max(1, targetAreaSqm);
    const areaPts = Math.round(Math.max(0, 30 * (1 - areaDeltaRatio / 0.45)));

    const roomDiff = Math.abs(row.rooms - targetRooms);
    const roomPts =
      roomDiff === 0 ? 15 : roomDiff === 1 ? 9 : roomDiff === 2 ? 3 : 0;

    const repairDiff = Math.abs(
      REPAIR_RANK[row.repairLevel] - REPAIR_RANK[input.repairLevel],
    );
    const repairPts =
      repairDiff === 0 ? 9 : repairDiff === 1 ? 5 : repairDiff === 2 ? 2 : 0;

    const docPts =
      row.documentType === input.documentType
        ? 6
        : input.documentType === "namelum"
          ? 3
          : 2;

    const liveOrCuratedPts = !row.seedKey ? 8 : row.sourceUrl ? 4 : 0;
    let streetPts = 0;
    if (streetTokens.length > 0) {
      let decodedUrl = row.sourceUrl ?? "";
      if (decodedUrl) {
        try {
          decodedUrl = decodeURIComponent(decodedUrl);
        } catch {
          // keep raw url
        }
      }
      const rowNormText = normalizeAzText(`${row.titleAz} ${decodedUrl}`);
      if (streetTokens.some((tok) => rowNormText.includes(tok))) {
        streetPts = 15;
      }
    }

    const similarityScore = Math.min(
      100,
      Math.max(
        0,
        locPts + areaPts + roomPts + repairPts + docPts + liveOrCuratedPts + streetPts,
      ),
    );

    return {
      row,
      locPts,
      similarityScore,
    };
  });

  scored.sort((a, b) => {
    if (b.similarityScore !== a.similarityScore) {
      return b.similarityScore - a.similarityScore;
    }
    if (Boolean(!b.row.seedKey) !== Boolean(!a.row.seedKey)) {
      return !b.row.seedKey ? 1 : -1;
    }
    if (Boolean(b.row.sourceUrl) !== Boolean(a.row.sourceUrl)) {
      return b.row.sourceUrl ? 1 : -1;
    }
    if (b.locPts !== a.locPts) {
      return b.locPts - a.locPts;
    }
    const aTime =
      a.row.listedAt instanceof Date
        ? a.row.listedAt.getTime()
        : new Date(a.row.listedAt).getTime();
    const bTime =
      b.row.listedAt instanceof Date
        ? b.row.listedAt.getTime()
        : new Date(b.row.listedAt).getTime();
    return bTime - aTime;
  });

  const candidatePool = scored.slice(0, 60).map(({ row, similarityScore }) => ({
    id: row.id,
    titleAz: row.titleAz,
    citySlug: row.citySlug,
    cityNameAz: row.cityNameAz,
    districtSlug: row.districtSlug,
    districtNameAz: row.districtNameAz,
    microDistrictSlug: row.microDistrictSlug,
    microDistrictNameAz: row.microDistrictNameAz,
    propertyType: row.propertyType,
    areaSqm: row.areaSqm,
    rooms: row.rooms,
    floor: row.floor,
    totalFloors: row.totalFloors,
    repairLevel: row.repairLevel,
    documentType: row.documentType,
    priceAzn: Math.round(row.priceAzn),
    pricePerSqmAzn: Math.round(row.pricePerSqmAzn),
    sourcePortal: row.sourcePortal,
    sourceUrl: row.sourceUrl,
    similarityScore,
    skipClustering: !row.seedKey,
  }));

  const deduped = deduplicateBrokerListings(candidatePool);
  const items: ComparableListingItem[] = deduped.items.slice(0, 8);
  const topScored = scored.filter((s) =>
    items.some((item) => item.id === s.row.id),
  );

  if (
    targetDistrictSlug &&
    topScored.some((s) => s.row.districtSlug !== targetDistrictSlug)
  ) {
    usedNeighborFallback = true;
  }

  const effectiveAskingPerSqm =
    askingPriceAzn !== undefined &&
    Number.isFinite(askingPriceAzn) &&
    askingPriceAzn > 0
      ? Math.max(0.01, askingPriceAzn / targetAreaSqm)
      : null;

  const count = items.length;
  const sortedSqms = items
    .map((i) => i.pricePerSqmAzn)
    .sort((a, b) => a - b);

  const minPricePerSqmAzn = count > 0 ? sortedSqms[0] : 0;
  const maxPricePerSqmAzn = count > 0 ? sortedSqms[count - 1] : 0;
  const avgPricePerSqmAzn =
    count > 0
      ? Math.round(sortedSqms.reduce((s, v) => s + v, 0) / count)
      : 0;
  const medianPricePerSqmAzn =
    count === 0
      ? 0
      : count % 2 === 1
        ? sortedSqms[Math.floor(count / 2)]
        : Math.round(
            (sortedSqms[count / 2 - 1] + sortedSqms[count / 2]) / 2,
          );

  const referencePerSqm =
    effectiveAskingPerSqm ??
    (options?.propertyPricePerSqmAzn && options.propertyPricePerSqmAzn > 0
      ? Math.round(options.propertyPricePerSqmAzn)
      : null);

  const percentileRank =
    count > 0 && referencePerSqm !== null
      ? computePercentileRank(sortedSqms, referencePerSqm)
      : null;

  let verdict: ComparablesSummary["verdict"];
  let verdictLabelAz: string;
  let askingDiffPct: number | null = null;

  if (count === 0) {
    verdict = "melumat_azdir";
    verdictLabelAz = "Kifayət qədər oxşar elan tapılmadı";
  } else if (effectiveAskingPerSqm !== null) {
    askingDiffPct =
      Math.round(
        ((effectiveAskingPerSqm - medianPricePerSqmAzn) /
          Math.max(1, medianPricePerSqmAzn)) *
          1000,
      ) / 10;

    if (effectiveAskingPerSqm > medianPricePerSqmAzn * 1.15) {
      verdict = "baha";
      verdictLabelAz = "Bazar ortalamasından baha";
    } else if (effectiveAskingPerSqm < medianPricePerSqmAzn * 0.85) {
      verdict = "ucuz";
      verdictLabelAz = "Bazar ortalamasından sərfəli";
    } else {
      verdict = "bazar_qiymeti";
      verdictLabelAz = "Bazar qiymətinə uyğun";
    }
  } else {
    verdict = count >= 3 ? "bazar_qiymeti" : "melumat_azdir";
    verdictLabelAz =
      count >= 3 ? "Bazar müqayisəsi mövcuddur" : "Oxşar elan sayı məhduddur";
  }

  // Load benchmark comparison rows for DistrictComparisonChart
  const benchmarkRows = await db
    .select({
      citySlug: t.districtBenchmarks.citySlug,
      cityNameAz: t.districtBenchmarks.cityNameAz,
      districtSlug: t.districtBenchmarks.districtSlug,
      districtNameAz: t.districtBenchmarks.districtNameAz,
      microDistrictSlug: t.districtBenchmarks.microDistrictSlug,
      microDistrictNameAz: t.districtBenchmarks.microDistrictNameAz,
      basePricePerSqmAzn: t.districtBenchmarks.basePricePerSqmAzn,
    })
    .from(t.districtBenchmarks)
    .where(
      and(
        eq(t.districtBenchmarks.isActive, true),
        eq(t.districtBenchmarks.propertyType, targetPropertyType),
      ),
    );

  // Fallback if DB benchmarks were empty for any reason (uses static geography)
  const effectiveBenchmarkRows =
    benchmarkRows.length > 0
      ? benchmarkRows
      : BAKU_DISTRICTS.map((d) => ({
          citySlug: "baki",
          cityNameAz: "Bakı",
          districtSlug: d.slug,
          districtNameAz: d.nameAz,
          microDistrictSlug: null,
          microDistrictNameAz: null,
          basePricePerSqmAzn: geo.basePricePerSqmAzn,
        }));

  const districtBenchmarks = buildBenchmarksFromRows({
    rows: effectiveBenchmarkRows,
    targetCitySlug,
    targetCityNameAz: geo.cityNameAz,
    targetDistrictSlug,
    targetDistrictNameAz: geo.districtNameAz,
    targetMicroSlug,
    targetMicroNameAz: geo.microDistrictNameAz,
    medianPricePerSqmAzn,
    count,
    effectiveAskingPerSqm,
    propertyPricePerSqmAzn: options?.propertyPricePerSqmAzn,
  });

  const scopeLabelAz =
    count === 0
      ? "Oxşar elan tapılmadı"
      : usedNeighborFallback
        ? `${geo.districtNameAz ?? geo.cityNameAz} və qonşu rayonlar üzrə`
        : widenedSearch
          ? `${geo.districtNameAz ?? geo.cityNameAz} üzrə genişləndirilmiş axtarış`
          : `${geo.districtNameAz ?? geo.cityNameAz} üzrə birbaşa oxşar elanlar`;

  return {
    count,
    compCount: count,
    minPricePerSqmAzn,
    minPricePerSqm: minPricePerSqmAzn,
    medianPricePerSqmAzn,
    medianPricePerSqm: medianPricePerSqmAzn,
    maxPricePerSqmAzn,
    maxPricePerSqm: maxPricePerSqmAzn,
    avgPricePerSqmAzn,
    avgPricePerSqm: avgPricePerSqmAzn,
    percentileRank,
    percentilePosition: percentileRank,
    verdict,
    verdictLabelAz,
    askingVerdict: verdictLabelAz,
    askingDiffPct,
    widenedSearch,
    usedNeighborFallback,
    scopeLabelAz,
    deduplicationStats: deduped.stats,
    districtBenchmarks,
    items,
  };
}
