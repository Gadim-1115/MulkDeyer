import "server-only";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { hashPassword } from "@/lib/auth/password";
import { getDb, getTables } from "@/lib/db";
import realMarketSnapshot from "@/lib/db/real-market-snapshot.json";
import type { DocumentType, PlanTier, PropertyType, RepairLevel } from "@/lib/db/types";
import {
  BAKU_DISTRICTS,
  BAKU_MICRO_DISTRICTS,
  REGION_CITIES,
  deriveMicroDistrictRate,
  type BakuDistrictDef,
  type RegionCityDef,
} from "@/lib/valuation/geography";

export interface SeedSummary {
  status: "seeded" | "already_seeded";
  benchmarksCount: number;
  comparablesCount: number;
  plansCount: number;
  flagsCount: number;
  adminSeeded: boolean;
}

const PROPERTY_TYPES: readonly PropertyType[] = [
  "yeni_tikili",
  "kohne_tikili",
  "heyet_evi",
  "bag_evi",
  "ofis_kommersiya",
];

const REPAIR_LEVELS: readonly RepairLevel[] = [
  "temirsiz",
  "orta",
  "yaxsi",
  "ela_dizayner",
];

const REPAIR_MULT: Record<RepairLevel, number> = {
  temirsiz: 0.78,
  orta: 1.0,
  yaxsi: 1.08,
  ela_dizayner: 1.18,
};

const DOC_MULT: Record<DocumentType, number> = {
  cixaris: 1.0,
  muqavile: 0.87,
  belediyye: 0.76,
  senedsiz: 0.65,
  namelum: 0.82,
};

const BUILDING_PROJECTS = [
  "stalinka",
  "minsk",
  "leninqrad",
  "kiyev",
  "eksperimental",
  "xrusov",
] as const;

const PROJECT_MULT: Record<(typeof BUILDING_PROJECTS)[number], number> = {
  stalinka: 1.22,
  minsk: 1.08,
  leninqrad: 1.0,
  kiyev: 0.99,
  eksperimental: 0.97,
  xrusov: 0.86,
};

