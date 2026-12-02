import crypto from "node:crypto";
import { inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  attachGuestCookie,
  canAccessOwnedRecord,
  getVerifiedGuestTokenHash,
  resolveOrIssueGuestIdentity,
} from "@/lib/auth/guest";
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
} from "@/lib/auth/rate-limit";
import {
  getOptionalSession,
  hasPresentedSessionCredential,
} from "@/lib/auth/session";
import { isFeatureEnabled } from "@/lib/flags";
import {
  consumeCreditWithTx,
  creditErrorResponse,
  InsufficientCreditsError,
} from "@/lib/billing/credits";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import type { JsonObject } from "@/lib/db/types";
import { parseStrictJson } from "@/lib/security/sanitize";
import { ManualValuationInputSchema } from "@/lib/security/valuation-schemas";
import {
  enrichComparablesWithPropertyResult,
  findComparables,
} from "@/lib/valuation/comparables";
import { evaluateProperty } from "@/lib/valuation/engine";
import { ValuationValidationError } from "@/lib/valuation/geography";
import type { ValuationInput } from "@/types/valuation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  const session = await getOptionalSession(req);
  if (!session && (await hasPresentedSessionCredential(req))) {
    return NextResponse.json(
      {
        error: "Sessiyanız etibarsızdır və ya hesabınız deaktiv edilib",
        code: "UNAUTHORIZED",
      },
      { status: 401 },
    );
  }
  if (
    session?.role !== "ADMIN" &&
    (await isFeatureEnabled("MAINTENANCE_MODE", false))
  ) {
    return NextResponse.json(
      {
        error:
          "Sistemdə müvəqqəti texniki baxış işləri aparılır. Zəhmət olmasa bir az sonra yenidən cəhd edin.",
        code: "MAINTENANCE_MODE",
      },
      { status: 503 },
    );
  }
  const ip = getClientIp(req);

  const guest = session ? null : resolveOrIssueGuestIdentity(req);
  const existingGuestHash = session
    ? await getVerifiedGuestTokenHash(req)
    : guest!.guestTokenHash;

  // 1. Pre-transaction rate limits (Check #9, never nested inside db.transaction)
  if (!session && guest) {
    const rlTok = await checkRateLimit(
      `val:manual:guest:tok:${guest.guestTokenHash}`,
      5,
      15 * 60 * 1000,
    );
    if (!rlTok.allowed) {
      return NextResponse.json(
        {
          error:
            "Qonaq istifadəçilər üçün qiymətləndirmə limiti dolub. Daha çox qiymətləndirmə üçün pulsuz hesab açın.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: rateLimitHeaders(rlTok) },
      );
    }

    const rlIp = await checkRateLimit(
      `val:manual:guest:ip:${ip}`,
      15,
      15 * 60 * 1000,
    );
    if (!rlIp.allowed) {
      return NextResponse.json(
        {
          error: "Bu IP ünvanı üzrə qonaq limiti dolub. Zəhmət olmasa daxil olun və ya bir az gözləyin.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: rateLimitHeaders(rlIp) },
      );
    }
  } else if (session) {
    const rlUser = await checkRateLimit(
      `val:manual:user:${session.userId}`,
      session.role === "ADMIN" ? 1000 : 60,
      15 * 60 * 1000,
    );
    if (!rlUser.allowed) {
      return NextResponse.json(
        {
          error: "Çox sayda sorğu göndərildi. Zəhmət olmasa bir az sonra yenidən cəhd edin.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: rateLimitHeaders(rlUser) },
      );
    }
  }

  // 2. Strict Zod validation (rejects tampered/unknown keys like estimatedPriceAzn, credits, role)
  const parsed = await parseStrictJson(req, ManualValuationInputSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const inputData: ValuationInput = {
    ...parsed.data,
    deedAreaSqm: parsed.data.deedAreaSqm ?? undefined,
    balconyAreaSqm: parsed.data.balconyAreaSqm ?? undefined,
    district: parsed.data.district ?? undefined,
    microDistrict: parsed.data.microDistrict ?? undefined,
    streetAddress: parsed.data.streetAddress?.trim() || undefined,
  };

  // 3. Ensure seeded outside db.transaction (withSqliteTxLock non-nested invariant)
  await ensureSeeded();

  const db = await getDb();
  const t = getTables();

  // 4. Verify & load uploaded photos with strict IDOR ownership check (Check #2)
  const uniquePhotoIds = Array.from(new Set(inputData.photoIds ?? []));
  let photoRows: Array<{
    id: string;
    storageKey: string;
    userId: string | null;
    guestTokenHash: string | null;
    pixelMetrics: typeof t.uploadedPhotos.$inferSelect.pixelMetrics;
    inferredRepairLevel: typeof t.uploadedPhotos.$inferSelect.inferredRepairLevel;
    inferredRepairScore: number | null;
    detectedFurniture: boolean | null;
  }> = [];

  if (uniquePhotoIds.length > 0) {
    photoRows = await db
      .select({
        id: t.uploadedPhotos.id,
        storageKey: t.uploadedPhotos.storageKey,
        userId: t.uploadedPhotos.userId,
        guestTokenHash: t.uploadedPhotos.guestTokenHash,
        pixelMetrics: t.uploadedPhotos.pixelMetrics,
        inferredRepairLevel: t.uploadedPhotos.inferredRepairLevel,
        inferredRepairScore: t.uploadedPhotos.inferredRepairScore,
        detectedFurniture: t.uploadedPhotos.detectedFurniture,
      })
      .from(t.uploadedPhotos)
      .where(inArray(t.uploadedPhotos.id, uniquePhotoIds));

    if (photoRows.length !== uniquePhotoIds.length) {
      return NextResponse.json(
        { error: "Seçilmiş fotolardan biri tapılmadı", code: "PHOTO_NOT_FOUND" },
        { status: 404 },
      );
    }

    for (const row of photoRows) {
      if (!canAccessOwnedRecord(row, session, existingGuestHash)) {
        return NextResponse.json(
          {
            error: "Başqa istifadəçiyə aid fotodan istifadə icazəsi yoxdur",
            code: "FORBIDDEN",
          },
          { status: 403 },
        );
      }
    }
  }

  // 5. Server-authoritative valuation calculation + comparables (Check #4)
  let evaluation: Awaited<ReturnType<typeof evaluateProperty>>;
  try {
    const comparablesSummary = await findComparables(
      inputData,
      inputData.askingPriceAzn,
    );
    evaluation = await evaluateProperty(inputData, {
      photoRecords: photoRows,
      comparablesSummary,
    });
  } catch (err) {
    if (err instanceof ValuationValidationError) {
      return NextResponse.json(
        {
          error: err.message,
          code: "VALIDATION_ERROR",
          fieldErrors: err.field ? { [err.field]: [err.message] } : {},
        },
        { status: 400 },
      );
    }
    throw err;
  }

  const { result: rawResult, benchmark } = evaluation;
  const result = {
    ...rawResult,
    comparablesSummary: rawResult.comparablesSummary
      ? enrichComparablesWithPropertyResult(
          rawResult.comparablesSummary,
          rawResult.pricePerSqmAzn,
        )
      : null,
  };
  const valuationId = crypto.randomUUID();
  const now = new Date();
  let remainingCredits: number | null = null;

  // 6. Single atomic DB transaction (credit deduction + valuation insert + photo linking)
  try {
    await db.transaction(async (tx) => {
      if (session) {
        if (session.role === "ADMIN") {
          remainingCredits = 999_999;
        } else {
          const creditRes = await consumeCreditWithTx(tx, {
            userId: session.userId,
            cost: 1,
            reason: "manual_valuation",
            idempotencyKey: `val:${valuationId}`,
            referenceType: "valuation",
            referenceId: valuationId,
          });
          remainingCredits = creditRes.remainingCredits;
        }
      }

      await tx.insert(t.valuations).values({
        id: valuationId,
        shareToken: null,
        userId: session ? session.userId : null,
        guestTokenHash: session ? null : guest!.guestTokenHash,
        mode: "manual",
        sourceUrl: inputData.sourceUrl ?? null,
        sourcePortal: null,
        askingPriceAzn: inputData.askingPriceAzn ?? null,
        citySlug: benchmark.citySlug,
        cityNameAz: benchmark.cityNameAz,
        districtSlug: benchmark.districtSlug,
        districtNameAz: benchmark.districtNameAz,
        microDistrictSlug: benchmark.microDistrictSlug,
        microDistrictNameAz: benchmark.microDistrictNameAz,
        propertyType: inputData.propertyType,
        buildingProject: inputData.buildingProject ?? null,
        areaSqm: inputData.areaSqm,
        landSot: inputData.landSot ?? null,
        rooms: inputData.rooms,
        floor: inputData.floor ?? null,
        totalFloors: inputData.totalFloors ?? null,
        documentType: inputData.documentType,
        repairLevel: inputData.repairLevel,
        isFurnished: inputData.isFurnished,
        inputPayload: inputData as unknown as JsonObject,
        minPriceAzn: result.minPriceAzn,
        estimatedPriceAzn: result.estimatedPriceAzn,
        maxPriceAzn: result.maxPriceAzn,
        propertyOnlyAzn: result.propertyOnlyAzn,
        furnitureValueAzn: result.furnitureValueAzn,
        pricePerSqmAzn: result.pricePerSqmAzn,
        districtAvgPerSqmAzn: result.districtAvgPerSqmAzn,
        confidenceScore: result.confidenceScore,
        confidenceLabel: result.confidenceLabel,
        resultPayload: result as unknown as JsonObject,
        shareRevokedAt: null,
        createdAt: now,
      });

      if (uniquePhotoIds.length > 0) {
        await tx
          .update(t.uploadedPhotos)
          .set({
            valuationId,
            ...(session ? { userId: session.userId, guestTokenHash: null } : {}),
          })
          .where(inArray(t.uploadedPhotos.id, uniquePhotoIds));
      }
    });
  } catch (err) {
    if (err instanceof InsufficientCreditsError) {
      return creditErrorResponse(err)!;
    }
    throw err;
  }

  const res = NextResponse.json(
    {
      valuationId,
      mode: session ? "authenticated" : "guest_preview",
      remainingCredits,
      result,
    },
    { status: 201 },
  );

  if (guest?.newCookieToken) {
    attachGuestCookie(res, guest.newCookieToken);
  }

  return res;
}
