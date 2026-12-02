import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { canAccessOwnedRecord } from "@/lib/auth/guest";
import type { SessionContext } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{16,128}$/;

const FORBIDDEN_KEYS = new Set([
  "storageKey",
  "guestTokenHash",
  "passwordHash",
  "tokenHash",
  "userId",
  "shareToken",
  "ipAddress",
  "email",
]);

/** Recursively removes internal / identifying keys from JSON payloads before they leave the server. */
export function stripInternalKeys<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripInternalKeys(v)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = stripInternalKeys(v);
    }
    return out as T;
  }
  return value;
}

export type ValuationRow = Awaited<ReturnType<typeof selectValuationRow>>;

async function selectValuationRow(where: ReturnType<typeof and>) {
  const db = await getDb();
  const t = getTables();
  const rows = await db.select().from(t.valuations).where(where).limit(1);
  return rows[0] ?? null;
}

export async function findValuationById(id: string) {
  if (!UUID_REGEX.test(id)) return null;
  const t = getTables();
  return selectValuationRow(eq(t.valuations.id, id));
}

/**
 * IDOR guard (Check #2): returns the valuation only when the caller owns it
 * (session user, matching guest cookie hash) or is an admin. Everyone else gets `null`
 * so routes can answer 404 without revealing existence.
 */
export async function findAccessibleValuation(
  id: string,
  session: SessionContext | null,
  guestHash: string | null,
) {
  const row = await findValuationById(id);
  if (!row) return null;
  return canAccessOwnedRecord(row, session, guestHash) ? row : null;
}

export async function findOwnedValuation(id: string, userId: string) {
  if (!UUID_REGEX.test(id)) return null;
  const t = getTables();
  return selectValuationRow(and(eq(t.valuations.id, id), eq(t.valuations.userId, userId)));
}

export async function findSharedValuation(shareToken: string) {
  if (!SHARE_TOKEN_REGEX.test(shareToken)) return null;
  const t = getTables();
  return selectValuationRow(
    and(eq(t.valuations.shareToken, shareToken), isNull(t.valuations.shareRevokedAt)),
  );
}

export interface ValuationDto {
  id: string;
  mode: "manual" | "url";
  createdAt: string;
  sourceUrl: string | null;
  sourcePortal: string | null;
  askingPriceAzn: number | null;
  cityNameAz: string;
  districtNameAz: string | null;
  microDistrictNameAz: string | null;
  propertyType: string;
  buildingProject: string | null;
  areaSqm: number;
  landSot: number | null;
  rooms: number;
  floor: number | null;
  totalFloors: number | null;
  documentType: string;
  repairLevel: string;
  isFurnished: boolean;
  minPriceAzn: number;
  estimatedPriceAzn: number;
  maxPriceAzn: number;
  propertyOnlyAzn: number;
  furnitureValueAzn: number;
  pricePerSqmAzn: number;
  districtAvgPerSqmAzn: number;
  confidenceScore: number;
  confidenceLabel: string;
  isShared: boolean;
  result: unknown;
  input: unknown;
}

export function toValuationDto(row: NonNullable<ValuationRow>, opts?: { owner?: boolean }): ValuationDto {
  return {
    id: row.id,
    mode: row.mode,
    createdAt: row.createdAt.toISOString(),
    sourceUrl: row.sourceUrl,
    sourcePortal: row.sourcePortal,
    askingPriceAzn: row.askingPriceAzn,
    cityNameAz: row.cityNameAz,
    districtNameAz: row.districtNameAz,
    microDistrictNameAz: row.microDistrictNameAz,
    propertyType: row.propertyType,
    buildingProject: row.buildingProject,
    areaSqm: row.areaSqm,
    landSot: row.landSot,
    rooms: row.rooms,
    floor: row.floor,
    totalFloors: row.totalFloors,
    documentType: row.documentType,
    repairLevel: row.repairLevel,
    isFurnished: row.isFurnished,
    minPriceAzn: row.minPriceAzn,
    estimatedPriceAzn: row.estimatedPriceAzn,
    maxPriceAzn: row.maxPriceAzn,
    propertyOnlyAzn: row.propertyOnlyAzn,
    furnitureValueAzn: row.furnitureValueAzn,
    pricePerSqmAzn: row.pricePerSqmAzn,
    districtAvgPerSqmAzn: row.districtAvgPerSqmAzn,
    confidenceScore: row.confidenceScore,
    confidenceLabel: row.confidenceLabel,
    isShared: Boolean(row.shareToken && !row.shareRevokedAt),
    result: stripInternalKeys(row.resultPayload),
    // Raw input may contain the owner's sourceUrl/photoIds; only the owner view keeps it.
    input: opts?.owner ? stripInternalKeys(row.inputPayload) : null,
  };
}