const PORTALS = [
  "bina.az",
  "yeniemlak.az",
  "kub.az",
  "ev10.az",
  "vipemlak.az",
  "tikili.az",
  "binam.az",
  "tap.az",
  "lalafo.az",
  "emlak.az",
  "evonline.az",
  "arenda.az",
] as const;

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicId(namespace: string): string {
  const hash = crypto.createHash("sha256").update(namespace, "utf8").digest("hex");
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `a${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join("-");
}

function pickDistrictRate(
  source: Pick<
    BakuDistrictDef | RegionCityDef,
    "yeniTikiliSqm" | "kohneTikiliSqm" | "heyetEviSqm" | "bagEviSqm" | "ofisKommersiyaSqm"
  >,
  propertyType: PropertyType,
): number {
  switch (propertyType) {
    case "yeni_tikili":
      return source.yeniTikiliSqm;
    case "kohne_tikili":
      return source.kohneTikiliSqm;
    case "heyet_evi":
      return source.heyetEviSqm;
    case "bag_evi":
      return source.bagEviSqm;
    case "ofis_kommersiya":
      return source.ofisKommersiyaSqm;
  }
}

function buildBenchmarkRows(now: Date) {
  const rows: Array<{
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
    createdAt: Date;
  }> = [];

  // 1. 12 Baku districts x 5 propertyTypes = 60 rows
  for (const dist of BAKU_DISTRICTS) {
    for (const propertyType of PROPERTY_TYPES) {
      const benchmarkKey = `baki:${dist.slug}::${propertyType}`;
      rows.push({
        id: deterministicId(`benchmark:${benchmarkKey}`),
        benchmarkKey,
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: dist.slug,
        districtNameAz: dist.nameAz,
        microDistrictSlug: null,
        microDistrictNameAz: null,
        propertyType,
        basePricePerSqmAzn: pickDistrictRate(dist, propertyType),
        landPricePerSotAzn: dist.landPerSotAzn,
        minSpreadPct: dist.minSpreadPct,
        maxSpreadPct: dist.maxSpreadPct,
        rentalYieldAnnualPct: dist.rentalYieldAnnualPct,
        annualTrendPct: dist.annualTrendPct,
        isActive: true,
        updatedAt: now,
        createdAt: now,
      });
    }
  }

  // 2. 32 micro-districts x 5 propertyTypes minus Ağ Şəhər kohne_tikili (null) = 159 rows
  for (const micro of BAKU_MICRO_DISTRICTS) {
    const parentDistrict = micro.parentDistrictSlug
      ? BAKU_DISTRICTS.find((d) => d.slug === micro.parentDistrictSlug) ?? null
      : null;
    const parentRegion =
      micro.parentCitySlug !== "baki"
        ? REGION_CITIES.find((r) => r.slug === micro.parentCitySlug) ?? null
        : null;

    const cityNameAz =
      micro.parentCitySlug === "baki" ? "Bakı" : parentRegion?.nameAz ?? "Xırdalan / Abşeron";

    for (const propertyType of PROPERTY_TYPES) {
      const rate = deriveMicroDistrictRate(micro, propertyType);
      if (rate === null) {
        continue;
      }

      const benchmarkKey = `${micro.parentCitySlug}:${parentDistrict?.slug ?? ""}:${micro.slug}:${propertyType}`;
      rows.push({
        id: deterministicId(`benchmark:${benchmarkKey}`),
        benchmarkKey,
        citySlug: micro.parentCitySlug,
        cityNameAz,
        districtSlug: parentDistrict?.slug ?? null,
        districtNameAz: parentDistrict?.nameAz ?? null,
        microDistrictSlug: micro.slug,
        microDistrictNameAz: micro.nameAz,
        propertyType,
        basePricePerSqmAzn: rate,
        landPricePerSotAzn: micro.landPerSotAzn,
        minSpreadPct: parentDistrict?.minSpreadPct ?? parentRegion?.minSpreadPct ?? 7,
        maxSpreadPct: parentDistrict?.maxSpreadPct ?? parentRegion?.maxSpreadPct ?? 12,
        rentalYieldAnnualPct: micro.rentalYieldAnnualPct,
        annualTrendPct: micro.annualTrendPct,
        isActive: true,
        updatedAt: now,
        createdAt: now,
      });
    }
  }

  // 3. 15 regional cities x 5 propertyTypes = 75 rows
  for (const region of REGION_CITIES) {
    for (const propertyType of PROPERTY_TYPES) {
      const benchmarkKey = `${region.slug}:::${propertyType}`;
      rows.push({
        id: deterministicId(`benchmark:${benchmarkKey}`),
        benchmarkKey,
        citySlug: region.slug,
        cityNameAz: region.nameAz,
        districtSlug: null,
        districtNameAz: null,
        microDistrictSlug: null,
        microDistrictNameAz: null,
        propertyType,
        basePricePerSqmAzn: pickDistrictRate(region, propertyType),
        landPricePerSotAzn: region.landPerSotAzn,
        minSpreadPct: region.minSpreadPct,
        maxSpreadPct: region.maxSpreadPct,
        rentalYieldAnnualPct: region.rentalYieldAnnualPct,
        annualTrendPct: region.annualTrendPct,
        isActive: true,
        updatedAt: now,
        createdAt: now,
      });
    }
  }

  return rows;
}

const PROPERTY_LABEL_AZ: Record<PropertyType, string> = {
  yeni_tikili: "yeni tikili",
  kohne_tikili: "köhnə tikili",
  heyet_evi: "həyət evi",
  bag_evi: "bağ evi",
  ofis_kommersiya: "ofis obyekti",
};

function buildComparableRows(now: Date) {
  const prng = createMulberry32(20261130);
  const rows: Array<{
    id: string;
    seedKey: string;
    titleAz: string;
    citySlug: string;
    cityNameAz: string;
    districtSlug: string | null;
    districtNameAz: string | null;
    microDistrictSlug: string | null;
    microDistrictNameAz: string | null;
    propertyType: PropertyType;
    buildingProject: string | null;
    areaSqm: number;
    landSot: number | null;
    rooms: number;
    floor: number | null;
    totalFloors: number | null;
    repairLevel: RepairLevel;
    documentType: DocumentType;
    priceAzn: number;
    pricePerSqmAzn: number;
    sourcePortal: string;
    sourceUrl: string | null;
    isOutlier: boolean;
    isActive: boolean;
    listedAt: Date;
    createdAt: Date;
  }> = [];

  let seq = 1;

  const pickPropertyTypeForSlot = (idx: number, isSuburbanOrCoastal: boolean): PropertyType => {
    const mod = idx % 8;
    if (isSuburbanOrCoastal) {
      if (mod === 0 || mod === 1) return "heyet_evi";
      if (mod === 2) return "bag_evi";
      if (mod === 3 || mod === 4 || mod === 5) return "yeni_tikili";
      if (mod === 6) return "kohne_tikili";
      return "ofis_kommersiya";
    }
    if (mod <= 3) return "yeni_tikili";
    if (mod <= 5) return "kohne_tikili";
    if (mod === 6) return "heyet_evi";
    return "ofis_kommersiya";
  };

  const pushListing = (params: {
    citySlug: string;
    cityNameAz: string;
    districtSlug: string | null;
    districtNameAz: string | null;
    microDistrictSlug: string | null;
    microDistrictNameAz: string | null;
    propertyType: PropertyType;
    baseSqmRate: number;
    landPerSotAzn: number;
    fixedRooms?: number;
    fixedAreaSqm?: number;
  }) => {
    const seedKey = `seed-comp-${String(seq).padStart(3, "0")}`;
    const idx = seq - 1;
    seq += 1;

    const repairLevel = REPAIR_LEVELS[Math.floor(prng() * REPAIR_LEVELS.length)] ?? "orta";
    const documentType: DocumentType =
      params.propertyType === "yeni_tikili"
        ? prng() > 0.35
          ? "cixaris"
          : "muqavile"
        : params.propertyType === "heyet_evi" || params.propertyType === "bag_evi"
          ? prng() > 0.3
            ? "cixaris"
            : "belediyye"
          : "cixaris";

    const buildingProject =
      params.propertyType === "kohne_tikili"
        ? BUILDING_PROJECTS[idx % BUILDING_PROJECTS.length]
        : null;

    const rooms =
      params.fixedRooms ??
      (params.propertyType === "ofis_kommersiya"
        ? 2 + Math.floor(prng() * 4)
        : 1 + Math.floor(prng() * 4));

    const areaSqm =
      params.fixedAreaSqm ??
      (params.propertyType === "heyet_evi" || params.propertyType === "bag_evi"
        ? Math.round(95 + rooms * 28 + prng() * 45)
        : params.propertyType === "ofis_kommersiya"
          ? Math.round(65 + rooms * 25 + prng() * 50)
          : Math.round(40 + rooms * 24 + prng() * 22));

    const landSot =
      params.propertyType === "heyet_evi" || params.propertyType === "bag_evi"
        ? Number((2.5 + prng() * 5.5).toFixed(1))
        : null;

    const totalFloors =
      params.propertyType === "yeni_tikili"
        ? 12 + Math.floor(prng() * 9)
        : params.propertyType === "kohne_tikili"
          ? buildingProject === "xrusov" || buildingProject === "stalinka"
            ? 5
            : 9
          : null;

    const floor = totalFloors ? 1 + Math.floor(prng() * totalFloors) : null;

    const projectMult = buildingProject ? PROJECT_MULT[buildingProject] : 1.0;
    const repairMult = REPAIR_MULT[repairLevel];
    const docMult = DOC_MULT[documentType];
    const marketVariance = 0.94 + prng() * 0.12;

    const structureValue =
      areaSqm * params.baseSqmRate * projectMult * repairMult * docMult * marketVariance;
    const landBonus =
      landSot !== null ? Math.max(0, landSot - 1) * params.landPerSotAzn * 0.45 * docMult : 0;

    const rawPrice = Math.max(25000, structureValue + landBonus);
    const priceAzn = Math.round(rawPrice / 500) * 500;
    const pricePerSqmAzn = Math.round(priceAzn / areaSqm);

    const locLabel = params.microDistrictNameAz ?? params.districtNameAz ?? params.cityNameAz;
    const titleAz =
      params.propertyType === "ofis_kommersiya"
        ? `${rooms} otaqlı ${PROPERTY_LABEL_AZ[params.propertyType]}, ${areaSqm} m², ${locLabel}`
        : `${rooms} otaqlı ${PROPERTY_LABEL_AZ[params.propertyType]}, ${areaSqm} m², ${locLabel}`;

    const daysAgo = 60 + Math.floor(prng() * 45);
    const listedAt = new Date(now.getTime() - daysAgo * 86_400_000);

    rows.push({
      id: deterministicId(`comparable:${seedKey}`),
      seedKey,
      titleAz,
      citySlug: params.citySlug,
      cityNameAz: params.cityNameAz,
      districtSlug: params.districtSlug,
      districtNameAz: params.districtNameAz,
      microDistrictSlug: params.microDistrictSlug,
      microDistrictNameAz: params.microDistrictNameAz,
      propertyType: params.propertyType,
      buildingProject,
      areaSqm,
      landSot,
      rooms,
      floor,
      totalFloors,
      repairLevel,
      documentType,
      priceAzn,
      pricePerSqmAzn,
      sourcePortal: PORTALS[idx % PORTALS.length],
      sourceUrl: null,
      isOutlier: false,
      isActive: true,
      listedAt,
      createdAt: now,
    });
  };

  // 1. Baku: 8 listings per district across all 12 districts = 96 rows
  for (const dist of BAKU_DISTRICTS) {
    const districtMicros = BAKU_MICRO_DISTRICTS.filter(
      (m) => m.parentCitySlug === "baki" && m.parentDistrictSlug === dist.slug,
    );
    const isSuburban =
      dist.slug === "sabuncu" ||
      dist.slug === "suraxani" ||
      dist.slug === "xezer" ||
      dist.slug === "qaradag" ||
      dist.slug === "pirallahi";

    for (let i = 0; i < 8; i++) {
      let propertyType = pickPropertyTypeForSlot(i, isSuburban);
      const micro = districtMicros.length > 0 ? districtMicros[i % districtMicros.length] : null;

      let baseSqmRate = pickDistrictRate(dist, propertyType);
      if (micro) {
        const derived = deriveMicroDistrictRate(micro, propertyType);
        if (derived !== null) {
          baseSqmRate = derived;
        } else if (propertyType === "kohne_tikili") {
          propertyType = "yeni_tikili";
          baseSqmRate = micro.yeniTikiliSqm;
        }
      }

      pushListing({
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: dist.slug,
        districtNameAz: dist.nameAz,
        microDistrictSlug: micro?.slug ?? null,
        microDistrictNameAz: micro?.nameAz ?? null,
        propertyType,
        baseSqmRate,
        landPerSotAzn: micro?.landPerSotAzn ?? dist.landPerSotAzn,
      });
    }
  }

  // 2. Regions & Abşeron: 42 rows
  const regionDistribution: ReadonlyArray<{ slug: RegionCityDef["slug"]; count: number }> = [
    { slug: "sumqayit", count: 6 },
    { slug: "xirdalan-abseron", count: 6 },
    { slug: "gence", count: 5 },
    { slug: "qebele", count: 4 },
    { slug: "samaxi", count: 2 },
    { slug: "mingecevir", count: 3 },
    { slug: "seki", count: 2 },
    { slug: "quba", count: 2 },
    { slug: "lenkeran", count: 2 },
    { slug: "naxcivan", count: 3 },
    { slug: "ismayilli", count: 2 },
    { slug: "xacmaz", count: 2 },
    { slug: "sirvan", count: 1 },
    { slug: "yevlax", count: 1 },
    { slug: "berde", count: 1 },
  ];

  const masazirMicro = BAKU_MICRO_DISTRICTS.find((m) => m.slug === "masazir") ?? null;

  for (const { slug, count } of regionDistribution) {
    const region = REGION_CITIES.find((r) => r.slug === slug);
    if (!region) continue;

    for (let i = 0; i < count; i++) {
      const propertyType = pickPropertyTypeForSlot(
        i,
        slug === "qebele" || slug === "samaxi" || slug === "quba" || slug === "ismayilli",
      );

      const useMasazir = slug === "xirdalan-abseron" && i < 3 && masazirMicro !== null;
      const micro = useMasazir ? masazirMicro : null;
      const baseSqmRate = micro
        ? deriveMicroDistrictRate(micro, propertyType) ?? pickDistrictRate(region, propertyType)
        : pickDistrictRate(region, propertyType);

      pushListing({
        citySlug: region.slug,
        cityNameAz: region.nameAz,
        districtSlug: null,
        districtNameAz: null,
        microDistrictSlug: micro?.slug ?? null,
        microDistrictNameAz: micro?.nameAz ?? null,
        propertyType,
        baseSqmRate,
        landPerSotAzn: micro?.landPerSotAzn ?? region.landPerSotAzn,
        ...(slug === "sumqayit" && i < 3
          ? {
              fixedRooms: i === 2 ? 3 : 2,
              fixedAreaSqm: [62, 68, 76][i],
            }
          : {}),
      });
    }
  }

  // 3. Merge real multi-portal market listings (kub.az, ev10.az, yeniemlak.az, bina.az, vipemlak.az, etc.)
  const realListings = Array.isArray(realMarketSnapshot?.listings)
    ? realMarketSnapshot.listings
    : [];
  const realCount = realListings.length;
  for (let i = 0; i < realCount; i++) {
    const item = realListings[i] as Record<string, unknown>;
    if (
      !item ||
      typeof item.seedKey !== "string" ||
      typeof item.priceAzn !== "number" ||
      item.priceAzn <= 0 ||
      typeof item.areaSqm !== "number" ||
      item.areaSqm <= 0
    ) {
      continue;
    }
    const rawUrl =
      typeof item.sourceUrl === "string" && item.sourceUrl.startsWith("https://")
        ? item.sourceUrl
        : null;
    const listingSeedKey = item.seedKey;
    const realDaysAgo = 1 + (i % 14);
    rows.push({
      id: deterministicId(`comparable:${listingSeedKey}`),
      seedKey: listingSeedKey,
      titleAz: String(item.titleAz),
      citySlug: String(item.citySlug),
      cityNameAz: String(item.cityNameAz),
      districtSlug:
        typeof item.districtSlug === "string" ? item.districtSlug : null,
      districtNameAz:
        typeof item.districtNameAz === "string" ? item.districtNameAz : null,
      microDistrictSlug:
        typeof item.microDistrictSlug === "string"
          ? item.microDistrictSlug
          : null,
      microDistrictNameAz:
        typeof item.microDistrictNameAz === "string"
          ? item.microDistrictNameAz
          : null,
      propertyType: item.propertyType as PropertyType,
      buildingProject: null,
      areaSqm: item.areaSqm,
      landSot: null,
      rooms: typeof item.rooms === "number" ? item.rooms : 2,
      floor: typeof item.floor === "number" ? item.floor : null,
      totalFloors: typeof item.totalFloors === "number" ? item.totalFloors : null,
      repairLevel: item.repairLevel as RepairLevel,
      documentType: item.documentType as DocumentType,
      priceAzn: Math.round(item.priceAzn),
      pricePerSqmAzn:
        typeof item.pricePerSqmAzn === "number"
          ? Math.round(item.pricePerSqmAzn)
          : Math.round(item.priceAzn / item.areaSqm),
      sourcePortal: String(item.sourcePortal),
      sourceUrl: rawUrl,
      isOutlier: false,
      isActive: true,
      listedAt: new Date(now.getTime() - realDaysAgo * 86_400_000),
      createdAt: now,
    });
  }

  return rows;
}

function buildPlanRows(now: Date) {
  const plans: Array<{
    id: string;
    code: PlanTier;
    nameAz: string;
    descriptionAz: string;
    monthlyPriceAzn: number;
    annualPriceAzn: number;
    monthlyCredits: number;
    maxPhotosPerValuation: number;
    allowUrlAnalysis: boolean;
    allowPdfCertificate: boolean;
    allowApiAccess: boolean;
    featuresAz: string[];
    isActive: boolean;
    sortOrder: number;
    createdAt: Date;
  }> = [
    {
      id: deterministicId("plan:FREE"),
      code: "FREE",
      nameAz: "Pulsuz",
      descriptionAz: "Fərdi istifadəçilər üçün başlanğıc qiymətləndirmə paketi",
      monthlyPriceAzn: 0,
      annualPriceAzn: 0,
      monthlyCredits: 5,
      maxPhotosPerValuation: 3,
      allowUrlAnalysis: true,
      allowPdfCertificate: false,
      allowApiAccess: false,
      featuresAz: [
        "5 başlanğıc qiymətləndirmə krediti",
        "Əl ilə və elan linki ilə qiymətləndirmə",
        "Hər qiymətləndirməyə 3 interyer fotosu",
        "Əsas bazar dəyəri və amil bölgüsü",
      ],
      isActive: true,
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: deterministicId("plan:PRO"),
      code: "PRO",
      nameAz: "Pro",
      descriptionAz: "Aktiv alıcılar, satıcılar və rieltorlar üçün genişləndirilmiş paket",
      monthlyPriceAzn: 29,
      annualPriceAzn: 290,
      monthlyCredits: 40,
      maxPhotosPerValuation: 10,
      allowUrlAnalysis: true,
      allowPdfCertificate: true,
      allowApiAccess: false,
      featuresAz: [
        "Aylıq 40 qiymətləndirmə krediti",
        "Limitsiz oxşar elan müqayisəsi",
        "10 interyer fotosu və ətraflı əşya qiymətləndirməsi",
        "Çap edilə bilən PDF sertifikat və paylaşım linki",
        "İpoteka (Standart/MİDA) və kirayə gəliri analizi",
      ],
      isActive: true,
      sortOrder: 2,
      createdAt: now,
    },
    {
      id: deterministicId("plan:AGENCY"),
      code: "AGENCY",
      nameAz: "Agentlik",
      descriptionAz: "Əmlak agentlikləri və qiymətləndirmə şirkətləri üçün peşəkar paket",
      monthlyPriceAzn: 99,
      annualPriceAzn: 990,
      monthlyCredits: 200,
      maxPhotosPerValuation: 10,
      allowUrlAnalysis: true,
      allowPdfCertificate: true,
      allowApiAccess: true,
      featuresAz: [
        "Aylıq 200 qiymətləndirmə krediti",
        "Toplu elan analizi və agentlik iş axını",
        "Brendli qiymətləndirmə sertifikatı",
        "API açarı inteqrasiyası (Agency API Key)",
        "Prioritet texniki dəstək",
      ],
      isActive: true,
      sortOrder: 3,
      createdAt: now,
    },
  ];

  return plans;
}

function buildFlagRows(now: Date) {
  return [
    {
      key: "ENABLE_URL_SCRAPING",
      enabled: true,
      descriptionAz: "Elan linklərindən avtomatik məlumat oxunması",
      updatedByUserId: null,
      updatedAt: now,
    },
    {
      key: "ENABLE_VISION_AI",
      enabled: true,
      descriptionAz: "Fotolar üzrə AI/heuristik interyer təhlili",
      updatedByUserId: null,
      updatedAt: now,
    },
    {
      key: "ENABLE_DEMO_BILLING",
      enabled: false,
      descriptionAz: "Sınaq ödəniş rejimi (yalnız qeyri-istehsal mühitində)",
      updatedByUserId: null,
      updatedAt: now,
    },
    {
      key: "ALLOW_PUBLIC_REGISTRATION",
      enabled: true,
      descriptionAz: "Yeni istifadəçilərin sərbəst qeydiyyatı",
      updatedByUserId: null,
      updatedAt: now,
    },
    {
      key: "MAINTENANCE_MODE",
      enabled: false,
      descriptionAz: "Texniki baxış rejimi",
      updatedByUserId: null,
      updatedAt: now,
    },
  ];
}

export async function runSeed(options?: { mode?: "ensure" | "refresh" }): Promise<SeedSummary> {
  const mode = options?.mode ?? "ensure";
  const db = await getDb();
  const t = getTables();
  const now = new Date();

  // Read & hash env-driven admin credentials OUTSIDE db.transaction (SQLite tx must stay sync-safe)
  const rawAdminEmail = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase() ?? "";
  const rawAdminPassword = process.env.ADMIN_SEED_PASSWORD ?? "";

  let preparedAdmin: {
    id: string;
    email: string;
    passwordHash: string;
  } | null = null;

  const emailCheck = z.string().email().safeParse(rawAdminEmail);
  if (rawAdminEmail && emailCheck.success && rawAdminPassword.length >= 8) {
    const existingAdmin = await db
      .select({ id: t.users.id })
      .from(t.users)
      .where(eq(t.users.email, rawAdminEmail))
      .limit(1);

    if (existingAdmin.length === 0) {
      const passwordHash = await hashPassword(rawAdminPassword);
      preparedAdmin = {
        id: crypto.randomUUID(),
        email: rawAdminEmail,
        passwordHash,
      };
    }
  } else if (!rawAdminEmail && !rawAdminPassword) {
    if (process.env.NODE_ENV !== "test") {
      console.info(
        "[seed] ADMIN_SEED_EMAIL/ADMIN_SEED_PASSWORD təyin edilməyib — ilkin admin yaradılmadı",
      );
    }
  }

  const benchmarkRows = buildBenchmarkRows(now);
  const comparableRows = buildComparableRows(now);
  const planRows = buildPlanRows(now);
  const flagRows = buildFlagRows(now);

  let adminSeeded = false;

  await db.transaction(async (tx) => {
    for (const row of benchmarkRows) {
      if (mode === "refresh") {
        await tx
          .insert(t.districtBenchmarks)
          .values(row)
          .onConflictDoUpdate({
            target: t.districtBenchmarks.benchmarkKey,
            set: {
              cityNameAz: row.cityNameAz,
              districtNameAz: row.districtNameAz,
              microDistrictNameAz: row.microDistrictNameAz,
              basePricePerSqmAzn: row.basePricePerSqmAzn,
              landPricePerSotAzn: row.landPricePerSotAzn,
              minSpreadPct: row.minSpreadPct,
              maxSpreadPct: row.maxSpreadPct,
              rentalYieldAnnualPct: row.rentalYieldAnnualPct,
              annualTrendPct: row.annualTrendPct,
              updatedAt: now,
            },
          });
      } else {
        await tx
          .insert(t.districtBenchmarks)
          .values(row)
          .onConflictDoNothing({ target: t.districtBenchmarks.benchmarkKey });
      }
    }

    if (mode === "refresh") {
      for (const row of comparableRows) {
        await tx
          .insert(t.comparableListings)
          .values(row)
          .onConflictDoUpdate({
            target: t.comparableListings.seedKey,
            set: {
              titleAz: row.titleAz,
              priceAzn: row.priceAzn,
              pricePerSqmAzn: row.pricePerSqmAzn,
              repairLevel: row.repairLevel,
              documentType: row.documentType,
              sourceUrl: row.sourceUrl,
              listedAt: row.listedAt,
            },
          });
      }
    } else {
      const CHUNK_SIZE = 100;
      for (let i = 0; i < comparableRows.length; i += CHUNK_SIZE) {
        const chunk = comparableRows.slice(i, i + CHUNK_SIZE);
        await tx
          .insert(t.comparableListings)
          .values(chunk)
          .onConflictDoNothing({ target: t.comparableListings.seedKey });
      }
    }

    for (const row of planRows) {
      if (mode === "refresh") {
        await tx
          .insert(t.subscriptionPlans)
          .values(row)
          .onConflictDoUpdate({
            target: t.subscriptionPlans.code,
            set: {
              nameAz: row.nameAz,
              descriptionAz: row.descriptionAz,
              monthlyPriceAzn: row.monthlyPriceAzn,
              annualPriceAzn: row.annualPriceAzn,
              monthlyCredits: row.monthlyCredits,
              maxPhotosPerValuation: row.maxPhotosPerValuation,
              allowUrlAnalysis: row.allowUrlAnalysis,
              allowPdfCertificate: row.allowPdfCertificate,
              allowApiAccess: row.allowApiAccess,
              featuresAz: row.featuresAz,
              sortOrder: row.sortOrder,
            },
          });
      } else {
        await tx
          .insert(t.subscriptionPlans)
          .values(row)
          .onConflictDoNothing({ target: t.subscriptionPlans.code });
      }
    }

    // Never overwrite admin-configured featureFlags on refresh or ensure
    for (const row of flagRows) {
      await tx
        .insert(t.featureFlags)
        .values(row)
        .onConflictDoNothing({ target: t.featureFlags.key });
    }

    if (preparedAdmin) {
      const inserted = await tx
        .insert(t.users)
        .values({
          id: preparedAdmin.id,
          email: preparedAdmin.email,
          passwordHash: preparedAdmin.passwordHash,
          fullName: "Sistem Administratoru",
          phone: null,
          preferredRegion: "baki",
          role: "ADMIN",
          planTier: "AGENCY",
          credits: 999_999,
          isActive: true,
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: t.users.email })
        .returning({ id: t.users.id });

      adminSeeded = inserted.length > 0;
    }
  });

  return {
    status: "seeded",
    benchmarksCount: benchmarkRows.length,
    comparablesCount: comparableRows.length,
    plansCount: planRows.length,
    flagsCount: flagRows.length,
    adminSeeded,
  };
}

let seedInFlight: Promise<SeedSummary> | null = null;
let seedCompleted = false;

export async function ensureSeeded(): Promise<SeedSummary> {
  if (seedCompleted) {
    const realLen = Array.isArray(realMarketSnapshot?.listings)
      ? realMarketSnapshot.listings.length
      : 0;
    return {
      status: "already_seeded",
      benchmarksCount: 294,
      comparablesCount: 138 + realLen,
      plansCount: 3,
      flagsCount: 5,
      adminSeeded: false,
    };
  }
  if (!seedInFlight) {
    seedInFlight = runSeed({ mode: "ensure" })
      .then((res) => {
        seedCompleted = true;
        return res;
      })
      .finally(() => {
        seedInFlight = null;
      });
  }
  return seedInFlight;
}

export function resetSeedStateForTests(): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("resetSeedStateForTests() is strictly restricted to NODE_ENV=test");
  }
  seedInFlight = null;
  seedCompleted = false;
}

const isCliEntry = (() => {
  try {
    if (!process.argv[1]) return false;
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isCliEntry) {
  try {
    process.loadEnvFile?.();
  } catch {
    // .env file optional
  }
  const mode = process.argv.includes("--refresh") ? "refresh" : "ensure";
  runSeed({ mode })
    .then((summary) => {
      console.log(
        `[db:seed] Tamamlandı (${mode}): ${summary.benchmarksCount} bazar göstəricisi, ${summary.comparablesCount} müqayisəli elan, ${summary.plansCount} paket, ${summary.flagsCount} parametr, admin=${summary.adminSeeded}`,
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error("[db:seed] Xəta:", err);
      process.exit(1);
    });
}
