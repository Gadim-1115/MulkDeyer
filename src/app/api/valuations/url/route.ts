import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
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
import { findDemoListingPreset } from "@/lib/scraper/demoPresets";
import { parseListingContent } from "@/lib/scraper/listingParser";
import { safeFetchHtml, safeFetchImage } from "@/lib/scraper/safeFetch";
import { parseStrictJson, sanitizeHttpUrl } from "@/lib/security/sanitize";
import { urlValuationRequestSchema } from "@/lib/security/valuation-schemas";
import {
  deleteStoredPhotoFile,
  type StoredPhotoOutput,
  validateAndStorePhoto,
} from "@/lib/uploads/storage";
import {
  enrichComparablesWithPropertyResult,
  findComparables,
} from "@/lib/valuation/comparables";
import { evaluateProperty } from "@/lib/valuation/engine";
import {
  validateAndNormalizeLocation,
  ValuationValidationError,
} from "@/lib/valuation/geography";
import {
  analyzeSinglePhotoPixels,
  type SinglePhotoAnalysis,
} from "@/lib/vision/pixel-analyzer";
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

  // 1. Pre-transaction rate limits (Check #9)
  if (!session && guest) {
    const rlTok = await checkRateLimit(
      `val:url:guest:tok:${guest.guestTokenHash}`,
      5,
      15 * 60 * 1000,
    );
    if (!rlTok.allowed) {
      return NextResponse.json(
        {
          error:
            "Qonaq istifadəçilər üçün elan təhlili limiti dolub. Daha çox qiymətləndirmə üçün pulsuz hesab açın.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: rateLimitHeaders(rlTok) },
      );
    }

    const rlIp = await checkRateLimit(
      `val:url:guest:ip:${ip}`,
      15,
      15 * 60 * 1000,
    );
    if (!rlIp.allowed) {
      return NextResponse.json(
        {
          error:
            "Bu IP ünvanı üzrə qonaq limiti dolub. Zəhmət olmasa daxil olun və ya bir az gözləyin.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: rateLimitHeaders(rlIp) },
      );
    }
  } else if (session) {
    const rlUser = await checkRateLimit(
      `val:url:user:${session.userId}`,
      session.role === "ADMIN" ? 1000 : 60,
      15 * 60 * 1000,
    );
    if (!rlUser.allowed) {
      return NextResponse.json(
        {
          error:
            "Çox sayda sorğu göndərildi. Zəhmət olmasa bir az sonra yenidən cəhd edin.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: rateLimitHeaders(rlUser) },
      );
    }
  }

  // 2. Strict Zod validation (Check #5 & #8)
  const parsedBody = await parseStrictJson(req, urlValuationRequestSchema);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }
  const data = parsedBody.data;

  // 3. Ensure seeded outside db.transaction (withSqliteTxLock non-nested invariant)
  await ensureSeeded();

  const db = await getDb();
  const t = getTables();

  const pastedRaw = data.pastedContent ?? data.pastedHtml;
  const usesLiveUrl = Boolean(data.url) && !pastedRaw && !data.demoPresetId;

  // 4. Feature flag check for live URL scraping
  if (usesLiveUrl) {
    const [flag] = await db
      .select({ enabled: t.featureFlags.enabled })
      .from(t.featureFlags)
      .where(eq(t.featureFlags.key, "ENABLE_URL_SCRAPING"))
      .limit(1);

    if (flag && flag.enabled === false) {
      return NextResponse.json(
        {
          error:
            "Elan linkindən avtomatik oxuma müvəqqəti dayandırılıb. Elanın mətnini və ya HTML kodunu yapışdıraraq və ya əl ilə qiymətləndirmədən istifadə edərək davam edə bilərsiniz.",
          errorAz:
            "Elan linkindən avtomatik oxuma müvəqqəti dayandırılıb. Elanın mətnini və ya HTML kodunu yapışdıraraq davam edə bilərsiniz.",
          code: "FEATURE_DISABLED",
          fetchStatus: "DISABLED",
        },
        { status: 503 },
      );
    }
  }

  // 5. Resolve listing HTML/text BEFORE any credit deduction
  let rawContent = "";
  let fetchStatus: "OK" | "PASTE" | "DEMO" = "OK";
  let finalUrl: string | undefined = sanitizeHttpUrl(data.url) ?? undefined;
  let demoIsFurnishedDefault = false;

  if (pastedRaw) {
    rawContent = pastedRaw;
    fetchStatus = "PASTE";
  } else if (data.demoPresetId) {
    const preset = findDemoListingPreset(data.demoPresetId);
    if (!preset) {
      return NextResponse.json(
        {
          error: "Seçilmiş nümunə elan tapılmadı",
          code: "INVALID_DEMO_PRESET",
        },
        { status: 400 },
      );
    }
    rawContent = preset.html;
    fetchStatus = "DEMO";
    finalUrl = preset.sourceUrl;
    demoIsFurnishedDefault = preset.isFurnishedDefault;
  } else if (data.url) {
    const fetchRes = await safeFetchHtml(data.url);
    if (fetchRes.status !== "OK" || !fetchRes.html) {
      const httpStatus = fetchRes.status === "INVALID" ? 400 : 422;
      return NextResponse.json(
        {
          error:
            fetchRes.errorAz ??
            "Elan linki oxuna bilmədi. Zəhmət olmasa elanın mətnini yapışdırın.",
          errorAz:
            fetchRes.errorAz ??
            "Elan linki oxuna bilmədi. Zəhmət olmasa elanın mətnini yapışdırın.",
          code: fetchRes.status,
          fetchStatus: fetchRes.status,
          remoteHttpStatus: fetchRes.httpStatus,
        },
        { status: httpStatus },
      );
    }
    rawContent = fetchRes.html;
    fetchStatus = "OK";
    finalUrl = fetchRes.finalUrl ?? finalUrl;
  }

  // 6. Multi-layer parser
  const parsedListing = parseListingContent(rawContent, finalUrl);

  // 7. Merge parsed attributes + overrides + safe defaults
  const ov = data.overrides;
  const fallbackWarnings: string[] = [];

  const propertyType =
    ov?.propertyType ?? parsedListing.input.propertyType ?? "yeni_tikili";
  if (!ov?.propertyType && !parsedListing.input.propertyType) {
    fallbackWarnings.push(
      "Əmlak növü elanda tapılmadığı üçün 'Yeni tikili' kimi qəbul edildi.",
    );
  }

  let buildingProject =
    propertyType === "kohne_tikili"
      ? (ov?.buildingProject ?? parsedListing.input.buildingProject ?? "leninqrad")
      : undefined;
  if (
    propertyType === "kohne_tikili" &&
    !ov?.buildingProject &&
    !parsedListing.input.buildingProject
  ) {
    buildingProject = "leninqrad";
    fallbackWarnings.push(
      "Köhnə tikili layihəsi göstərilmədiyi üçün standart Leninqrad layihəsi əsas götürüldü.",
    );
  }

  const areaSqm = ov?.areaSqm ?? parsedListing.input.areaSqm ?? 65;
  if (ov?.areaSqm === undefined && parsedListing.input.areaSqm === undefined) {
    fallbackWarnings.push(
      "Sahə (m²) elanda tapılmadığı üçün təxmini 65 m² qəbul edildi.",
    );
  }

  const rooms = ov?.rooms ?? parsedListing.input.rooms ?? 2;
  if (ov?.rooms === undefined && parsedListing.input.rooms === undefined) {
    fallbackWarnings.push(
      "Otaq sayı elanda tapılmadığı üçün təxmini 2 otaq qəbul edildi.",
    );
  }

  const isMultiFloor =
    propertyType === "yeni_tikili" ||
    propertyType === "kohne_tikili" ||
    propertyType === "ofis_kommersiya";

  let floor: number | undefined;
  let totalFloors: number | undefined;
  if (isMultiFloor) {
    totalFloors =
      ov?.totalFloors ??
      parsedListing.input.totalFloors ??
      (propertyType === "kohne_tikili" ? 5 : 12);
    const rawFloor =
      ov?.floor ??
      parsedListing.input.floor ??
      (propertyType === "kohne_tikili" ? 3 : 5);
    floor = rawFloor === 0 ? 1 : Math.min(rawFloor, totalFloors);
    if (
      ov?.floor === undefined &&
      parsedListing.input.floor === undefined
    ) {
      fallbackWarnings.push(
        `Mərtəbə məlumatı tam olmadığından təxmini ${floor}/${totalFloors} qəbul edildi.`,
      );
    }
  }

  const isHouse = propertyType === "heyet_evi" || propertyType === "bag_evi";
  const landSot = isHouse
    ? (ov?.landSot ?? parsedListing.input.landSot ?? 3)
    : ov?.landSot;

  const documentType =
    ov?.documentType ?? parsedListing.input.documentType ?? "namelum";
  const repairLevel =
    ov?.repairLevel ?? parsedListing.input.repairLevel ?? "orta";

  const isFurnished =
    data.isFurnished ??
    parsedListing.input.isFurnished ??
    demoIsFurnishedDefault;

  // Location normalization
  const rawCity = ov?.cityOrRegion ?? parsedListing.input.cityOrRegion ?? "baki";
  const rawDistrict =
    ov?.district !== undefined
      ? ov.district ?? undefined
      : ov?.cityOrRegion
        ? undefined
        : parsedListing.input.district;
  const rawMicro =
    ov?.microDistrict !== undefined
      ? ov.microDistrict ?? undefined
      : ov?.cityOrRegion || ov?.district !== undefined
        ? undefined
        : parsedListing.input.microDistrict;

  let normalizedLoc: {
    cityOrRegion: string;
    district: string | undefined;
    microDistrict: string | undefined;
  };
  try {
    normalizedLoc = validateAndNormalizeLocation({
      cityOrRegion: rawCity,
      district: rawDistrict,
      microDistrict: rawMicro,
    });
  } catch (err) {
    if (ov?.cityOrRegion || ov?.district || ov?.microDistrict) {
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
    // Graceful location fallback for messy scraped text
    try {
      normalizedLoc = validateAndNormalizeLocation({
        cityOrRegion: rawCity,
        district: rawDistrict,
        microDistrict: undefined,
      });
    } catch {
      normalizedLoc = {
        cityOrRegion: "baki",
        district: undefined,
        microDistrict: undefined,
      };
      fallbackWarnings.push(
        "Elanın dəqiq rayonu avtomatik müəyyən edilmədi; Bakı üzrə ümumi bazar bazası tətbiq olundu.",
      );
    }
  }

  // Rental listings NEVER compare monthly rent as sale askingPriceAzn
  const effectiveAskingPriceAzn =
    ov?.askingPriceAzn !== undefined
      ? (ov.askingPriceAzn ?? undefined)
      : parsedListing.isRental
        ? undefined
        : parsedListing.askingPriceAzn;

  const isMortgageEligible =
    documentType === "cixaris"
      ? (ov?.isMortgageEligible ?? parsedListing.input.isMortgageEligible)
      : false;

  const uniqueUserPhotoIds = Array.from(new Set(data.photoIds ?? []));

  const normalizedInput: ValuationInput = {
    cityOrRegion: normalizedLoc.cityOrRegion,
    district: normalizedLoc.district,
    microDistrict: normalizedLoc.microDistrict,
    streetAddress:
      ov?.streetAddress !== undefined
        ? ov.streetAddress?.trim() || undefined
        : parsedListing.input.streetAddress ?? undefined,
    metroMinutes: ov?.metroMinutes ?? parsedListing.input.metroMinutes,
    propertyType,
    buildingProject,
    areaSqm,
    areaProfile: ov?.areaProfile ?? parsedListing.input.areaProfile,
    deedAreaSqm:
      ov?.deedAreaSqm !== undefined
        ? (ov.deedAreaSqm ?? undefined)
        : parsedListing.input.deedAreaSqm,
    balconyAreaSqm:
      ov?.balconyAreaSqm !== undefined
        ? (ov.balconyAreaSqm ?? undefined)
        : parsedListing.input.balconyAreaSqm,
    landSot,
    rooms,
    floor,
    totalFloors,
    hasElevator: ov?.hasElevator ?? parsedListing.input.hasElevator,
    documentType,
    repairLevel,
    heatingType: ov?.heatingType ?? parsedListing.input.heatingType,
    ceilingHeightM: ov?.ceilingHeightM ?? parsedListing.input.ceilingHeightM,
    buildingAgeYears:
      ov?.buildingAgeYears ?? parsedListing.input.buildingAgeYears,
    viewType: ov?.viewType ?? parsedListing.input.viewType,
    parkingType: ov?.parkingType ?? parsedListing.input.parkingType,
    isMortgageEligible,
    isFurnished,
    quickFurnishedMode: data.quickFurnishedMode,
    quickFurnitureCondition: data.quickFurnitureCondition,
    furnitureItems: isFurnished ? data.furnitureItems : undefined,
    photoIds: uniqueUserPhotoIds,
    askingPriceAzn: effectiveAskingPriceAzn,
    sourceUrl: finalUrl ?? sanitizeHttpUrl(data.url) ?? undefined,
  };

  // 8. Optional previewOnly mode (0 credits deducted)
  if (data.previewOnly === true) {
    return NextResponse.json(
      {
        previewOnly: true,
        fetchStatus,
        parsedListing,
        normalizedInput,
      },
      { status: 200 },
    );
  }

  // 9. Pre-flight credit check BEFORE downloading remote images to disk
  if (session && session.credits < 1) {
    return NextResponse.json(
      {
        error: "Qiymətləndirmə üçün kifayət qədər kreditiniz yoxdur",
        code: "INSUFFICIENT_CREDITS",
        requiredCredits: 1,
        currentCredits: session.credits,
      },
      { status: 402 },
    );
  }

  // 10. Verify user-supplied photoIds (Check #2 IDOR) + best-effort remote image analysis
  let userPhotoRows: Array<{
    id: string;
    storageKey: string;
    userId: string | null;
    guestTokenHash: string | null;
    pixelMetrics: typeof t.uploadedPhotos.$inferSelect.pixelMetrics;
    inferredRepairLevel: typeof t.uploadedPhotos.$inferSelect.inferredRepairLevel;
    inferredRepairScore: number | null;
    detectedFurniture: boolean | null;
  }> = [];

  if (uniqueUserPhotoIds.length > 0) {
    userPhotoRows = await db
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
      .where(inArray(t.uploadedPhotos.id, uniqueUserPhotoIds));

    if (userPhotoRows.length !== uniqueUserPhotoIds.length) {
      return NextResponse.json(
        { error: "Seçilmiş fotolardan biri tapılmadı", code: "PHOTO_NOT_FOUND" },
        { status: 404 },
      );
    }

    for (const row of userPhotoRows) {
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

  const newlyStoredPhotos: Array<{
    stored: StoredPhotoOutput;
    analysis: SinglePhotoAnalysis;
  }> = [];

  const ownerContext = session
    ? { userId: session.userId, guestTokenHash: null }
    : { userId: null, guestTokenHash: guest!.guestTokenHash };

  const remoteCandidateUrls = parsedListing.extractedImageUrls.slice(0, 10);
  if (remoteCandidateUrls.length > 0 && fetchStatus !== "DEMO") {
    for (const imgUrl of remoteCandidateUrls) {
      try {
        const imgRes = await safeFetchImage(imgUrl);
        if (!imgRes.ok || !imgRes.buffer) continue;
        const stored = await validateAndStorePhoto(
          imgRes.buffer,
          "listing-photo.jpg",
          ownerContext,
        );
        const analysis = await analyzeSinglePhotoPixels(stored.webpBuffer);
        newlyStoredPhotos.push({ stored, analysis });
      } catch {
        // Best-effort remote image download: CDN block/403/invalid image is non-fatal
      }
    }
  }

  const combinedPhotoRecords = [
    ...userPhotoRows,
    ...newlyStoredPhotos.map(({ stored, analysis }) => ({
      id: stored.id,
      storageKey: stored.storageKey,
      pixelMetrics: analysis.metrics,
      inferredRepairLevel: analysis.inferredRepairLevel,
      inferredRepairScore: analysis.inferredRepairScore,
      detectedFurniture: analysis.detectedFurniturePresent,
    })),
  ];

  const allPhotoIds = [
    ...uniqueUserPhotoIds,
    ...newlyStoredPhotos.map((p) => p.stored.id),
  ];
  if (allPhotoIds.length > 0) {
    normalizedInput.photoIds = allPhotoIds;
  }

  // 11. Comparables & Server-Authoritative Valuation Engine
  let comparablesSummary: Awaited<ReturnType<typeof findComparables>>;
  let evaluation: Awaited<ReturnType<typeof evaluateProperty>>;

  try {
    comparablesSummary = await findComparables(
      normalizedInput,
      effectiveAskingPriceAzn,
    );
    evaluation = await evaluateProperty(normalizedInput, {
      photoRecords: combinedPhotoRecords,
      comparablesSummary,
    });
  } catch (err) {
    await Promise.all(
      newlyStoredPhotos.map((p) => deleteStoredPhotoFile(p.stored.storageKey)),
    );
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
  const enrichedComparables = rawResult.comparablesSummary
    ? enrichComparablesWithPropertyResult(
        rawResult.comparablesSummary,
        rawResult.pricePerSqmAzn,
      )
    : null;

  const combinedWarnings = Array.from(
    new Set([
      ...rawResult.warnings,
      ...parsedListing.warningsAz,
      ...fallbackWarnings,
    ]),
  );

  const result = {
    ...rawResult,
    comparablesSummary: enrichedComparables,
    warnings: combinedWarnings,
  };

  // 12. Single atomic DB transaction (credit deduction + valuation + photos)
  const valuationId = crypto.randomUUID();
  const now = new Date();
  let remainingCredits: number | null = null;
  const safeSourceUrl = sanitizeHttpUrl(finalUrl ?? data.url) ?? null;

  try {
    await db.transaction(async (tx) => {
      if (session) {
        if (session.role === "ADMIN") {
          remainingCredits = 999_999;
        } else {
          const creditRes = await consumeCreditWithTx(tx, {
            userId: session.userId,
            cost: 1,
            reason: "url_valuation",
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
        mode: "url",
        sourceUrl: safeSourceUrl,
        sourcePortal: parsedListing.sourcePortal ?? null,
        askingPriceAzn: effectiveAskingPriceAzn ?? null,
        citySlug: benchmark.citySlug,
        cityNameAz: benchmark.cityNameAz,
        districtSlug: benchmark.districtSlug,
        districtNameAz: benchmark.districtNameAz,
        microDistrictSlug: benchmark.microDistrictSlug,
        microDistrictNameAz: benchmark.microDistrictNameAz,
        propertyType: normalizedInput.propertyType,
        buildingProject: normalizedInput.buildingProject ?? null,
        areaSqm: normalizedInput.areaSqm,
        landSot: normalizedInput.landSot ?? null,
        rooms: normalizedInput.rooms,
        floor: normalizedInput.floor ?? null,
        totalFloors: normalizedInput.totalFloors ?? null,
        documentType: normalizedInput.documentType,
        repairLevel: normalizedInput.repairLevel,
        isFurnished: normalizedInput.isFurnished,
        inputPayload: normalizedInput as unknown as JsonObject,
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

      for (const { stored, analysis } of newlyStoredPhotos) {
        await tx.insert(t.uploadedPhotos).values({
          id: stored.id,
          storageKey: stored.storageKey,
          userId: session ? session.userId : null,
          guestTokenHash: session ? null : guest!.guestTokenHash,
          valuationId,
          originalName: stored.originalName,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          width: stored.width,
          height: stored.height,
          pixelMetrics: analysis.metrics,
          inferredRepairLevel: analysis.inferredRepairLevel,
          inferredRepairScore: analysis.inferredRepairScore,
          detectedFurniture: analysis.detectedFurniturePresent,
          createdAt: now,
        });
      }

      if (uniqueUserPhotoIds.length > 0) {
        await tx
          .update(t.uploadedPhotos)
          .set({
            valuationId,
            ...(session ? { userId: session.userId, guestTokenHash: null } : {}),
          })
          .where(inArray(t.uploadedPhotos.id, uniqueUserPhotoIds));
      }
    });
  } catch (err) {
    await Promise.all(
      newlyStoredPhotos.map((p) => deleteStoredPhotoFile(p.stored.storageKey)),
    );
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
      fetchStatus,
      parsedListing,
      normalizedInput,
      comparablesSummary: result.comparablesSummary,
      result,
      valuation: {
        ...result,
        id: valuationId,
      },
    },
    { status: 201 },
  );

  if (guest?.newCookieToken) {
    attachGuestCookie(res, guest.newCookieToken);
  }

  return res;
}
