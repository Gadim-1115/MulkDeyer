import crypto from "node:crypto";
import { and, asc, eq, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import type { PropertyType } from "@/lib/db/types";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson } from "@/lib/security/sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROPERTY_ORDER: Record<PropertyType, number> = {
  yeni_tikili: 0,
  kohne_tikili: 1,
  heyet_evi: 2,
  bag_evi: 3,
  ofis_kommersiya: 4,
};

const CreateBenchmarkSchema = z.strictObject({
  benchmarkKey: z.string().trim().min(3).max(120),
  citySlug: z.string().trim().min(2).max(60),
  cityNameAz: z.string().trim().min(2).max(80),
  districtSlug: z.string().trim().max(60).nullable().optional(),
  districtNameAz: z.string().trim().max(80).nullable().optional(),
  microDistrictSlug: z.string().trim().max(60).nullable().optional(),
  microDistrictNameAz: z.string().trim().max(80).nullable().optional(),
  propertyType: z.enum([
    "yeni_tikili",
    "kohne_tikili",
    "heyet_evi",
    "bag_evi",
    "ofis_kommersiya",
  ]),
  basePricePerSqmAzn: z.number().finite().min(100).max(100_000),
  landPricePerSotAzn: z.number().finite().min(500).max(5_000_000).default(15_000),
  minSpreadPct: z.number().finite().min(0.02).max(0.4).default(0.08),
  maxSpreadPct: z.number().finite().min(0.02).max(0.4).default(0.09),
  rentalYieldAnnualPct: z.number().finite().min(1).max(25).default(5.5),
  annualTrendPct: z.number().finite().min(-20).max(40).default(7.5),
  isActive: z.boolean().default(true),
});

export function toBenchmarkDto(row: {
  id: string;
  benchmarkKey: string;
  citySlug: string;
  cityNameAz: string;
  districtSlug: string | null;
  districtNameAz: string | null;
  microDistrictSlug: string | null;
  microDistrictNameAz: string | null;
  propertyType: PropertyType;
  basePricePerSqmAzn: number;
  landPricePerSotAzn: number;
  minSpreadPct: number;
  maxSpreadPct: number;
  rentalYieldAnnualPct: number;
  annualTrendPct: number;
  isActive: boolean;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    benchmarkKey: row.benchmarkKey,
    citySlug: row.citySlug,
    cityNameAz: row.cityNameAz,
    districtSlug: row.districtSlug,
    districtNameAz: row.districtNameAz,
    microDistrictSlug: row.microDistrictSlug,
    microDistrictNameAz: row.microDistrictNameAz,
    nameAz: row.microDistrictNameAz ?? row.districtNameAz ?? row.cityNameAz,
    district: row.districtNameAz,
    microDistrict: row.microDistrictNameAz,
    slug: row.microDistrictSlug ?? row.districtSlug ?? row.citySlug,
    propertyType: row.propertyType,
    basePricePerSqmAzn: row.basePricePerSqmAzn,
    yeniTikiliSqm: row.basePricePerSqmAzn,
    landPricePerSotAzn: row.landPricePerSotAzn,
    minSpreadPct: row.minSpreadPct,
    maxSpreadPct: row.maxSpreadPct,
    rentalYieldAnnualPct: row.rentalYieldAnnualPct,
    annualTrendPct: row.annualTrendPct,
    isActive: row.isActive,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    await ensureSeeded();

    const url = new URL(req.url);
    const citySlug = url.searchParams.get("citySlug")?.trim() || null;
    const propertyType = url.searchParams.get("propertyType")?.trim() || null;
    const search = url.searchParams.get("search")?.trim().toLowerCase() || null;

    const db = await getDb();
    const t = getTables();

    const conditions: SQL[] = [];
    if (citySlug) conditions.push(eq(t.districtBenchmarks.citySlug, citySlug));
    if (
      propertyType === "yeni_tikili" ||
      propertyType === "kohne_tikili" ||
      propertyType === "heyet_evi" ||
      propertyType === "bag_evi" ||
      propertyType === "ofis_kommersiya"
    ) {
      conditions.push(eq(t.districtBenchmarks.propertyType, propertyType));
    }

    const rows = await db
      .select()
      .from(t.districtBenchmarks)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(t.districtBenchmarks.cityNameAz), asc(t.districtBenchmarks.districtNameAz));

    rows.sort((a, b) => {
      const pDiff = (PROPERTY_ORDER[a.propertyType] ?? 9) - (PROPERTY_ORDER[b.propertyType] ?? 9);
      if (pDiff !== 0) return pDiff;
      return a.benchmarkKey.localeCompare(b.benchmarkKey);
    });

    const filtered = search
      ? rows.filter((r) =>
          [
            r.cityNameAz,
            r.districtNameAz ?? "",
            r.microDistrictNameAz ?? "",
            r.benchmarkKey,
          ]
            .join(" ")
            .toLowerCase()
            .includes(search),
        )
      : rows;

    return noStoreJson({ benchmarks: filtered.map(toBenchmarkDto) });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  const csrf = sameOriginViolation(req);
  if (csrf) return csrf;

  try {
    const admin = await requireAdmin(req);
    const parsed = await parseStrictJson(req, CreateBenchmarkSchema);
    if (!parsed.ok) return parsed.response;
    const d = parsed.data;

    const db = await getDb();
    const t = getTables();

    const existing = await db
      .select({ id: t.districtBenchmarks.id })
      .from(t.districtBenchmarks)
      .where(eq(t.districtBenchmarks.benchmarkKey, d.benchmarkKey))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Bu benchmark açarı artıq mövcuddur", code: "DUPLICATE_KEY" },
        { status: 409 },
      );
    }

    const id = crypto.randomUUID();
    const now = new Date();
    const record = {
      id,
      benchmarkKey: d.benchmarkKey,
      citySlug: d.citySlug,
      cityNameAz: d.cityNameAz,
      districtSlug: d.districtSlug ?? null,
      districtNameAz: d.districtNameAz ?? null,
      microDistrictSlug: d.microDistrictSlug ?? null,
      microDistrictNameAz: d.microDistrictNameAz ?? null,
      propertyType: d.propertyType,
      basePricePerSqmAzn: d.basePricePerSqmAzn,
      landPricePerSotAzn: d.landPricePerSotAzn,
      minSpreadPct: d.minSpreadPct,
      maxSpreadPct: d.maxSpreadPct,
      rentalYieldAnnualPct: d.rentalYieldAnnualPct,
      annualTrendPct: d.annualTrendPct,
      isActive: d.isActive,
      createdAt: now,
      updatedAt: now,
    };

    await db.transaction(async (tx) => {
      await tx.insert(t.districtBenchmarks).values(record);
      await writeAuditLog(
        {
          actorUserId: admin.userId,
          actorEmail: admin.email,
          action: "admin.benchmark_created",
          entityType: "district_benchmark",
          entityId: id,
          details: {
            benchmarkKey: d.benchmarkKey,
            basePricePerSqmAzn: d.basePricePerSqmAzn,
          },
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    return noStoreJson({ id, benchmark: toBenchmarkDto(record) }, { status: 201 });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
