import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { queryAdminComparables } from "@/lib/admin/comparables-query";
import { writeAuditLog } from "@/lib/auth/audit";
import { getClientIp } from "@/lib/auth/rate-limit";
import { noStoreJson } from "@/lib/auth/responses";
import { authErrorResponse, requireAdmin } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { sameOriginViolation } from "@/lib/security/origin";
import { parseStrictJson, sanitizeHttpUrl } from "@/lib/security/sanitize";
import {
  resolveBaselineFromGeography,
  validateAndNormalizeLocation,
  ValuationValidationError,
} from "@/lib/valuation/geography";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateComparableSchema = z.strictObject({
  title: z.string().trim().min(3).max(160).optional(),
  titleAz: z.string().trim().min(3).max(160).optional(),
  cityOrRegion: z.string().trim().min(2).max(80).default("Bakı"),
  district: z.string().trim().max(80).nullable().optional(),
  microDistrict: z.string().trim().max(80).nullable().optional(),
  propertyType: z.enum([
    "yeni_tikili",
    "kohne_tikili",
    "heyet_evi",
    "bag_evi",
    "ofis_kommersiya",
  ]),
  buildingProject: z
    .enum(["stalinka", "minsk", "leninqrad", "kiyev", "eksperimental", "xrusov"])
    .nullable()
    .optional(),
  areaSqm: z.number().finite().min(10, "Sahə minimum 10 m² olmalıdır").max(5000),
  landSot: z.number().finite().min(0.5).max(200).nullable().optional(),
  rooms: z.number().int().min(1).max(30),
  floor: z.number().int().min(-1).max(60).nullable().optional(),
  totalFloors: z.number().int().min(1).max(60).nullable().optional(),
  repairLevel: z
    .enum(["temirsiz", "orta", "yaxsi", "ela_dizayner"])
    .default("yaxsi"),
  documentType: z
    .enum(["cixaris", "muqavile", "belediyye", "senedsiz", "namelum"])
    .default("cixaris"),
  priceAzn: z
    .number()
    .finite()
    .min(1000, "Qiymət minimum 1 000 AZN olmalıdır")
    .max(50_000_000),
  source: z.string().trim().max(60).optional(),
  sourcePortal: z.string().trim().max(60).optional(),
  sourceUrl: z.string().trim().max(500).nullable().optional(),
  isOutlier: z.boolean().default(false),
});

export async function GET(req: Request): Promise<NextResponse> {
  try {
    await requireAdmin(req);
    await ensureSeeded();

    const url = new URL(req.url);
    const pageParam = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
    const rawPageSize =
      url.searchParams.get("pageSize") ?? url.searchParams.get("limit") ?? "50";
    const pageSizeParam = Number.parseInt(rawPageSize, 10);

    const data = await queryAdminComparables({
      page: Number.isFinite(pageParam) ? pageParam : 1,
      pageSize: Number.isFinite(pageSizeParam) ? pageSizeParam : 50,
      search: url.searchParams.get("search"),
      portal: url.searchParams.get("portal"),
      propertyType: url.searchParams.get("propertyType"),
      onlyReal: url.searchParams.get("onlyReal") === "true",
    });

    return noStoreJson(data);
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
    const parsed = await parseStrictJson(req, CreateComparableSchema);
    if (!parsed.ok) return parsed.response;
    const d = parsed.data;

    const titleAz = (d.titleAz ?? d.title ?? "").trim();
    if (titleAz.length < 3) {
      return NextResponse.json(
        { error: "Elan başlığı ən azı 3 simvol olmalıdır", code: "VALIDATION_ERROR" },
        { status: 400 },
      );
    }

    let safeUrl: string | null = null;
    if (d.sourceUrl) {
      safeUrl = sanitizeHttpUrl(d.sourceUrl);
      if (!safeUrl) {
        return NextResponse.json(
          { error: "Keçid yalnız http/https ola bilər", code: "VALIDATION_ERROR" },
          { status: 400 },
        );
      }
    }

    let geo: ReturnType<typeof resolveBaselineFromGeography>;
    try {
      const normalized = validateAndNormalizeLocation({
        cityOrRegion: d.cityOrRegion,
        district: d.district ?? undefined,
        microDistrict: d.microDistrict ?? undefined,
      });
      geo = resolveBaselineFromGeography({
        cityOrRegion: normalized.cityOrRegion,
        district: normalized.district,
        microDistrict: normalized.microDistrict,
        propertyType: d.propertyType,
      });
    } catch (err) {
      if (err instanceof ValuationValidationError) {
        return NextResponse.json(
          { error: err.message, code: "VALIDATION_ERROR" },
          { status: 400 },
        );
      }
      throw err;
    }

    const db = await getDb();
    const t = getTables();
    const id = crypto.randomUUID();
    const now = new Date();
    const pricePerSqmAzn = Math.round(d.priceAzn / d.areaSqm);
    const sourcePortal = (d.sourcePortal ?? d.source ?? "admin").trim() || "admin";

    const row = {
      id,
      seedKey: null,
      titleAz,
      citySlug: geo.citySlug,
      cityNameAz: geo.cityNameAz,
      districtSlug: geo.districtSlug,
      districtNameAz: geo.districtNameAz,
      microDistrictSlug: geo.microDistrictSlug,
      microDistrictNameAz: geo.microDistrictNameAz,
      propertyType: d.propertyType,
      buildingProject: d.buildingProject ?? null,
      areaSqm: d.areaSqm,
      landSot: d.landSot ?? null,
      rooms: d.rooms,
      floor: d.floor ?? null,
      totalFloors: d.totalFloors ?? null,
      repairLevel: d.repairLevel,
      documentType: d.documentType,
      priceAzn: Math.round(d.priceAzn),
      pricePerSqmAzn,
      sourcePortal,
      sourceUrl: safeUrl,
      isOutlier: d.isOutlier,
      isActive: true,
      listedAt: now,
      createdAt: now,
    };

    await db.transaction(async (tx) => {
      await tx.insert(t.comparableListings).values(row);
      await writeAuditLog(
        {
          actorUserId: admin.userId,
          actorEmail: admin.email,
          action: "admin.comparable_created",
          entityType: "comparable_listing",
          entityId: id,
          details: { titleAz, priceAzn: row.priceAzn, areaSqm: row.areaSqm },
          ipAddress: getClientIp(req),
        },
        tx,
      );
    });

    return noStoreJson(
      {
        id,
        comparable: {
          ...row,
          listedAt: row.listedAt.toISOString(),
          createdAt: row.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
