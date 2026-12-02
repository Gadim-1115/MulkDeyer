import "server-only";
import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import {
  allowlistSortColumn,
  allowlistSortDirection,
} from "@/lib/security/sanitize";
import {
  findBakuDistrict,
  findMicroDistrict,
  findRegionCity,
  toLocationSearchKey,
} from "@/lib/valuation/geography";

export interface HistoryQuery {
  page: number;
  pageSize: number;
  sort: string | null;
  dir: string | null;
  city: string | null;
  district: string | null;
  search: string | null;
  mode: string | null;
}

export interface HistoryItem {
  id: string;
  mode: "manual" | "url";
  createdAt: string;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz: string | null;
  propertyType: string;
  areaSqm: number;
  rooms: number;
  isFurnished: boolean;
  minPriceAzn: number;
  estimatedPriceAzn: number;
  maxPriceAzn: number;
  furnitureValueAzn: number;
  pricePerSqmAzn: number;
  confidenceScore: number;
  isShared: boolean;
  isFavorite: boolean;
}

function clampInt(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function cleanText(raw: string | null, max = 80): string | null {
  if (!raw) return null;
  const trimmed = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : null;
}

export function parseHistoryQuery(params: URLSearchParams): HistoryQuery {
  return {
    page: clampInt(params.get("page"), 1, 1, 10_000),
    pageSize: clampInt(params.get("pageSize"), 10, 1, 50),
    sort: params.get("sort") ?? params.get("sortBy"),
    dir: params.get("dir") ?? params.get("sortDir"),
    city: cleanText(params.get("city")),
    district: cleanText(params.get("district")),
    search: cleanText(params.get("search") ?? params.get("q")),
    mode: params.get("mode"),
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

/** Every dynamic ORDER BY identifier comes from this allowlist (Check #14). */
function sortColumns() {
  const t = getTables();
  return {
    createdAt: t.valuations.createdAt,
    estimatedPriceAzn: t.valuations.estimatedPriceAzn,
    areaSqm: t.valuations.areaSqm,
    pricePerSqmAzn: t.valuations.pricePerSqmAzn,
    confidenceScore: t.valuations.confidenceScore,
  } as const;
}

export async function queryValuationHistory(
  userId: string,
  q: HistoryQuery,
): Promise<{ items: HistoryItem[]; total: number; page: number; pageSize: number }> {
  const db = await getDb();
  const t = getTables();

  // Ownership predicate is part of every query (Check #2).
  const conditions: SQL[] = [eq(t.valuations.userId, userId)];

  if (q.mode === "manual" || q.mode === "url") {
    conditions.push(eq(t.valuations.mode, q.mode));
  }

  if (q.city) {
    const slugs = new Set<string>([toLocationSearchKey(q.city)]);
    const region = findRegionCity(q.city);
    if (region) slugs.add(region.slug);
    conditions.push(
      or(eq(t.valuations.cityNameAz, q.city), inArray(t.valuations.citySlug, [...slugs]))!,
    );
  }

  if (q.district) {
    const slugs = new Set<string>([toLocationSearchKey(q.district)]);
    const baku = findBakuDistrict(q.district);
    if (baku) slugs.add(baku.slug);
    const micro = findMicroDistrict(q.district);
    if (micro) slugs.add(micro.slug);
    conditions.push(
      or(
        eq(t.valuations.districtNameAz, q.district),
        inArray(t.valuations.districtSlug, [...slugs]),
        inArray(t.valuations.microDistrictSlug, [...slugs]),
      )!,
    );
  }

  if (q.search) {
    const pattern = `%${escapeLike(q.search)}%`;
    conditions.push(
      or(
        sql`${t.valuations.cityNameAz} like ${pattern} escape '\\'`,
        sql`${t.valuations.districtNameAz} like ${pattern} escape '\\'`,
        sql`${t.valuations.microDistrictNameAz} like ${pattern} escape '\\'`,
        like(t.valuations.sourcePortal, pattern),
      )!,
    );
  }

  const where = and(...conditions);
  const sortColumn = allowlistSortColumn(q.sort, sortColumns(), "createdAt");
  const direction = allowlistSortDirection(q.dir);
  const orderBy = direction === "asc" ? asc(sortColumn) : desc(sortColumn);

  const totalRows = await db
    .select({ count: sql<number>`count(*)` })
    .from(t.valuations)
    .where(where);
  const total = Number(totalRows[0]?.count ?? 0);

  const rows = await db
    .select({
      id: t.valuations.id,
      mode: t.valuations.mode,
      createdAt: t.valuations.createdAt,
      cityNameAz: t.valuations.cityNameAz,
      districtNameAz: t.valuations.districtNameAz,
      microDistrictNameAz: t.valuations.microDistrictNameAz,
      propertyType: t.valuations.propertyType,
      areaSqm: t.valuations.areaSqm,
      rooms: t.valuations.rooms,
      isFurnished: t.valuations.isFurnished,
      minPriceAzn: t.valuations.minPriceAzn,
      estimatedPriceAzn: t.valuations.estimatedPriceAzn,
      maxPriceAzn: t.valuations.maxPriceAzn,
      furnitureValueAzn: t.valuations.furnitureValueAzn,
      pricePerSqmAzn: t.valuations.pricePerSqmAzn,
      confidenceScore: t.valuations.confidenceScore,
      shareToken: t.valuations.shareToken,
      shareRevokedAt: t.valuations.shareRevokedAt,
    })
    .from(t.valuations)
    .where(where)
    .orderBy(orderBy, desc(t.valuations.createdAt))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  const favoriteIds = new Set<string>();
  if (rows.length > 0) {
    const favs = await db
      .select({ valuationId: t.favorites.valuationId })
      .from(t.favorites)
      .where(
        and(
          eq(t.favorites.userId, userId),
          inArray(
            t.favorites.valuationId,
            rows.map((r) => r.id),
          ),
        ),
      );
    for (const f of favs) favoriteIds.add(f.valuationId);
  }

  return {
    total,
    page: q.page,
    pageSize: q.pageSize,
    items: rows.map((r) => ({
      id: r.id,
      mode: r.mode,
      createdAt: r.createdAt.toISOString(),
      cityNameAz: r.cityNameAz,
      districtNameAz: r.districtNameAz,
      microDistrictNameAz: r.microDistrictNameAz,
      propertyType: r.propertyType,
      areaSqm: r.areaSqm,
      rooms: r.rooms,
      isFurnished: r.isFurnished,
      minPriceAzn: r.minPriceAzn,
      estimatedPriceAzn: r.estimatedPriceAzn,
      maxPriceAzn: r.maxPriceAzn,
      furnitureValueAzn: r.furnitureValueAzn,
      pricePerSqmAzn: r.pricePerSqmAzn,
      confidenceScore: r.confidenceScore,
      isShared: Boolean(r.shareToken && !r.shareRevokedAt),
      isFavorite: favoriteIds.has(r.id),
    })),
  };
}
