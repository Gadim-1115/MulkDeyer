import "server-only";
import { and, desc, eq, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import type { PropertyType, RepairLevel } from "@/types/valuation";

const ALLOWED_PROPERTY_TYPES = new Set<PropertyType>([
  "yeni_tikili",
  "kohne_tikili",
  "heyet_evi",
  "bag_evi",
  "ofis_kommersiya",
]);

export interface AdminComparableRow {
  id: string;
  titleAz: string;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz: string | null;
  propertyType: PropertyType;
  areaSqm: number;
  rooms: number;
  repairLevel: RepairLevel;
  priceAzn: number;
  pricePerSqmAzn: number;
  sourcePortal: string;
  sourceUrl: string | null;
  listedAt: string;
  createdAt: string;
}

export interface PortalCountItem {
  portal: string;
  count: number;
}

export interface AdminComparablesQueryResult {
  comparables: AdminComparableRow[];
  totalCount: number;
  realPortalCount: number;
  filteredCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  portalCounts: PortalCountItem[];
}

export async function queryAdminComparables(params: {
  page?: number;
  pageSize?: number;
  search?: string | null;
  portal?: string | null;
  propertyType?: string | null;
  onlyReal?: boolean;
}): Promise<AdminComparablesQueryResult> {
  const db = await getDb();
  const t = getTables();

  const pageSize = Math.min(Math.max(Math.round(params.pageSize ?? 50), 1), 250);
  const requestedPage = Math.max(Math.round(params.page ?? 1), 1);

  const filters: SQL[] = [eq(t.comparableListings.isActive, true)];

  const cleanPortal = params.portal?.trim();
  if (cleanPortal && cleanPortal !== "all") {
    filters.push(eq(t.comparableListings.sourcePortal, cleanPortal));
  }

  const cleanType = params.propertyType?.trim() as PropertyType | undefined;
  if (cleanType && ALLOWED_PROPERTY_TYPES.has(cleanType)) {
    filters.push(eq(t.comparableListings.propertyType, cleanType));
  }

  if (params.onlyReal) {
    filters.push(isNotNull(t.comparableListings.sourceUrl));
  }

  const cleanSearch = params.search?.trim().toLowerCase();
  if (cleanSearch) {
    const pattern = `%${cleanSearch}%`;
    const searchClause = or(
      sql`lower(${t.comparableListings.titleAz}) like ${pattern}`,
      sql`lower(${t.comparableListings.cityNameAz}) like ${pattern}`,
      sql`lower(coalesce(${t.comparableListings.districtNameAz}, '')) like ${pattern}`,
      sql`lower(coalesce(${t.comparableListings.microDistrictNameAz}, '')) like ${pattern}`,
      sql`lower(${t.comparableListings.sourcePortal}) like ${pattern}`,
      sql`lower(coalesce(${t.comparableListings.sourceUrl}, '')) like ${pattern}`,
    );
    if (searchClause) {
      filters.push(searchClause);
    }
  }

  const whereClause = and(...filters);

  const [totalRow, realRow, filteredRow, portalGroups] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(t.comparableListings)
      .where(eq(t.comparableListings.isActive, true)),
    db
      .select({ count: sql<number>`count(*)` })
      .from(t.comparableListings)
      .where(
        and(
          eq(t.comparableListings.isActive, true),
          isNotNull(t.comparableListings.sourceUrl),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)` })
      .from(t.comparableListings)
      .where(whereClause),
    db
      .select({
        portal: t.comparableListings.sourcePortal,
        count: sql<number>`count(*)`,
      })
      .from(t.comparableListings)
      .where(eq(t.comparableListings.isActive, true))
      .groupBy(t.comparableListings.sourcePortal)
      .orderBy(desc(sql<number>`count(*)`)),
  ]);

  const totalCount = Number(totalRow[0]?.count ?? 0);
  const realPortalCount = Number(realRow[0]?.count ?? 0);
  const filteredCount = Number(filteredRow[0]?.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
  const safePage = Math.min(requestedPage, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = await db
    .select()
    .from(t.comparableListings)
    .where(whereClause)
    .orderBy(desc(t.comparableListings.createdAt), desc(t.comparableListings.listedAt))
    .limit(pageSize)
    .offset(offset);

  return {
    comparables: rows.map((r) => ({
      id: r.id,
      titleAz: r.titleAz,
      cityNameAz: r.cityNameAz,
      districtNameAz: r.districtNameAz,
      microDistrictNameAz: r.microDistrictNameAz,
      propertyType: r.propertyType,
      areaSqm: r.areaSqm,
      rooms: r.rooms,
      repairLevel: r.repairLevel,
      priceAzn: r.priceAzn,
      pricePerSqmAzn: r.pricePerSqmAzn,
      sourcePortal: r.sourcePortal,
      sourceUrl: r.sourceUrl,
      listedAt: r.listedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    })),
    totalCount,
    realPortalCount,
    filteredCount,
    page: safePage,
    pageSize,
    totalPages,
    portalCounts: portalGroups.map((g) => ({
      portal: g.portal,
      count: Number(g.count ?? 0),
    })),
  };
}
